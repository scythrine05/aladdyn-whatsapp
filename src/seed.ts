import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';
import { RBACService } from './services/rbacService.js';

const logger = createLogger({ service: 'seed' });
const prisma = new PrismaClient();

async function main(): Promise<void> {
  logger.info('🌱 Starting database seed...');

  const rbacService = new RBACService(prisma);

  try {
    // Create default permissions
    const permissions = [
      { name: 'user:read', resource: 'user', action: 'read', description: 'Read user information' },
      { name: 'user:write', resource: 'user', action: 'write', description: 'Write user information' },
      { name: 'user:delete', resource: 'user', action: 'delete', description: 'Delete user' },
      { name: 'admin:read', resource: 'admin', action: 'read', description: 'Read admin information' },
      { name: 'admin:write', resource: 'admin', action: 'write', description: 'Write admin information' },
      { name: 'audit:read', resource: 'audit', action: 'read', description: 'Read audit logs' },
    ];

    for (const permission of permissions) {
      try {
        await rbacService.createPermission(
          permission.name,
          permission.resource,
          permission.action,
          permission.description
        );
        logger.info(`✅ Permission created: ${permission.name}`);
      } catch (error) {
        logger.warn(`⚠️ Permission ${permission.name} might already exist`);
      }
    }

    // Create default roles
    const roles = [
      {
        name: 'user',
        description: 'Regular user with basic permissions',
        permissions: ['user:read', 'user:write'],
      },
      {
        name: 'admin',
        description: 'Administrator with full permissions',
        permissions: ['user:read', 'user:write', 'user:delete', 'admin:read', 'admin:write', 'audit:read'],
      },
      {
        name: 'moderator',
        description: 'Moderator with limited admin permissions',
        permissions: ['user:read', 'user:write', 'audit:read'],
      },
    ];

    for (const role of roles) {
      try {
        await rbacService.createRole(role.name, role.description, role.permissions);
        logger.info(`✅ Role created: ${role.name}`);
      } catch (error) {
        logger.warn(`⚠️ Role ${role.name} might already exist`);
      }
    }

    // Create a test user (optional)
    try {
      const testUser = await prisma.user.upsert({
        where: { email: 'test@example.com' },
        update: {},
        create: {
          email: 'test@example.com',
          name: 'Test User',
          emailVerified: true,
          role: 'user',
        },
      });

      logger.info('✅ Test user created:', { userId: testUser.id, email: testUser.email });
    } catch (error) {
      logger.warn('⚠️ Test user might already exist');
    }

    // Create an admin user (optional)
    try {
      const adminUser = await prisma.user.upsert({
        where: { email: 'admin@example.com' },
        update: {},
        create: {
          email: 'admin@example.com',
          name: 'Admin User',
          emailVerified: true,
          role: 'admin',
        },
      });

      logger.info('✅ Admin user created:', { userId: adminUser.id, email: adminUser.email });
    } catch (error) {
      logger.warn('⚠️ Admin user might already exist');
    }

    logger.info('🌱 Database seeded successfully!');
  } catch (error) {
    logger.error('❌ Error seeding database:', { error });
    throw error;
  }
}

main()
  .catch((e) => {
    logger.error('❌ Seed failed:', { error: e });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
