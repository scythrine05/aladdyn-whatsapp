import request from 'supertest';
import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import app from '../server';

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
            <a href="#anchor">Anchor Link</a>
            <a href="javascript:void(0)">JavaScript Link</a>
            <a href="mailto:test@example.com">Email Link</a>
          </body>
        </html>
      `),
      close: jest.fn(),
    }),
    close: jest.fn(),
  }),
}));

describe('Scrape Routes', () => {
  beforeAll(async () => {
    // Wait for server to be ready
    await new Promise(resolve => setTimeout(resolve, 1000));
  });

  describe('POST /api/scrape', () => {
    it('should scrape a valid URL successfully', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      expect(response.body).toHaveProperty('content');
      expect(response.body).toHaveProperty('internalLinks');
      expect(response.body).toHaveProperty('externalLinks');
      expect(response.body.content).toContain('Test Page');
      expect(response.body.content).toContain('This is test content for scraping');
    });

    it('should return 400 when URL is missing', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({})
        .expect(400);

      expect(response.body).toHaveProperty('error', 'URL is required');
    });

    it('should return 400 when URL is empty', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: '' })
        .expect(400);

      expect(response.body).toHaveProperty('error', 'URL is required');
    });

    it('should filter out invalid links', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      // Should not include anchor, javascript, or mailto links
      expect(response.body.internalLinks).not.toContain('#anchor');
      expect(response.body.internalLinks).not.toContain('javascript:void(0)');
      expect(response.body.internalLinks).not.toContain('mailto:test@example.com');
    });

    it('should separate internal and external links', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      expect(response.body.internalLinks).toContain('/internal-link');
      expect(response.body.externalLinks).toContain('https://external.com');
    });

    it('should handle relative URLs correctly', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      // Internal links should be converted to absolute URLs
      expect(response.body.internalLinks).toContain('https://example.com/internal-link');
    });

    it('should limit content length', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      // Content should be limited to 5000 characters
      expect(response.body.content.length).toBeLessThanOrEqual(5000);
    });

    it('should handle invalid URLs gracefully', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'not-a-valid-url' })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to scrape URL');
    });

    it('should handle network errors gracefully', async () => {
      // Mock network error
      const puppeteer = require('puppeteer');
      puppeteer.launch.mockResolvedValueOnce({
        newPage: jest.fn().mockResolvedValue({
          setUserAgent: jest.fn(),
          setViewport: jest.fn(),
          goto: jest.fn().mockRejectedValue(new Error('Network error')),
          close: jest.fn(),
        }),
        close: jest.fn(),
      });

      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://unreachable.com' })
        .expect(500);

      expect(response.body).toHaveProperty('error', 'Failed to scrape URL');
    });
  });

  describe('Error Handling', () => {
    it('should handle malformed request body', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .send('invalid json')
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });

    it('should handle missing content-type header', async () => {
      const response = await request(app)
        .post('/api/scrape')
        .set('Content-Type', '')
        .send('url=test')
        .expect(400);

      expect(response.body).toHaveProperty('error');
    });
  });

  describe('Performance', () => {
    it('should complete scraping within reasonable time', async () => {
      const startTime = Date.now();
      
      const response = await request(app)
        .post('/api/scrape')
        .send({ url: 'https://example.com' })
        .expect(200);

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds
      expect(response.body).toHaveProperty('content');
    });
  });
});
