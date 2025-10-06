import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export const createTestUser = async (overrides: any = {}) => {
  const defaultUser = {
    email: `test-${Date.now()}@example.com`,
    name: 'Test User',
    emailVerified: true,
    role: 'user',
    ...overrides
  };

  return await prisma.user.create({
    data: defaultUser
  });
};

export const createTestRole = async (overrides: any = {}) => {
  const defaultRole = {
    name: `test-role-${Date.now()}`,
    description: 'Test role',
    ...overrides
  };

  return await prisma.role.create({
    data: defaultRole
  });
};

export const createTestPermission = async (overrides: any = {}) => {
  const defaultPermission = {
    name: `test-permission-${Date.now()}`,
    description: 'Test permission',
    resource: 'test-resource',
    action: 'read',
    ...overrides
  };

  return await prisma.permission.create({
    data: defaultPermission
  });
};

export const cleanupTestData = async () => {
  await prisma.auditLog.deleteMany();
  await prisma.session.deleteMany();
  await prisma.account.deleteMany();
  await prisma.verificationToken.deleteMany();
  await prisma.user.deleteMany({
    where: {
      email: {
        contains: 'test'
      }
    }
  });
  await prisma.role.deleteMany({
    where: {
      name: {
        contains: 'test-role'
      }
    }
  });
  await prisma.permission.deleteMany({
    where: {
      name: {
        contains: 'test-permission'
      }
    }
  });
};

export const waitForServer = async (ms: number = 1000) => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

export const mockExternalServices = () => {
  // Mock Puppeteer
  jest.mock('puppeteer', () => ({
    launch: jest.fn().mockResolvedValue({
      newPage: jest.fn().mockResolvedValue({
        setUserAgent: jest.fn(),
        setViewport: jest.fn(),
        goto: jest.fn().mockResolvedValue({ ok: () => true }),
        content: jest.fn().mockResolvedValue(`
          <html>
            <body>
              <h1>Test Page</h1>
              <p>This is test content for scraping.</p>
              <a href="/internal-link">Internal Link</a>
              <a href="https://external.com">External Link</a>
            </body>
          </html>
        `),
        close: jest.fn(),
      }),
      close: jest.fn(),
    }),
  }));

  // Mock OpenAI
  jest.mock('openai', () => ({
    OpenAI: jest.fn().mockImplementation(() => ({
      embeddings: {
        create: jest.fn().mockResolvedValue({
          data: [{ embedding: new Array(1536).fill(0.1) }]
        })
      },
      chat: {
        completions: {
          create: jest.fn().mockResolvedValue({
            choices: [{
              message: {
                content: 'This is a test response from the AI.'
              }
            }]
          })
        }
      }
    }))
  }));

  // Mock AstraDB
  jest.mock('@datastax/astra-db-ts', () => ({
    DataAPIClient: jest.fn().mockImplementation(() => ({
      db: jest.fn().mockReturnValue({
        collection: jest.fn().mockReturnValue({
          insertOne: jest.fn().mockResolvedValue({ insertedId: 'test-id' }),
          find: jest.fn().mockReturnValue({
            vector: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  text: 'Test document content',
                  website_url: 'https://example.com',
                  website_id: 'test-website',
                  $similarity: 0.95
                }
              ])
            })
          })
        })
      })
    }))
  }));
};
