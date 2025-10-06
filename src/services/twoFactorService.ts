import speakeasy from 'speakeasy';
import QRCode from 'qrcode';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { TwoFactorSecret } from '@/types';

const logger = createLogger({ service: 'two-factor-service' });

export class TwoFactorService {
  constructor(private prisma: PrismaClient) {}

  async generateSecret(userId: string, userEmail: string): Promise<TwoFactorSecret> {
    try {
      const secret = speakeasy.generateSecret({
        name: `Express BetterAuth App (${userEmail})`,
        issuer: 'Express BetterAuth App',
        length: 32,
      });

      const backupCodes = this.generateBackupCodes();

      // Store the secret and backup codes in the database
      await this.prisma.user.update({
        where: { id: userId },
        data: {
          twoFactorSecret: secret.base32,
          twoFactorBackupCodes: backupCodes,
          twoFactorEnabled: false, // Will be enabled after verification
        },
      });

      // Generate QR code
      const qrCodeUrl = await QRCode.toDataURL(secret.otpauth_url!);

      logger.info('2FA secret generated', { userId });

      return {
        secret: secret.base32,
        qrCodeUrl,
        backupCodes,
      };
    } catch (error) {
      logger.error('Failed to generate 2FA secret', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      throw error;
    }
  }

  async verifyToken(userId: string, token: string): Promise<boolean> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { twoFactorSecret: true },
      });

      if (!user?.twoFactorSecret) {
        return false;
      }

      const verified = speakeasy.totp.verify({
        secret: user.twoFactorSecret,
        encoding: 'base32',
        token,
        window: 2, // Allow 2 time steps (60 seconds) of tolerance
      });

      logger.debug('2FA token verification', { userId, verified });

      return verified;
    } catch (error) {
      logger.error('Failed to verify 2FA token', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  async enableTwoFactor(userId: string, token: string): Promise<boolean> {
    try {
      const isValid = await this.verifyToken(userId, token);
      
      if (!isValid) {
        logger.warn('2FA enable failed: Invalid token', { userId });
        return false;
      }

      await this.prisma.user.update({
        where: { id: userId },
        data: { twoFactorEnabled: true },
      });

      logger.info('2FA enabled successfully', { userId });
      return true;
    } catch (error) {
      logger.error('Failed to enable 2FA', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  async disableTwoFactor(userId: string, token: string): Promise<boolean> {
    try {
      const isValid = await this.verifyToken(userId, token);
      
      if (!isValid) {
        logger.warn('2FA disable failed: Invalid token', { userId });
        return false;
      }

      await this.prisma.user.update({
        where: { id: userId },
        data: {
          twoFactorEnabled: false,
          twoFactorSecret: null,
          twoFactorBackupCodes: null as any,
        },
      });

      logger.info('2FA disabled successfully', { userId });
      return true;
    } catch (error) {
      logger.error('Failed to disable 2FA', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  async verifyBackupCode(userId: string, backupCode: string): Promise<boolean> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { twoFactorBackupCodes: true },
      });

      if (!user?.twoFactorBackupCodes) {
        return false;
      }

      const backupCodes = user.twoFactorBackupCodes as string[];
      const codeIndex = backupCodes.indexOf(backupCode);

      if (codeIndex === -1) {
        logger.warn('Invalid backup code used', { userId });
        return false;
      }

      // Remove the used backup code
      backupCodes.splice(codeIndex, 1);
      
      await this.prisma.user.update({
        where: { id: userId },
        data: { twoFactorBackupCodes: backupCodes },
      });

      logger.info('Backup code used successfully', { userId });
      return true;
    } catch (error) {
      logger.error('Failed to verify backup code', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  async regenerateBackupCodes(userId: string): Promise<string[]> {
    try {
      const backupCodes = this.generateBackupCodes();

      await this.prisma.user.update({
        where: { id: userId },
        data: { twoFactorBackupCodes: backupCodes },
      });

      logger.info('Backup codes regenerated', { userId });
      return backupCodes;
    } catch (error) {
      logger.error('Failed to regenerate backup codes', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      throw error;
    }
  }

  async isTwoFactorEnabled(userId: string): Promise<boolean> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { twoFactorEnabled: true },
      });

      return user?.twoFactorEnabled || false;
    } catch (error) {
      logger.error('Failed to check 2FA status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return false;
    }
  }

  private generateBackupCodes(): string[] {
    const codes: string[] = [];
    for (let i = 0; i < 10; i++) {
      codes.push(Math.random().toString(36).substring(2, 10).toUpperCase());
    }
    return codes;
  }
}
