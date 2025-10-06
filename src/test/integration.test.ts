import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import app from '../server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// Mock external services for integration tests
jest.mock('puppeteer', () => ({
  launch: jest.fn().mockResolvedValue({
    newPage: jest.fn().mockResolvedValue({
      setUserAgent: jest.fn(),
      setViewport: jest.fn(),
      goto: jest.fn().mockResolvedValue({ ok: () => true }),
      content: jest.fn().mockResolvedValue(`
        <html>
          <body>
            <h1>Integration Test Page</h1>
            <p>This is content for integration testing.</p>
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
              content: 'This is an integration test response from the AI agent.'
            }
          }]
        })
      }
    }
  }))
}));

jest.mock('@datastax/astra-db-ts', () => ({
  DataAPIClient: jest.fn().mockImplementation(() => ({
    db: jest.fn().mockReturnValue({
      collection: jest.fn().mockReturnValue({
        insertOne: jest.fn().mockResolvedValue({ insertedId: 'test-id' }),
        find: jest.fn().mockReturnValue({
          vector: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              {
                text: 'Integration test document content',
                website_url: 'https://example.com',
                website_id: 'integration-test-website',
                $similarity: 0.95
              }
            ])
          })
        })
      })
    })
  }))
}));

describe('Integration Tests', () => {
  let testUser: any;

  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Create test user
    testUser = await prisma.user.create({
      data: {
        email: 'integration-test@example.com',
        name: 'Integration Test User',
        emailVerified: true,
        role: 'user',
      },
    });
  });

  afterAll(async () => {
    // Clean up test data
    await prisma.user.deleteMany({
      where: { email: 'integration-test@example.com' }
    });
  });

  describe('Complete Scraping and Agent Workflow', () => {
    it('should complete full scraping to agent workflow', async () => {
      // Step 1: Scrape a website
      const scrapeResponse = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      expect(scrapeResponse.body).toHaveProperty('content');
      expect(scrapeResponse.body).toHaveProperty('internalLinks');
      expect(scrapeResponse.body).toHaveProperty('externalLinks');

      // Step 2: Store the scraped content
      const storeResponse = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'integration-test-website',
          websiteUrl: 'https://example.com',
          content: scrapeResponse.body.content
        })
        .expect(200);

      expect(storeResponse.body).toHaveProperty('success', true);
      expect(storeResponse.body).toHaveProperty('websiteId', 'integration-test-website');
      expect(storeResponse.body).toHaveProperty('chunksStored');

      // Step 3: Query the stored content
      const chatResponse = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId: 'integration-test-website',
          query: 'What is this website about?'
        })
        .expect(200);

      expect(chatResponse.body).toHaveProperty('success', true);
      expect(chatResponse.body).toHaveProperty('response');
      expect(chatResponse.body).toHaveProperty('sources');
      expect(Array.isArray(chatResponse.body.sources)).toBe(true);
    });

    it('should handle multiple website scraping and querying', async () => {
      const websites = [
        { id: 'site-1', url: 'https://example1.com' },
        { id: 'site-2', url: 'https://example2.com' }
      ];

      // Scrape multiple websites
      for (const site of websites) {
        const scrapeResponse = await request(app)
          .post('/api/scrape')
          .send({ url: site.url })
          .expect(200);

        const storeResponse = await request(app)
          .post('/api/agent/store')
          .send({
            websiteId: site.id,
            websiteUrl: site.url,
            content: scrapeResponse.body.content
          })
          .expect(200);

        expect(storeResponse.body.success).toBe(true);
      }

      // Query each website
      for (const site of websites) {
        const chatResponse = await request(app)
          .post('/api/agent/chat')
          .send({
            websiteId: site.id,
            query: 'What is this website about?'
          })
          .expect(200);

        expect(chatResponse.body.success).toBe(true);
        expect(chatResponse.body.response).toBeDefined();
      }
    });
  });

  describe('Authentication and Authorization Flow', () => {
    it('should handle protected routes correctly', async () => {
      // Test protected route without authentication
      const protectedResponse = await request(app)
        .get('/api/protected')
        .expect(401);

      expect(protectedResponse.body.success).toBe(false);
      expect(protectedResponse.body.error).toBe('Authentication required');

      // Test public routes
      const healthResponse = await request(app)
        .get('/api/health')
        .expect(200);

      expect(healthResponse.body.status).toBe('healthy');
    });

    it('should handle 2FA flow', async () => {
      // Test 2FA enable without authentication
      const enable2FAResponse = await request(app)
        .post('/api/auth/2fa/enable')
        .expect(401);

      expect(enable2FAResponse.body.success).toBe(false);
      expect(enable2FAResponse.body.error).toBe('Authentication required');

      // Test 2FA verify without authentication
      const verify2FAResponse = await request(app)
        .post('/api/auth/2fa/verify')
        .send({ token: '123456' })
        .expect(401);

      expect(verify2FAResponse.body.success).toBe(false);
      expect(verify2FAResponse.body.error).toBe('Authentication required');
    });
  });

  describe('Error Handling and Recovery', () => {
    it('should handle malformed requests gracefully', async () => {
      // Test malformed JSON
      const malformedResponse = await request(app)
        .post('/api/scrape')
        .set('Content-Type', 'application/json')
        .send('invalid json')
        .expect(400);

      expect(malformedResponse.body.success).toBe(false);

      // Test missing required fields
      const missingFieldsResponse = await request(app)
        .post('/api/agent/store')
        .send({})
        .expect(400);

      expect(missingFieldsResponse.body.success).toBe(false);
      expect(missingFieldsResponse.body.error).toContain('required');
    });

    it('should handle rate limiting correctly', async () => {
      // Make multiple requests to trigger rate limiting
      const promises = Array(25).fill(null).map(() => 
        request(app).get('/api/health')
      );
      
      const responses = await Promise.all(promises);
      
      // Some requests should be rate limited
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
      
      // Rate limited responses should have proper error format
      rateLimitedResponses.forEach(response => {
        expect(response.body.success).toBe(false);
        expect(response.body.error).toContain('rate limit');
      });
    });

    it('should handle large payloads correctly', async () => {
      // Test with large content
      const largeContent = 'x'.repeat(5 * 1024 * 1024); // 5MB
      
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com', content: largeContent })
        .expect(200);

      expect(response.body).toHaveProperty('content');
    });
  });

  describe('Database Integration', () => {
    it('should handle database operations correctly', async () => {
      // Test audit logging
      const auditService = require('../services/auditService').AuditService;
      const audit = new auditService(prisma);

      await audit.logAction(
        'INTEGRATION_TEST',
        'test_resource',
        'test_id',
        { test: 'data' },
        testUser.id,
        '127.0.0.1',
        'integration-test-agent'
      );

      const logs = await audit.getUserAuditLogs(testUser.id, 1, 10);
      expect(logs.logs).toHaveLength(1);
      expect(logs.logs[0].action).toBe('INTEGRATION_TEST');
    });

    it('should handle RBAC operations correctly', async () => {
      const rbacService = require('../services/rbacService').RBACService;
      const rbac = new rbacService(prisma);

      // Create a test permission
      const permission = await rbac.createPermission({
        name: 'integration-test-permission',
        description: 'Integration test permission',
        resource: 'test-resource',
        action: 'read'
      });

      expect(permission).toHaveProperty('id');
      expect(permission.name).toBe('integration-test-permission');

      // Create a test role
      const role = await rbac.createRole({
        name: 'integration-test-role',
        description: 'Integration test role',
        permissions: [permission.id]
      });

      expect(role).toHaveProperty('id');
      expect(role.name).toBe('integration-test-role');

      // Assign role to user
      const assigned = await rbac.assignRole(testUser.id, role.id);
      expect(assigned).toBe(true);

      // Check permissions
      const hasPermission = await rbac.hasPermission(
        testUser.id,
        'test-resource',
        'read'
      );
      expect(hasPermission).toBe(true);

      // Clean up
      await rbac.removeRole(testUser.id, role.id);
      await prisma.role.delete({ where: { id: role.id } });
      await prisma.permission.delete({ where: { id: permission.id } });
    });
  });

  describe('Performance and Load Testing', () => {
    it('should handle concurrent requests', async () => {
      const concurrentRequests = Array(10).fill(null).map(() => 
        request(app).get('/api/health')
      );

      const responses = await Promise.all(concurrentRequests);
      
      // All requests should succeed
      responses.forEach(response => {
        expect(response.status).toBeOneOf([200, 429]); // 200 or rate limited
      });
    });

    it('should handle multiple scraping operations', async () => {
      const urls = [
        'https://example1.com',
        'https://example2.com',
        'https://example3.com'
      ];

      const scrapePromises = urls.map(url => 
        request(app).post('/api/scrape').send({ url })
      );

      const responses = await Promise.all(scrapePromises);
      
      responses.forEach(response => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty('content');
      });
    });

    it('should maintain response times under load', async () => {
      const startTime = Date.now();
      
      const promises = Array(5).fill(null).map(() => 
        request(app).get('/api/health')
      );

      await Promise.all(promises);
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds
    });
  });

  describe('Data Consistency', () => {
    it('should maintain data consistency across operations', async () => {
      const websiteId = 'consistency-test-website';
      const websiteUrl = 'https://consistency-test.com';
      const content = 'Consistency test content';

      // Store data
      const storeResponse = await request(app)
        .post('/api/agent/store')
        .send({ websiteId, websiteUrl, content })
        .expect(200);

      expect(storeResponse.body.websiteId).toBe(websiteId);

      // Query the same data
      const chatResponse = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId,
          query: 'What is this about?'
        })
        .expect(200);

      expect(chatResponse.body.success).toBe(true);
      expect(chatResponse.body.sources).toBeDefined();
    });
  });

  describe('Security Integration', () => {
    it('should handle security headers correctly', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      // Check security headers
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['content-security-policy']).toBeDefined();
    });

    it('should handle CORS correctly', async () => {
      const response = await request(app)
        .options('/api/health')
        .set('Origin', 'http://localhost:3060')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toBeDefined();
    });
  });
});
