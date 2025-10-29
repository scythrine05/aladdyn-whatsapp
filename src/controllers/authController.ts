import { Request, Response, NextFunction } from 'express';
import { PrismaClient, SubscriptionStatus } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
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

  register = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { email, password, name } = req.body;

    if (!email || !password || !name) {
      res.status(400).json({
        success: false,
        error: 'Email, password, and name are required',
      });
      return;
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existingUser) {
      res.status(400).json({
        success: false,
        error: 'User already exists',
      });
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    const user = await this.prisma.user.create({
      data: {
        email,
        name,
        password: hashedPassword,
      },
      select: {
        id: true,
        email: true,
        name: true,
        createdAt: true,
      },
    });

    // Automatically assign Freemium plan to new users
    try {
      const freemiumPlan = await this.prisma.pricingPlan.findUnique({
        where: { name: 'freemium' },
      });

      if (freemiumPlan) {
        const currentDate = new Date();
        const nextYear = new Date();
        nextYear.setFullYear(currentDate.getFullYear() + 10); // Freemium never expires

        await this.prisma.subscription.create({
          data: {
            userId: user.id,
            planId: freemiumPlan.id,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: currentDate,
            currentPeriodEnd: nextYear,
          },
        });

        logger.info('Freemium subscription created for new user', { userId: user.id });
      }
    } catch (error) {
      // Don't fail registration if subscription creation fails
      logger.error('Failed to create freemium subscription', { error, userId: user.id });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );

    recordUserRegistration('email');
    await this.auditService.logAction(
      'USER_REGISTERED',
      'user',
      user.id,
      { email },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    res.status(201).json({
      success: true,
      data: { user, token },
      message: 'User registered successfully',
    });
  });

  login = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { email, password } = req.body;

    if (!email || !password) {
      res.status(400).json({
        success: false,
        error: 'Email and password are required',
      });
      return;
    }

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user || !user.password) {
      recordAuthAttempt('email', false);
      res.status(401).json({
        success: false,
        error: 'Invalid credentials',
      });
      return;
    }

    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      recordAuthAttempt('email', false);
      await this.auditService.logAction(
        'LOGIN_FAILED',
        'user',
        user.id,
        { email, reason: 'Invalid password' },
        user.id,
        req.ip,
        req.get('User-Agent')
      );
      res.status(401).json({
        success: false,
        error: 'Invalid credentials',
      });
      return;
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET || 'fallback-secret',
      { expiresIn: '7d' }
    );

    recordAuthAttempt('email', true);
    await this.auditService.logAction(
      'LOGIN_SUCCESS',
      'user',
      user.id,
      { email },
      user.id,
      req.ip,
      req.get('User-Agent')
    );

    res.json({
      success: true,
      data: {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        token,
      },
      message: 'Login successful',
    });
  });

  logout = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;

    if (user) {
      await this.auditService.logAction(
        'LOGOUT',
        'user',
        user.id,
        { email: user.email },
        user.id,
        req.ip,
        req.get('User-Agent')
      );
    }

    res.json({
      success: true,
      message: 'Logged out successfully',
    });
  });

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

  verifyToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const user = req.user as AuthUser;

    if (!user) {
      res.status(401).json({
        success: false,
        error: 'Not authenticated',
      });
      return;
    }

    // Get fresh user data from database to ensure token is still valid
    const freshUser = await this.prisma.user.findUnique({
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

    if (!freshUser) {
      res.status(404).json({
        success: false,
        error: 'User not found',
      });
      return;
    }

    const response: ApiResponse<typeof freshUser> = {
      success: true,
      data: freshUser,
      message: 'Token verified successfully',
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
