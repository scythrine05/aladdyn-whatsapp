import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-user' });

async function createTestUser() {
  try {
    logger.info('Creating test user...');

    // Check if user already exists
    const existingUser = await prisma.user.findUnique({
      where: { email: 'test@example.com' }
    });

    if (existingUser) {
      logger.info('Test user already exists');
      console.log('\n✅ Test User:');
      console.log(`Email: test@example.com`);
      console.log(`Password: password123`);
      return;
    }

    // Create test user
    const hashedPassword = await bcrypt.hash('password123', 12);
    
    const user = await prisma.user.create({
      data: {
        email: 'test@example.com',
        name: 'Test User',
        password: hashedPassword,
        emailVerified: true,
      },
    });

    logger.info('Test user created successfully', { userId: user.id });
    
    console.log('\n✅ Test User Created:');
    console.log(`Email: test@example.com`);
    console.log(`Password: password123`);
    console.log(`User ID: ${user.id}`);
    
  } catch (error) {
    logger.error('Error creating test user', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

createTestUser()
  .catch((error) => {
    console.error('Failed to create test user:', error);
    process.exit(1);
  });
