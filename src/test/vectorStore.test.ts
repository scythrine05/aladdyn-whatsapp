import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { VectorStore } from '../services/vectorStore';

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
const mockCollection = {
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
};

const mockDb = {
  collection: jest.fn().mockReturnValue(mockCollection)
};

jest.mock('@datastax/astra-db-ts', () => ({
  DataAPIClient: jest.fn().mockImplementation(() => ({
    db: jest.fn().mockReturnValue(mockDb)
  }))
}));

describe('VectorStore Service', () => {
  let vectorStore: VectorStore;

  beforeAll(async () => {
    // Set up test environment variables
    process.env.OPENAI_API_KEY = 'test-openai-key';
    process.env.ASTRA_DB_API_ENDPOINT = 'https://test-astra-db.com';
    process.env.ASTRA_DB_APPLICATION_TOKEN = 'test-token';
    process.env.ASTRA_DB_NAMESPACE = 'test_keyspace';
    process.env.ASTRA_DB_COLLECTION = 'test_collection';

    vectorStore = new VectorStore();
  });

  afterAll(async () => {
    // Clean up
    jest.clearAllMocks();
  });

  describe('Initialization', () => {
    it('should initialize with valid environment variables', async () => {
      const isReady = await vectorStore.isReady();
      expect(isReady).toBe(true);
    });

    it('should handle missing environment variables', async () => {
      const originalEnv = process.env.OPENAI_API_KEY;
      delete process.env.OPENAI_API_KEY;

      const newVectorStore = new VectorStore();
      const isReady = await newVectorStore.isReady();
      expect(isReady).toBe(false);

      // Restore environment
      process.env.OPENAI_API_KEY = originalEnv;
    });
  });

  describe('storeWebsiteData', () => {
    it('should store website data successfully', async () => {
      const testData = {
        websiteId: 'test-website-1',
        websiteUrl: 'https://example.com',
        content: 'This is test content for the vector store. It should be chunked and stored with embeddings.'
      };

      const result = await vectorStore.storeWebsiteData(
        testData.websiteId,
        testData.websiteUrl,
        testData.content
      );

      expect(result).toHaveProperty('websiteId', testData.websiteId);
      expect(result).toHaveProperty('chunksStored');
      expect(result).toHaveProperty('totalChunks');
      expect(result.chunksStored).toBeGreaterThan(0);
      expect(result.totalChunks).toBeGreaterThan(0);
    });

    it('should handle empty content', async () => {
      const result = await vectorStore.storeWebsiteData(
        'test-website-2',
        'https://example.com',
        ''
      );

      expect(result).toHaveProperty('websiteId', 'test-website-2');
      expect(result.chunksStored).toBe(0);
      expect(result.totalChunks).toBe(0);
    });

    it('should handle very short content', async () => {
      const result = await vectorStore.storeWebsiteData(
        'test-website-3',
        'https://example.com',
        'Short'
      );

      expect(result).toHaveProperty('websiteId', 'test-website-3');
      expect(result.chunksStored).toBeGreaterThanOrEqual(0);
    });

    it('should handle long content by chunking', async () => {
      const longContent = 'This is a very long piece of content. '.repeat(1000);
      
      const result = await vectorStore.storeWebsiteData(
        'test-website-4',
        'https://example.com',
        longContent
      );

      expect(result).toHaveProperty('websiteId', 'test-website-4');
      expect(result.chunksStored).toBeGreaterThan(1);
      expect(result.totalChunks).toBeGreaterThan(1);
    });

    it('should handle special characters in content', async () => {
      const specialContent = 'Content with special chars: !@#$%^&*()_+-=[]{}|;:,.<>?';
      
      const result = await vectorStore.storeWebsiteData(
        'test-website-5',
        'https://example.com',
        specialContent
      );

      expect(result).toHaveProperty('websiteId', 'test-website-5');
      expect(result.chunksStored).toBeGreaterThan(0);
    });
  });

  describe('searchSimilarContent', () => {
    it('should search for similar content successfully', async () => {
      const query = 'What is this website about?';
      const websiteId = 'test-website-1';

      const result = await vectorStore.searchSimilarContent(query, websiteId);

      expect(result).toHaveProperty('documents');
      expect(Array.isArray(result.documents)).toBe(true);
      expect(result.documents.length).toBeGreaterThan(0);
      
      if (result.documents.length > 0) {
        expect(result.documents[0]).toHaveProperty('text');
        expect(result.documents[0]).toHaveProperty('website_url');
        expect(result.documents[0]).toHaveProperty('website_id');
        expect(result.documents[0]).toHaveProperty('$similarity');
      }
    });

    it('should search without website filter', async () => {
      const query = 'Test query';

      const result = await vectorStore.searchSimilarContent(query);

      expect(result).toHaveProperty('documents');
      expect(Array.isArray(result.documents)).toBe(true);
    });

    it('should handle empty query', async () => {
      const result = await vectorStore.searchSimilarContent('');

      expect(result).toHaveProperty('documents');
      expect(Array.isArray(result.documents)).toBe(true);
    });

    it('should limit results to specified limit', async () => {
      const query = 'Test query';
      const limit = 5;

      const result = await vectorStore.searchSimilarContent(query, undefined, limit);

      expect(result).toHaveProperty('documents');
      expect(Array.isArray(result.documents)).toBe(true);
      expect(result.documents.length).toBeLessThanOrEqual(limit);
    });
  });

  describe('generateChatResponse', () => {
    it('should generate chat response successfully', async () => {
      const query = 'What is this website about?';
      const websiteId = 'test-website-1';

      const result = await vectorStore.generateChatResponse(query, websiteId);

      expect(result).toHaveProperty('response');
      expect(result).toHaveProperty('sources');
      expect(typeof result.response).toBe('string');
      expect(Array.isArray(result.sources)).toBe(true);
    });

    it('should generate response without website filter', async () => {
      const query = 'Test query';

      const result = await vectorStore.generateChatResponse(query);

      expect(result).toHaveProperty('response');
      expect(result).toHaveProperty('sources');
      expect(typeof result.response).toBe('string');
    });

    it('should handle empty query', async () => {
      const result = await vectorStore.generateChatResponse('');

      expect(result).toHaveProperty('response');
      expect(result).toHaveProperty('sources');
      expect(typeof result.response).toBe('string');
    });

    it('should include relevant sources in response', async () => {
      const query = 'What is this website about?';
      const websiteId = 'test-website-1';

      const result = await vectorStore.generateChatResponse(query, websiteId);

      expect(result.sources).toBeDefined();
      expect(Array.isArray(result.sources)).toBe(true);
      
      if (result.sources.length > 0) {
        expect(result.sources[0]).toHaveProperty('text');
        expect(result.sources[0]).toHaveProperty('url');
        expect(result.sources[0]).toHaveProperty('similarity');
      }
    });
  });

  describe('Error Handling', () => {
    it('should handle OpenAI API errors gracefully', async () => {
      const openai = require('openai');
      openai.OpenAI.mockImplementationOnce(() => ({
        embeddings: {
          create: jest.fn().mockRejectedValue(new Error('OpenAI API error'))
        }
      }));

      await expect(
        vectorStore.storeWebsiteData('test', 'https://example.com', 'content')
      ).rejects.toThrow();
    });

    it('should handle database errors gracefully', async () => {
      mockCollection.insertOne.mockRejectedValueOnce(new Error('Database error'));

      await expect(
        vectorStore.storeWebsiteData('test', 'https://example.com', 'content')
      ).rejects.toThrow();
    });

    it('should handle search errors gracefully', async () => {
      mockCollection.find.mockReturnValueOnce({
        vector: jest.fn().mockReturnValue({
          limit: jest.fn().mockRejectedValue(new Error('Search error'))
        })
      });

      await expect(
        vectorStore.searchSimilarContent('test query')
      ).rejects.toThrow();
    });

    it('should handle chat generation errors gracefully', async () => {
      const openai = require('openai');
      openai.OpenAI.mockImplementationOnce(() => ({
        embeddings: {
          create: jest.fn().mockResolvedValue({
            data: [{ embedding: new Array(1536).fill(0.1) }]
          })
        },
        chat: {
          completions: {
            create: jest.fn().mockRejectedValue(new Error('Chat API error'))
          }
        }
      }));

      await expect(
        vectorStore.generateChatResponse('test query')
      ).rejects.toThrow();
    });
  });

  describe('Performance', () => {
    it('should complete store operation within reasonable time', async () => {
      const startTime = Date.now();
      
      await vectorStore.storeWebsiteData(
        'perf-test',
        'https://example.com',
        'Performance test content'
      );

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds
    });

    it('should complete search operation within reasonable time', async () => {
      const startTime = Date.now();
      
      await vectorStore.searchSimilarContent('performance test query');

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds
    });

    it('should complete chat generation within reasonable time', async () => {
      const startTime = Date.now();
      
      await vectorStore.generateChatResponse('performance test query');

      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(10000); // Should complete within 10 seconds
    });
  });
});
