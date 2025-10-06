import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { recordAuthAttempt, recordUserRegistration } from '@/utils/metrics';
import { TwoFactorService } from '@/services/twoFactorService';
import { AuditService } from '@/services/auditService';
import { ApiResponse, AuthUser } from '@/types';
import { asyncHandler } from '@/middleware/errorHandler';

const logger = createLogger({ service: 'auth-controller' });

export class AuthController {
  constructor(
    private prisma: PrismaClient,
    private twoFactorService: TwoFactorService,
    private auditService: AuditService
  ) {}

  getCurrentUser = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Not authenticated',
      });
      return;
    }

    const userData = await this.prisma.user.findUnique({
      where: { id: user.id },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        emailVerified: true,
        twoFactorEnabled: true,
        role: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!userData) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    const response: ApiResponse<typeof userData> = {
      success: true,
      data: userData,
    };

    res.json(response);
  });

  enableTwoFactor = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const isEnabled = await this.twoFactorService.isTwoFactorEnabled(user.id);
    if (isEnabled) {
      res.status(400).json({
        success: false,
        error: 'Two-factor authentication is already enabled',
      });
      return;
    }

    const twoFactorSecret = await this.twoFactorService.generateSecret(user.id, user.email);

    await this.auditService.logAction(
      '2FA_SECRET_GENERATED',
      'user',
      user.id,
      { userId: user.id },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    const response: ApiResponse<typeof twoFactorSecret> = {
      success: true,
      data: twoFactorSecret,
      message: 'Two-factor authentication secret generated. Please verify with a token to enable.',
    };

    res.json(response);
  });

  verifyTwoFactor = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;
    const { token } = req.validatedData;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const success = await this.twoFactorService.enableTwoFactor(user.id, token);

    if (!success) {
      recordAuthAttempt('2fa', false);
      await this.auditService.logAction(
        '2FA_ENABLE_FAILED',
        'user',
        user.id,
        { userId: user.id, reason: 'Invalid token' },
        user.id,
        req.ip,
        req.get('User-Agent')
      );

      res.status(400).json({
        success: false,
        error: 'Invalid token. Two-factor authentication not enabled.',
      });
      return;
    }

    recordAuthAttempt('2fa', true);
    await this.auditService.logAction(
      '2FA_ENABLED',
      'user',
      user.id,
      { userId: user.id },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    const response: ApiResponse = {
      success: true,
      message: 'Two-factor authentication enabled successfully',
    };

    res.json(response);
  });

  disableTwoFactor = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;
    const { token } = req.validatedData;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const success = await this.twoFactorService.disableTwoFactor(user.id, token);

    if (!success) {
      recordAuthAttempt('2fa', false);
      await this.auditService.logAction(
        '2FA_DISABLE_FAILED',
        'user',
        user.id,
        { userId: user.id, reason: 'Invalid token' },
        user.id,
        req.ip,
        req.get('User-Agent')
      );

      res.status(400).json({
        success: false,
        error: 'Invalid token. Two-factor authentication not disabled.',
      });
      return;
    }

    recordAuthAttempt('2fa', true);
    await this.auditService.logAction(
      '2FA_DISABLED',
      'user',
      user.id,
      { userId: user.id },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    const response: ApiResponse = {
      success: true,
      message: 'Two-factor authentication disabled successfully',
    };

    res.json(response);
  });

  regenerateBackupCodes = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const isEnabled = await this.twoFactorService.isTwoFactorEnabled(user.id);
    if (!isEnabled) {
      res.status(400).json({
        success: false,
        error: 'Two-factor authentication is not enabled',
      });
      return;
    }

    const backupCodes = await this.twoFactorService.regenerateBackupCodes(user.id);

    await this.auditService.logAction(
      '2FA_BACKUP_CODES_REGENERATED',
      'user',
      user.id,
      { userId: user.id },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    const response: ApiResponse<{ backupCodes: string[] }> = {
      success: true,
      data: { backupCodes },
      message: 'Backup codes regenerated successfully',
    };

    res.json(response);
  });

  getAuditLogs = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;
    const { page = 1, limit = 50 } = req.validatedData;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required',
      });
      return;
    }

    const { logs, total } = await this.auditService.getUserAuditLogs(
      user.id,
      page,
      limit
    );

    const response: any = {
      success: true,
      data: logs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };

    res.json(response);
  });
}
