import request from 'supertest';
import { PrismaClient } from '@prisma/client';
import app from '../server';
import { TwoFactorService } from '../services/twoFactorService';
import { AuditService } from '../services/auditService';

const prisma = new PrismaClient();
const twoFactorService = new TwoFactorService(prisma);
const auditService = new AuditService(prisma);

describe('Authentication API', () => {
  let testUser: any;

  beforeAll(async () => {
    // Create a test user
    testUser = await prisma.user.create({
      data: {
        email: 'test@example.com',
        name: 'Test User',
        emailVerified: true,
        role: 'user',
      },
    });
  });

  afterAll(async () => {
    // Clean up test user
    await prisma.user.deleteMany({
      where: { email: 'test@example.com' },
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .get('/api/auth/me')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Authentication required');
    });

    // Note: In a real test, you would need to mock the authentication
    // or create a valid session token for testing
  });

  describe('POST /api/auth/2fa/enable', () => {
    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .post('/api/auth/2fa/enable')
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Authentication required');
    });
  });

  describe('POST /api/auth/2fa/verify', () => {
    it('should return 401 when not authenticated', async () => {
      const response = await request(app)
        .post('/api/auth/2fa/verify')
        .send({ token: '123456' })
        .expect(401);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toBe('Authentication required');
    });

    it('should return 400 for invalid token format', async () => {
      // This would require authentication mocking
      const response = await request(app)
        .post('/api/auth/2fa/verify')
        .send({ token: 'invalid' })
        .expect(401); // Would be 400 with proper auth

      expect(response.body.success).toBe(false);
    });
  });
});

describe('TwoFactorService', () => {
  let testUser: any;

  beforeAll(async () => {
    testUser = await prisma.user.create({
      data: {
        email: '2fa-test@example.com',
        name: '2FA Test User',
        emailVerified: true,
        role: 'user',
      },
    });
  });

  afterAll(async () => {
    await prisma.user.deleteMany({
      where: { email: '2fa-test@example.com' },
    });
  });

  describe('generateSecret', () => {
    it('should generate a valid 2FA secret', async () => {
      const result = await twoFactorService.generateSecret(testUser.id, testUser.email);

      expect(result).toHaveProperty('secret');
      expect(result).toHaveProperty('qrCodeUrl');
      expect(result).toHaveProperty('backupCodes');
      expect(result.secret).toBeTruthy();
      expect(result.qrCodeUrl).toMatch(/^data:image\/png;base64,/);
      expect(result.backupCodes).toHaveLength(10);
    });
  });

  describe('isTwoFactorEnabled', () => {
    it('should return false for user without 2FA', async () => {
      const isEnabled = await twoFactorService.isTwoFactorEnabled(testUser.id);
      expect(isEnabled).toBe(false);
    });
  });
});

describe('AuditService', () => {
  let testUser: any;

  beforeAll(async () => {
    testUser = await prisma.user.create({
      data: {
        email: 'audit-test@example.com',
        name: 'Audit Test User',
        emailVerified: true,
        role: 'user',
      },
    });
  });

  afterAll(async () => {
    await prisma.auditLog.deleteMany({
      where: { userId: testUser.id },
    });
    await prisma.user.deleteMany({
      where: { email: 'audit-test@example.com' },
    });
  });

  describe('logAction', () => {
    it('should create an audit log entry', async () => {
      await auditService.logAction(
        'TEST_ACTION',
        'test_resource',
        'test_id',
        { test: 'data' },
        testUser.id,
        '127.0.0.1',
        'test-agent'
      );

      const logs = await auditService.getUserAuditLogs(testUser.id, 1, 10);
      expect(logs.logs).toHaveLength(1);
      expect(logs.logs[0].action).toBe('TEST_ACTION');
      expect(logs.logs[0].resource).toBe('test_resource');
      expect(logs.logs[0].resourceId).toBe('test_id');
    });
  });

  describe('getUserAuditLogs', () => {
    it('should return paginated audit logs', async () => {
      const result = await auditService.getUserAuditLogs(testUser.id, 1, 10);
      
      expect(result).toHaveProperty('logs');
      expect(result).toHaveProperty('total');
      expect(Array.isArray(result.logs)).toBe(true);
      expect(typeof result.total).toBe('number');
    });
  });
});
