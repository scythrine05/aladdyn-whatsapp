import { beforeAll, afterAll, afterEach } from '@jest/globals';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'test-setup' });

// Custom Jest matchers
expect.extend({
  toBeOneOf(received: any, expected: any[]) {
    const pass = expected.includes(received);
    if (pass) {
      return {
        message: () => `expected ${received} not to be one of ${expected}`,
        pass: true,
      };
    } else {
      return {
        message: () => `expected ${received} to be one of ${expected}`,
        pass: false,
      };
    }
  },
});

// Extend Jest matchers type
declare global {
  namespace jest {
    interface Matchers<R> {
      toBeOneOf(expected: any[]): R;
    }
  }
}

beforeAll(async () => {
  try {
    await prisma.$connect();
    logger.info('Connected to test database');
  } catch (error) {
    logger.error('Failed to connect to test database', { error });
    throw error;
  }
});

afterAll(async () => {
  try {
    // Clean up test data
    await prisma.auditLog.deleteMany({
      where: {
        action: {
          startsWith: 'TEST_'
        }
      }
    });
    
    await prisma.$disconnect();
    logger.info('Disconnected from test database');
  } catch (error) {
    logger.error('Failed to clean up test database', { error });
  }
});

afterEach(async () => {
  // Clean up after each test
  try {
    await prisma.auditLog.deleteMany({
      where: {
        action: {
          startsWith: 'TEST_'
        }
      }
    });
  } catch (error) {
    logger.error('Failed to clean up test data', { error });
  }
});