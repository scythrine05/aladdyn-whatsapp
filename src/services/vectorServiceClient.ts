/**
 * External Vector Service Client
 * Simple HTTP client for vector database microservice
 */

import axios, { AxiosInstance } from 'axios';
import { createLogger } from '../utils/logger.js';

const logger = createLogger({ service: 'vector-service-client' });

// Configuration
const VECTOR_SERVICE_URL = process.env.VECTOR_SERVICE_URL || 'http://localhost:3000';

export interface StoreDocumentRequest {
  userId: string;
  urls: string[];
}

export interface StoreDocumentResponse {
  success: boolean;
  userId: string;
  documentsStored: number;
  message?: string;
}

export interface SearchRequest {
  userId: string;
  query: string;
  limit: number;
}

export interface SearchResult {
  text: string;
  score: number;
  chunkIndex: number;
  createdAt: string;
}

export interface SearchResponse {
  success: boolean;
  userId: string;
  query: string;
  resultsCount: number;
  results: SearchResult[];
}

export interface DeleteDocumentsResponse {
  success: boolean;
  message: string;
  userId: string;
}

/**
 * Vector Service Client
 * Handles all communication with external vector database service
 */
export class VectorServiceClient {
  private client: AxiosInstance;

  constructor() {
    this.client = axios.create({
      baseURL: VECTOR_SERVICE_URL,
      timeout: 30000, // 30 seconds
      headers: {
        'Content-Type': 'application/json',
      },
    });

    logger.info('Vector service client initialized', { 
      baseURL: VECTOR_SERVICE_URL 
    });
  }

  /**
   * Store documents for a user
   */
  async storeDocuments(userId: string, urls: string[]): Promise<StoreDocumentResponse> {
    try {
      logger.info('Storing documents', { userId, urlCount: urls.length });

      const response = await this.client.post<StoreDocumentResponse>(
        '/api/documents',
        { userId, urls }
      );

      logger.info('Documents stored successfully', { 
        userId, 
        documentsStored: response.data.documentsStored 
      });

      return response.data;
    } catch (error) {
      logger.error('Failed to store documents', { 
        userId, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      throw error;
    }
  }

  /**
   * Search for relevant documents
   */
  async search(userId: string, query: string, limit: number = 3): Promise<SearchResponse> {
    try {
      logger.info('Searching documents', { userId, query, limit });

      const response = await this.client.post<SearchResponse>(
        '/api/search',
        { userId, query, limit }
      );

      logger.info('Search completed', { 
        userId, 
        resultsCount: response.data.resultsCount 
      });

      return response.data;
    } catch (error) {
      logger.error('Search failed', { 
        userId, 
        query, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      throw error;
    }
  }

  /**
   * Delete all documents for a user
   */
  async deleteDocuments(userId: string): Promise<DeleteDocumentsResponse> {
    try {
      logger.info('Deleting documents', { userId });

      const response = await this.client.delete<DeleteDocumentsResponse>(
        `/api/documents/${userId}`
      );

      logger.info('Documents deleted successfully', { userId });

      return response.data;
    } catch (error) {
      logger.error('Failed to delete documents', { 
        userId, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      throw error;
    }
  }

  /**
   * Health check for vector service
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.get('/health');
      return true;
    } catch (error) {
      logger.error('Vector service health check failed', { error });
      return false;
    }
  }
}

// Export singleton instance
export const vectorServiceClient = new VectorServiceClient();
