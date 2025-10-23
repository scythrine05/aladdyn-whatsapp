import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { AuditLog } from '@/types';

const logger = createLogger({ service: 'audit-service' });

export class AuditService {
  constructor(private prisma: PrismaClient) {}

  async logAction(
    action: string,
    resource: string,
    resourceId?: string,
    details?: Record<string, any>,
    userId?: string,
    ip?: string,
    userAgent?: string
  ): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          ...(userId && { userId }),
          action,
          resource,
          ...(resourceId && { resourceId }),
          ...(details && { details: JSON.stringify(details) }),
          ...(ip && { ip }),
          ...(userAgent && { userAgent }),
          timestamp: new Date(),
        },
      });

      logger.info('Audit log created', {
        action,
        resource,
        resourceId,
        userId,
        ip,
      });
    } catch (error) {
      logger.error('Failed to create audit log', {
        error: error instanceof Error ? error.message : 'Unknown error',
        action,
        resource,
        resourceId,
        userId,
      });
    }
  }

  async getUserAuditLogs(
    userId: string,
    page: number = 1,
    limit: number = 50
  ): Promise<{ logs: AuditLog[]; total: number }> {
    try {
      const [logs, total] = await Promise.all([
        this.prisma.auditLog.findMany({
          where: { userId },
          orderBy: { timestamp: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.auditLog.count({
          where: { userId },
        }),
      ]);

      return {
        logs: logs.map((log: any) => ({
          ...log,
          details: log.details ? JSON.parse(log.details) : undefined,
        })) as AuditLog[],
        total,
      };
    } catch (error) {
      logger.error('Failed to get user audit logs', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId,
      });
      throw error;
    }
  }

  async getResourceAuditLogs(
    resource: string,
    resourceId?: string,
    page: number = 1,
    limit: number = 50
  ): Promise<{ logs: AuditLog[]; total: number }> {
    try {
      const whereClause: any = { resource };
      if (resourceId) {
        whereClause.resourceId = resourceId;
      }

      const [logs, total] = await Promise.all([
        this.prisma.auditLog.findMany({
          where: whereClause,
          orderBy: { timestamp: 'desc' },
          skip: (page - 1) * limit,
          take: limit,
        }),
        this.prisma.auditLog.count({
          where: whereClause,
        }),
      ]);

      return {
        logs: logs.map((log: any) => ({
          ...log,
          details: log.details ? JSON.parse(log.details) : undefined,
        })) as AuditLog[],
        total,
      };
    } catch (error) {
      logger.error('Failed to get resource audit logs', {
        error: error instanceof Error ? error.message : 'Unknown error',
        resource,
        resourceId,
      });
      throw error;
    }
  }

  async cleanupOldLogs(daysToKeep: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      const result = await this.prisma.auditLog.deleteMany({
        where: {
          timestamp: {
            lt: cutoffDate,
          },
        },
      });

      logger.info('Cleaned up old audit logs', {
        deletedCount: result.count,
        cutoffDate,
      });

      return result.count;
    } catch (error) {
      logger.error('Failed to cleanup old audit logs', {
        error: error instanceof Error ? error.message : 'Unknown error',
        daysToKeep,
      });
      throw error;
    }
  }
}
