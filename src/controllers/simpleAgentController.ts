/**
 * Simple Agent Controller
 * Proxy for external vector database service
 */

import { Request, Response } from 'express';
import OpenAI from 'openai';
import { createLogger } from '../utils/logger.js';
import { vectorServiceClient } from '../services/vectorServiceClient.js';

const logger = createLogger({ service: 'simple-agent-controller' });

// Initialize OpenAI for chat streaming
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export class SimpleAgentController {
  /**
   * Store website documents
   * POST /api/agent/store
   */
  public storeWebsiteData = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { userId, urls } = req.body;

      // Validate required fields
      if (!userId || !urls || !Array.isArray(urls)) {
        return res.status(400).json({
          success: false,
          error: 'userId and urls (array) are required',
        });
      }

      logger.info('Storing website data', { userId, urlCount: urls.length });

      // Forward request to vector service
      const result = await vectorServiceClient.storeDocuments(userId, urls);

      return res.status(200).json(result);
    } catch (error) {
      logger.error('Error storing website data', { error });

      return res.status(500).json({
        success: false,
        error: 'Failed to store website data',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * Chat with AI using RAG
   * POST /api/agent/chat
   */
  public chat = async (req: Request, res: Response): Promise<void> => {
    try {
      const { userId, query, limit = 3 } = req.body;

      // Validate required fields
      if (!userId || !query) {
        res.status(400).json({
          success: false,
          error: 'userId and query are required',
        });
        return;
      }

      logger.info('Chat request', { userId, query, limit });

      // Search for relevant documents
      const searchResults = await vectorServiceClient.search(userId, query, limit);

      if (!searchResults.success || searchResults.resultsCount === 0) {
        res.status(200).json({
          success: true,
          response: "I don't have enough information to answer that question based on your documents.",
          sources: [],
        });
        return;
      }

      // Combine all retrieved text chunks for context
      const context = searchResults.results
        .map((result) => result.text)
        .join('\n\n');

      logger.info('Retrieved context', { 
        userId, 
        chunksCount: searchResults.resultsCount 
      });

      // Set headers for streaming
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      // Generate streaming response using OpenAI
      const stream = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: `You are a helpful AI assistant. Answer questions based on the following context from the user's documents. If the answer is not in the context, say so politely.\n\nContext:\n${context}`,
          },
          {
            role: 'user',
            content: query,
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
        stream: true,
      });

      // Send metadata first
      res.write(`data: ${JSON.stringify({ 
        type: 'metadata',
        sources: searchResults.results.map(r => ({
          text: r.text.substring(0, 200) + '...',
          score: r.score,
          chunkIndex: r.chunkIndex,
        }))
      })}\n\n`);

      // Stream the response
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          res.write(`data: ${JSON.stringify({ 
            type: 'content',
            content 
          })}\n\n`);
        }
      }

      // Send completion signal
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();

      logger.info('Chat response completed', { userId });
    } catch (error) {
      logger.error('Error generating chat response', { error });

      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          error: 'Failed to generate response',
          message: error instanceof Error ? error.message : 'Unknown error',
        });
      } else {
        res.write(`data: ${JSON.stringify({ 
          type: 'error',
          error: 'Failed to generate response' 
        })}\n\n`);
        res.end();
      }
    }
  };

  /**
   * Delete user documents
   * DELETE /api/agent/documents/:userId
   */
  public deleteDocuments = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { userId } = req.params;

      if (!userId) {
        return res.status(400).json({
          success: false,
          error: 'userId is required',
        });
      }

      logger.info('Deleting documents', { userId });

      // Forward delete request to vector service
      const result = await vectorServiceClient.deleteDocuments(userId);

      return res.status(200).json(result);
    } catch (error) {
      logger.error('Error deleting documents', { error });

      return res.status(500).json({
        success: false,
        error: 'Failed to delete documents',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };
}
