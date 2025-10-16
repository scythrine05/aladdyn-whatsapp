import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'fix-collaborations' });

async function main() {
  logger.info('Fixing collaborations for n@n.com...');

  // Find n@n.com user
  const nixUser = await prisma.user.findUnique({ where: { email: 'n@n.com' } });
  if (!nixUser) {
    logger.error('n@n.com user not found.');
    return;
  }

  logger.info(`Found n@n.com user: ${nixUser.name} (${nixUser.id})`);

  // Find all other users
  const otherUsers = await prisma.user.findMany({
    where: { email: { not: 'n@n.com' } },
    include: { genies: true }
  });

  logger.info(`Found ${otherUsers.length} other users`);

  // Create collaborations for n@n.com to access other users' genies
  for (const user of otherUsers) {
    for (const genie of user.genies) {
      await prisma.genieCollaboration.upsert({
        where: {
          genieId_userId: {
            genieId: genie.id,
            userId: nixUser.id,
          },
        },
        update: { role: 'collaborator' },
        create: {
          genieId: genie.id,
          userId: nixUser.id,
          role: 'collaborator',
        },
      });
      logger.info(`Added collaboration: ${nixUser.name} -> ${genie.name} (owned by ${user.name})`);
    }
  }

  // Verify collaborations
  const collaborations = await prisma.genieCollaboration.findMany({
    where: { userId: nixUser.id },
    include: {
      genie: {
        include: {
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
      },
    },
  });

  logger.info(`Found ${collaborations.length} collaborations for n@n.com`);
  for (const collab of collaborations) {
    logger.info(`- ${collab.genie?.name || 'null'} (${collab.role}) owned by ${collab.genie?.user?.name || 'unknown'}`);
  }

  console.log(`\n✅ Collaborations Fixed:\n=======================\nUser: ${nixUser.name} (${nixUser.email})\nUser ID: ${nixUser.id}\nCollaborations: ${collaborations.length}\n\nNow test the API again!`);
}

main()
  .catch((e) => {
    logger.error('Error fixing collaborations', { error: e });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
