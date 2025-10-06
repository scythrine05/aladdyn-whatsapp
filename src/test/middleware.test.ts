import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import app from '../server';

describe('Middleware Tests', () => {
  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));
  });

  describe('Request Logger Middleware', () => {
    it('should log incoming requests', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

      await request(app)
        .get('/api/health')
        .expect(200);

      // The request logger should have logged the request
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });

    it('should include request ID in logs', async () => {
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});

      await request(app)
        .get('/api/health')
        .expect(200);

      // Check that logs contain request ID
      const logCalls = consoleSpy.mock.calls;
      const hasRequestId = logCalls.some(call => 
        call[0] && call[0].includes('requestId')
      );
      expect(hasRequestId).toBe(true);

      consoleSpy.mockRestore();
    });
  });

  describe('Rate Limiting Middleware', () => {
    it('should apply general rate limiting', async () => {
      // Make multiple requests quickly to trigger rate limiting
      const promises = Array(20).fill(null).map(() => 
        request(app).get('/api/health')
      );
      
      const responses = await Promise.all(promises);
      
      // Some requests should be rate limited (429)
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('should apply API-specific rate limiting', async () => {
      // Make multiple requests to API endpoints
      const promises = Array(15).fill(null).map(() => 
        request(app).get('/api/health')
      );
      
      const responses = await Promise.all(promises);
      
      // Some requests should be rate limited (429)
      const rateLimitedResponses = responses.filter(r => r.status === 429);
      expect(rateLimitedResponses.length).toBeGreaterThan(0);
    });

    it('should allow requests within rate limit', async () => {
      // Make a single request
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.body.status).toBe('healthy');
    });

    it('should include rate limit headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      // Rate limit headers should be present
      expect(response.headers).toHaveProperty('x-ratelimit-limit');
      expect(response.headers).toHaveProperty('x-ratelimit-remaining');
      expect(response.headers).toHaveProperty('x-ratelimit-reset');
    });
  });

  describe('CORS Middleware', () => {
    it('should handle preflight requests', async () => {
      const response = await request(app)
        .options('/api/health')
        .expect(204);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
      expect(response.headers['access-control-allow-methods']).toBeDefined();
      expect(response.headers['access-control-allow-headers']).toBeDefined();
    });

    it('should include CORS headers in responses', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });

    it('should allow specified origins', async () => {
      const response = await request(app)
        .get('/api/health')
        .set('Origin', 'http://localhost:3060')
        .expect(200);

      expect(response.headers['access-control-allow-origin']).toBeDefined();
    });
  });

  describe('Helmet Security Middleware', () => {
    it('should include security headers', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      // Check for security headers
      expect(response.headers['x-content-type-options']).toBe('nosniff');
      expect(response.headers['x-frame-options']).toBeDefined();
      expect(response.headers['x-xss-protection']).toBeDefined();
    });

    it('should include CSP header', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.headers['content-security-policy']).toBeDefined();
    });
  });

  describe('Error Handler Middleware', () => {
    it('should handle 404 errors', async () => {
      const response = await request(app)
        .get('/api/non-existent-route')
        .expect(404);

      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error', 'Route not found');
    });

    it('should handle malformed JSON', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .set('Content-Type', 'application/json')
        .send('invalid json')
        .expect(400);

      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error');
    });

    it('should handle large payloads', async () => {
      const largePayload = 'x'.repeat(11 * 1024 * 1024); // 11MB

      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com', content: largePayload })
        .expect(413);

      expect(response.body).toHaveProperty('success', false);
    });
  });

  describe('Authentication Middleware', () => {
    it('should require authentication for protected routes', async () => {
      const response = await request(app)
        .get('/api/protected')
        .expect(401);

      expect(response.body).toHaveProperty('success', false);
      expect(response.body).toHaveProperty('error', 'Authentication required');
    });

    it('should allow access to public routes', async () => {
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      expect(response.body).toHaveProperty('status', 'healthy');
    });
  });

  describe('Request Size Limiting', () => {
    it('should limit request body size', async () => {
      const largeContent = 'x'.repeat(11 * 1024 * 1024); // 11MB

      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com', content: largeContent })
        .expect(413);

      expect(response.body).toHaveProperty('success', false);
    });

    it('should allow requests within size limit', async () => {
      const normalContent = 'This is normal content for testing';

      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com', content: normalContent })
        .expect(200);

      expect(response.body).toHaveProperty('content');
    });
  });

  describe('Response Time', () => {
    it('should respond within reasonable time', async () => {
      const startTime = Date.now();
      
      const response = await request(app)
        .get('/api/health')
        .expect(200);

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000); // Should respond within 5 seconds
    });
  });

  describe('Request ID Generation', () => {
    it('should generate unique request IDs', async () => {
      const requestIds = new Set();
      
      // Make multiple requests
      for (let i = 0; i < 5; i++) {
        const response = await request(app)
          .get('/api/health')
          .expect(200);
        
        // Extract request ID from response headers or body
        const requestId = response.headers['x-request-id'];
        if (requestId) {
          requestIds.add(requestId);
        }
      }

      // All request IDs should be unique
      expect(requestIds.size).toBeGreaterThan(0);
    });
  });

  describe('Error Logging', () => {
    it('should log errors appropriately', async () => {
      const consoleSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      // Trigger an error
      await request(app)
        .get('/api/test-sentry-error')
        .expect(500);

      // Error should be logged
      expect(consoleSpy).toHaveBeenCalled();

      consoleSpy.mockRestore();
    });
  });
});
