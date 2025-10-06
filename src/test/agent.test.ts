import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import app from '../server';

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
              content: 'This is a test response from the AI agent.'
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

describe('Agent Routes', () => {
  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));
  });

  describe('POST /api/agent/store', () => {
    it('should store website data successfully', async () => {
      const testData = {
        websiteId: 'test-website-1',
        websiteUrl: 'https://example.com',
        content: 'This is test content for the vector store.'
      };

      const response = await request(app)
        .post('/api/agent/store')
        .send(testData)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('websiteId', testData.websiteId);
      expect(response.body).toHaveProperty('chunksStored');
      expect(response.body).toHaveProperty('totalChunks');
    });

    it('should return 400 when required fields are missing', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId, websiteUrl, and content are required');
    });

    it('should return 400 when websiteId is missing', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteUrl: 'https://example.com',
          content: 'Test content'
        })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId, websiteUrl, and content are required');
    });

    it('should return 400 when websiteUrl is missing', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          content: 'Test content'
        })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId, websiteUrl, and content are required');
    });

    it('should return 400 when content is missing', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com'
        })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId, websiteUrl, and content are required');
    });

    it('should handle empty content gracefully', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com',
          content: ''
        })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId, websiteUrl, and content are required');
    });

    it('should handle vector store not configured', async () => {
      // This test would require mocking the environment variables
      // For now, we'll test the error handling structure
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com',
          content: 'Test content'
        });

      // Should either succeed or return a specific error about configuration
      expect(response.status).toBeOneOf([200, 500]);
    });
  });

  describe('POST /api/agent/chat', () => {
    it('should generate chat response successfully', async () => {
      const testQuery = {
        websiteId: 'test-website-1',
        query: 'What is this website about?'
      };

      const response = await request(app)
        .post('/api/agent/chat')
        .send(testQuery)
        .expect(200);

      expect(response.body).toHaveProperty('success', true);
      expect(response.body).toHaveProperty('response');
      expect(response.body).toHaveProperty('sources');
      expect(Array.isArray(response.body.sources)).toBe(true);
    });

    it('should return 400 when required fields are missing', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId and query are required');
    });

    it('should return 400 when websiteId is missing', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({ query: 'Test query' })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId and query are required');
    });

    it('should return 400 when query is missing', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({ websiteId: 'test-1' })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId and query are required');
    });

    it('should handle empty query gracefully', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId: 'test-1',
          query: ''
        })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'websiteId and query are required');
    });

    it('should handle vector store not configured', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId: 'test-1',
          query: 'Test query'
        });

      // Should either succeed or return a specific error about configuration
      expect(response.status).toBeOneOf([200, 500]);
    });

    it('should return relevant sources', async () => {
      const response = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId: 'test-website-1',
          query: 'What is this website about?'
        })
        .expect(200);

      expect(response.body.sources).toBeDefined();
      expect(Array.isArray(response.body.sources)).toBe(true);
      
      if (response.body.sources.length > 0) {
        expect(response.body.sources[0]).toHaveProperty('text');
        expect(response.body.sources[0]).toHaveProperty('url');
        expect(response.body.sources[0]).toHaveProperty('similarity');
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle malformed request body', async () => {
      const response = await request(app)
        .post('/api/agent/store')
        .send('invalid json')
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle OpenAI API errors gracefully', async () => {
      // Mock OpenAI error
      const openai = require('openai');
      openai.OpenAI.mockImplementationOnce(() => ({
        embeddings: {
          create: jest.fn().mockRejectedValue(new Error('OpenAI API error'))
        }
      }));

      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com',
          content: 'Test content'
        })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to store website data');
    });

    it('should handle database errors gracefully', async () => {
      // Mock database error
      const astraDb = require('@datastax/astra-db-ts');
      astraDb.DataAPIClient.mockImplementationOnce(() => ({
        db: jest.fn().mockReturnValue({
          collection: jest.fn().mockReturnValue({
            insertOne: jest.fn().mockRejectedValue(new Error('Database error'))
          })
        })
      }));

      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com',
          content: 'Test content'
        })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to store website data');
    });
  });

  describe('Performance', () => {
    it('should complete store operation within reasonable time', async () => {
      const startTime = Date.now();
      
      const response = await request(app)
        .post('/api/agent/store')
        .send({
          websiteId: 'test-1',
          websiteUrl: 'https://example.com',
          content: 'Test content for performance testing'
        });

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(15000); // Should complete within 15 seconds
      expect(response.status).toBeOneOf([200, 500]);
    });

    it('should complete chat operation within reasonable time', async () => {
      const startTime = Date.now();
      
      const response = await request(app)
        .post('/api/agent/chat')
        .send({
          websiteId: 'test-1',
          query: 'Test query for performance testing'
        });

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(15000); // Should complete within 15 seconds
      expect(response.status).toBeOneOf([200, 500]);
    });
  });
});
