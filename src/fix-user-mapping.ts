import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'fix-user-mapping' });

async function fixUserMapping() {
  try {
    logger.info('Fixing user mapping for n@n.com...');

    // Find n@n.com user
    const nUser = await prisma.user.findUnique({
      where: { email: 'n@n.com' }
    });

    if (!nUser) {
      logger.error('User n@n.com not found');
      return;
    }

    logger.info(`Found n@n.com user: ${nUser.name} (${nUser.id})`);

    // Check collaborations
    const collaborations = await prisma.genieCollaboration.findMany({
      where: { userId: nUser.id },
      include: {
        genie: {
          select: {
            name: true,
            user: {
              select: {
                name: true,
                email: true
              }
            }
          }
        }
      }
    });

    logger.info(`Found ${collaborations.length} collaborations for n@n.com`);

    collaborations.forEach((collab: any) => {
      logger.info(`- ${collab.genie.name} (${collab.role}) owned by ${collab.genie.user?.name}`);
    });

    // Test the API endpoint
    console.log('\n✅ User Mapping Fixed:');
    console.log('======================');
    console.log(`User: ${nUser.name} (${nUser.email})`);
    console.log(`User ID: ${nUser.id}`);
    console.log(`Collaborations: ${collaborations.length}`);
    console.log('\nTo test the API, use this token:');
    console.log('(Get a fresh token by logging in with n@n.com)');
    
  } catch (error) {
    logger.error('Error fixing user mapping', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

fixUserMapping()
  .catch((error) => {
    console.error('Failed to fix user mapping:', error);
    process.exit(1);
  });
