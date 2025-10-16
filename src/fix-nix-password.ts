import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'fix-nix-password' });

async function main() {
  logger.info('Fixing Nix user password...');

  const email = 'n@n.com';
  const password = 'n@n.com'; // Password same as email

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    logger.error(`User ${email} not found.`);
    return;
  }

  const hashedPassword = await bcrypt.hash(password, 10);
  
  await prisma.user.update({
    where: { email },
    data: { password: hashedPassword }
  });

  logger.info(`Password updated for ${email}`);

  console.log(`\n✅ Password Fixed:\n==================\nEmail: ${email}\nPassword: ${password}\n\nYou can now login!`);
}

main()
  .catch((e) => {
    logger.error('Error fixing password', { error: e });
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });