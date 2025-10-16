import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-nix-user' });

async function main() {
  logger.info('Creating Nix user...');

  const email = 'n@n.com';
  const password = 'password123';
  const name = 'Nix';

  const existingUser = await prisma.user.findUnique({ where: { email } });

  if (existingUser) {
    logger.info(`User ${email} already exists. Skipping creation.`);
  } else {
    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        email,
        name,
        password: hashedPassword,
        emailVerified: true,
        role: 'user',
      },
    });

    logger.info(`Nix user ${user.email} created successfully!`);
  }

  // Update existing genies to belong to n@n.com user
  const nixUser = await prisma.user.findUnique({ where: { email } });
  if (nixUser) {
    const updatedGenies = await prisma.genie.updateMany({
      where: { userId: null },
      data: { userId: nixUser.id }
    });
    
    logger.info(`Updated ${updatedGenies.count} genies to belong to ${email}`);
  }

  console.log(`\n✅ Nix User Setup Complete:\n==========================\nEmail: ${email}\nPassword: ${password}\nName: ${name}\n\nYou can now login with these credentials!`);
}

main()
  .catch((e) => {
    logger.error('Error creating Nix user', { error: e });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
