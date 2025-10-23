import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-collaborations' });

async function seedCollaborations() {
  try {
    logger.info('Setting up genie collaborations...');

    // Find n@n.com user
    const nUser = await prisma.user.findUnique({
      where: { email: 'n@n.com' }
    });

    if (!nUser) {
      logger.error('User n@n.com not found');
      return;
    }

    // Find all genies that are NOT owned by n@n.com
    const otherGenies = await prisma.genie.findMany({
      where: {
        userId: {
          not: nUser.id
        }
      },
      include: {
        user: {
          select: {
            name: true,
            email: true
          }
        }
      }
    });

    logger.info(`Found ${otherGenies.length} genies to add collaborations for`);

    // Add n@n.com as collaborator to all other genies
    for (const genie of otherGenies) {
      try {
        await prisma.genieCollaboration.create({
          data: {
            genieId: genie.id,
            userId: nUser.id,
            role: 'collaborator',
          },
        });
        logger.info(`Added collaboration: n@n.com -> ${genie.name} (owned by ${genie.user?.name || 'Unknown'})`);
      } catch (error: any) {
        if (error.code === 'P2002') {
          logger.info(`Collaboration already exists: n@n.com -> ${genie.name}`);
        } else {
          throw error;
        }
      }
    }

    // Also add owner collaborations for each genie's actual owner
    for (const genie of otherGenies) {
      try {
        await prisma.genieCollaboration.create({
          data: {
            genieId: genie.id,
            userId: genie.userId!,
            role: 'owner',
          },
        });
        logger.info(`Added owner collaboration: ${genie.user?.name || 'Unknown'} -> ${genie.name}`);
      } catch (error: any) {
        if (error.code === 'P2002') {
          logger.info(`Owner collaboration already exists: ${genie.user?.name || 'Unknown'} -> ${genie.name}`);
        } else {
          throw error;
        }
      }
    }

    logger.info('Collaboration setup completed!');
    
    console.log('\n✅ Genie Collaborations Created:');
    console.log('================================\n');
    
    // Display collaboration summary
    const collaborations = await prisma.genieCollaboration.findMany({
      include: {
        user: {
          select: {
            name: true,
            email: true
          }
        },
        genie: {
          select: {
            name: true
          }
        }
      }
    });

    // Group by user
    const userCollaborations = collaborations.reduce((acc: any, collab: any) => {
      const userKey = collab.user.email;
      if (!acc[userKey]) {
        acc[userKey] = {
          name: collab.user.name,
          email: collab.user.email,
          genies: []
        };
      }
      acc[userKey].genies.push({
        name: collab.genie.name,
        role: collab.role
      });
      return acc;
    }, {} as any);

    Object.values(userCollaborations).forEach((user: any) => {
      console.log(`${user.name} (${user.email}):`);
      user.genies.forEach((genie: any) => {
        console.log(`  - ${genie.name} (${genie.role})`);
      });
      console.log('');
    });

    console.log(`Total Collaborations: ${collaborations.length}`);
    
  } catch (error) {
    logger.error('Error setting up collaborations', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedCollaborations()
  .catch((error) => {
    console.error('Failed to setup collaborations:', error);
    process.exit(1);
  });
