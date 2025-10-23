import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { RBACRole, RBACPermission } from '@/types';

const logger = createLogger({ service: 'rbac-service' });

export class RBACService {
  constructor(private prisma: PrismaClient) {}

  async createRole(
    name: string,
    description: string,
    permissions: string[]
  ): Promise<RBACRole> {
    try {
      const role = await this.prisma.role.create({
        data: {
          name,
          description,
          permissions,
        },
      });

      logger.info('Role created', { roleId: role.id, name, permissions });

      return {
        id: role.id,
        name: role.name,
        permissions: role.permissions as string[],
      };
    } catch (error) {
      logger.error('Failed to create role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        name,
        permissions,
      });
      throw error;
    }
  }

  async createPermission(
    name: string,
    resource: string,
    action: string,
    description?: string
  ): Promise<RBACPermission> {
    try {
      const permission = await this.prisma.permission.create({
        data: {
          name,
          resource,
          action,
          ...(description && { description }),
        },
      });

      logger.info('Permission created', {
        permissionId: permission.id,
        name,
        resource,
        action,
      });

      return {
        id: permission.id,
        name: permission.name,
        resource: permission.resource,
        action: permission.action,
      };
    } catch (error) {
      logger.error('Failed to create permission', {
        error: error instanceof Error ? error.message : 'Unknown error',
        name,
        resource,
        action,
      });
      throw error;
    }
  }

  async assignRoleToUser(userId: string, roleName: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { role: roleName },
      });

      logger.info('Role assigned to user', { userId, roleName });
    } catch (error) {
      logger.error('Failed to assign role to user', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        roleName,
      });
      throw error;
    }
  }

  async getUserRole(userId: string): Promise<string | null> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      return user?.role || null;
    } catch (error) {
      logger.error('Failed to get user role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return null;
    }
  }

  async getUserPermissions(userId: string): Promise<string[]> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { role: true },
      });

      if (!user?.role) {
        return [];
      }

      const role = await this.prisma.role.findUnique({
        where: { name: user.role },
        select: { permissions: true },
      });

      return (role?.permissions as string[]) || [];
    } catch (error) {
      logger.error('Failed to get user permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      return [];
    }
  }

  async hasPermission(userId: string, permission: string): Promise<boolean> {
    try {
      const userPermissions = await this.getUserPermissions(userId);
      return userPermissions.includes(permission);
    } catch (error) {
      logger.error('Failed to check user permission', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        permission,
      });
      return false;
    }
  }

  async hasRole(userId: string, roleName: string): Promise<boolean> {
    try {
      const userRole = await this.getUserRole(userId);
      return userRole === roleName;
    } catch (error) {
      logger.error('Failed to check user role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
        roleName,
      });
      return false;
    }
  }

  async getAllRoles(): Promise<RBACRole[]> {
    try {
      const roles = await this.prisma.role.findMany({
        orderBy: { name: 'asc' },
      });

      return roles.map((role: any) => ({
        id: role.id,
        name: role.name,
        permissions: role.permissions as string[],
      }));
    } catch (error) {
      logger.error('Failed to get all roles', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  async getAllPermissions(): Promise<RBACPermission[]> {
    try {
      const permissions = await this.prisma.permission.findMany({
        orderBy: { name: 'asc' },
      });

      return permissions.map((permission: any) => ({
        id: permission.id,
        name: permission.name,
        resource: permission.resource,
        action: permission.action,
      }));
    } catch (error) {
      logger.error('Failed to get all permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
      });
      throw error;
    }
  }

  async updateRolePermissions(
    roleName: string,
    permissions: string[]
  ): Promise<void> {
    try {
      await this.prisma.role.update({
        where: { name: roleName },
        data: { permissions },
      });

      logger.info('Role permissions updated', { roleName, permissions });
    } catch (error) {
      logger.error('Failed to update role permissions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        roleName,
        permissions,
      });
      throw error;
    }
  }

  async deleteRole(roleName: string): Promise<void> {
    try {
      await this.prisma.role.delete({
        where: { name: roleName },
      });

      logger.info('Role deleted', { roleName });
    } catch (error) {
      logger.error('Failed to delete role', {
        error: error instanceof Error ? error.message : 'Unknown error',
        roleName,
      });
      throw error;
    }
  }

  async deletePermission(permissionName: string): Promise<void> {
    try {
      await this.prisma.permission.delete({
        where: { name: permissionName },
      });

      logger.info('Permission deleted', { permissionName });
    } catch (error) {
      logger.error('Failed to delete permission', {
        error: error instanceof Error ? error.message : 'Unknown error',
        permissionName,
      });
      throw error;
    }
  }
}
