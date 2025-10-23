import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { AuthController } from '@/controllers/authController';
import { TwoFactorService } from '@/services/twoFactorService';
import { AuditService } from '@/services/auditService';
import { authenticate, requireEmailVerified } from '@/middleware/auth';
import { validate } from '@/utils/validation';
import { verify2FASchema, paginationSchema } from '@/utils/validation';
import { authLimiter, twoFactorLimiter } from '@/middleware/rateLimiter';

const router = Router();
const prisma = new PrismaClient();
const twoFactorService = new TwoFactorService(prisma);
const auditService = new AuditService(prisma);
const authController = new AuthController(prisma, twoFactorService, auditService);

// Apply rate limiting to all auth routes
// router.use(authLimiter);

// Email authentication routes
router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authenticate, authController.logout);

// Get current user
router.get('/me', authenticate, authController.getCurrentUser);

// Verify token endpoint
router.post('/verify-token', authenticate, authController.verifyToken);

// Two-factor authentication routes
router.post(
  '/2fa/enable',
  authenticate,
  requireEmailVerified,
  authController.enableTwoFactor
);

router.post(
  '/2fa/verify',
  authenticate,
  requireEmailVerified,
  // twoFactorLimiter,
  validate(verify2FASchema),
  authController.verifyTwoFactor
);

router.post(
  '/2fa/disable',
  authenticate,
  requireEmailVerified,
  // twoFactorLimiter,
  validate(verify2FASchema),
  authController.disableTwoFactor
);

router.post(
  '/2fa/backup-codes',
  authenticate,
  requireEmailVerified,
  authController.regenerateBackupCodes
);

// Audit logs
router.get(
  '/audit-logs',
  authenticate,
  validate(paginationSchema),
  authController.getAuditLogs
);

export default router;
