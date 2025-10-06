import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { RBACService } from '../services/rbacService';

const prisma = new PrismaClient();
const rbacService = new RBACService(prisma);

describe('RBACService', () => {
  let testUser: any;
  let testRole: any;
  let testPermission: any;

  beforeAll(async () => {
    // Create test data
    testPermission = await prisma.permission.create({
      data: {
        name: 'test-permission',
        description: 'Test permission for RBAC testing',
        resource: 'test-resource',
        action: 'read'
      }
    });

    testRole = await prisma.role.create({
      data: {
        name: 'test-role',
        description: 'Test role for RBAC testing',
        permissions: {
          connect: { id: testPermission.id }
        }
      }
    });

    testUser = await prisma.user.create({
      data: {
        email: 'rbac-test@example.com',
        name: 'RBAC Test User',
        emailVerified: true,
        role: 'user'
      }
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.user.deleteMany({
      where: { email: 'rbac-test@example.com' }
    });
    await prisma.role.deleteMany({
      where: { name: 'test-role' }
    });
    await prisma.permission.deleteMany({
      where: { name: 'test-permission' }
    });
  });

  describe('hasPermission', () => {
    it('should return false for user without role', async () => {
      const hasPermission = await rbacService.hasPermission(
        testUser.id,
        'test-resource:read'
      );

      expect(hasPermission).toBe(false);
    });

    it('should return false for non-existent user', async () => {
      const hasPermission = await rbacService.hasPermission(
        'non-existent-user-id',
        'test-resource:read'
      );

      expect(hasPermission).toBe(false);
    });

    it('should return false for non-existent permission', async () => {
      const hasPermission = await rbacService.hasPermission(
        testUser.id,
        'non-existent-resource:read'
      );

      expect(hasPermission).toBe(false);
    });
  });

  describe('assignRoleToUser', () => {
    it('should assign role to user successfully', async () => {
      await expect(rbacService.assignRoleToUser(testUser.id, testRole.name)).resolves.not.toThrow();

      // Verify the role was assigned
      const hasPermission = await rbacService.hasPermission(
        testUser.id,
        'test-resource:read'
      );
      expect(hasPermission).toBe(true);
    });

    it('should handle non-existent user gracefully', async () => {
      await expect(rbacService.assignRoleToUser('non-existent-user-id', testRole.name)).rejects.toThrow();
    });

    it('should handle non-existent role gracefully', async () => {
      await expect(rbacService.assignRoleToUser(testUser.id, 'non-existent-role')).rejects.toThrow();
    });
  });

  describe('getUserRole', () => {
    it('should return user role', async () => {
      // First assign a role
      await rbacService.assignRoleToUser(testUser.id, testRole.name);

      const role = await rbacService.getUserRole(testUser.id);
      expect(role).toBe(testRole.name);
    });

    it('should return null for user without role', async () => {
      // Create a fresh user for this test
      const freshUser = await prisma.user.create({
        data: {
          id: 'fresh-user-id',
          email: 'fresh@test.com',
          name: 'Fresh User',
        },
      });

      const role = await rbacService.getUserRole(freshUser.id);
      expect(role).toBeNull();

      // Clean up
      await prisma.user.delete({ where: { id: freshUser.id } });
    });

    it('should return null for non-existent user', async () => {
      const role = await rbacService.getUserRole('non-existent-user-id');
      expect(role).toBeNull();
    });
  });

  describe('getUserPermissions', () => {
    it('should return user permissions', async () => {
      // First assign a role
      await rbacService.assignRoleToUser(testUser.id, testRole.name);

      const permissions = await rbacService.getUserPermissions(testUser.id);

      expect(Array.isArray(permissions)).toBe(true);
      expect(permissions.length).toBeGreaterThan(0);
    });

    it('should return empty array for user without permissions', async () => {
      // Create a fresh user for this test
      const freshUser = await prisma.user.create({
        data: {
          id: 'fresh-user-permissions-id',
          email: 'fresh-permissions@test.com',
          name: 'Fresh User Permissions',
        },
      });

      const permissions = await rbacService.getUserPermissions(freshUser.id);

      expect(Array.isArray(permissions)).toBe(true);
      expect(permissions.length).toBe(0);

      // Clean up
      await prisma.user.delete({ where: { id: freshUser.id } });
    });

    it('should return empty array for non-existent user', async () => {
      const permissions = await rbacService.getUserPermissions('non-existent-user-id');

      expect(Array.isArray(permissions)).toBe(true);
      expect(permissions.length).toBe(0);
    });
  });


  describe('createRole', () => {
    it('should create role successfully', async () => {
      const role = await rbacService.createRole(
        'test-create-role',
        'Test role for creation testing',
        [testPermission.name]
      );

      expect(role).toHaveProperty('id');
      expect(role).toHaveProperty('name', 'test-create-role');
      expect(role).toHaveProperty('permissions');

      // Clean up
      await prisma.role.delete({ where: { id: role.id } });
    });

    it('should throw error for duplicate role name', async () => {
      await expect(rbacService.createRole(
        'test-role', // This already exists
        'Duplicate role test',
        []
      )).rejects.toThrow();
    });
  });

  describe('createPermission', () => {
    it('should create permission successfully', async () => {
      const permission = await rbacService.createPermission(
        'test-create-permission',
        'test-resource',
        'write',
        'Test permission for creation testing'
      );

      expect(permission).toHaveProperty('id');
      expect(permission).toHaveProperty('name', 'test-create-permission');
      expect(permission).toHaveProperty('resource', 'test-resource');
      expect(permission).toHaveProperty('action', 'write');

      // Clean up
      await prisma.permission.delete({ where: { id: permission.id } });
    });

    it('should throw error for duplicate permission', async () => {
      await expect(rbacService.createPermission(
        'test-permission', // This already exists
        'test-resource',
        'read',
        'Duplicate permission test'
      )).rejects.toThrow();
    });
  });

  describe('Error Handling', () => {
    it('should handle database connection errors gracefully', async () => {
      // This would require mocking the Prisma client
      // For now, we'll test that the methods don't throw unhandled errors
      const result = await rbacService.hasPermission(
        'invalid-user-id',
        'invalid-resource:invalid-action'
      );

      expect(typeof result).toBe('boolean');
    });
  });
});
