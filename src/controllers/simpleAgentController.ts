/**
 * Simple Agent Controller
 * Proxy for external vector database service
 */

import { Request, Response } from 'express';
import OpenAI from 'openai';
import { createLogger } from '../utils/logger.js';
import { vectorServiceClient } from '../services/vectorServiceClient.js';
import { getClientInfo } from '../lib/ip.js';
import {
  generateVisitorId,
  generateSessionId,
  generateVisitId,
} from '../utils/visitor.js';
import { saveMessagesBackground } from '../services/chatHistoryService.js';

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
   * Chat with AI using RAG with visitor tracking and chat history
   * POST /api/agent/chat
   */
  public chat = async (req: Request, res: Response): Promise<void> => {
    try {
      const { geniId, query, limit = 3, conversationId } = req.body;

      // Validate required fields
      if (!geniId || !query) {
        res.status(400).json({
          success: false,
          error: 'userId, geniId, and query are required',
        });
        return;
      }

      // Get client info for visitor tracking
      const requestLike = {
        headers: {
          get: (name: string) => req.get(name) || null,
        },
      } as any;

      const { ip, userAgent } = await getClientInfo(requestLike, req.body);

      // Generate visitor tracking IDs
      const visitorId = generateVisitorId(ip, userAgent, {
        screen: req.body.screen,
        language: req.body.language || req.get('accept-language'),
      });

      const websiteId = process.env.WEBSITE_ID || 'default';
      const sessionId = generateSessionId(websiteId, visitorId);
      const userId = generateVisitId(sessionId);

      logger.info('Chat request', { 
        userId,
        geniId,
        visitorId,
        sessionId,
        query,
        limit,
        conversationId,
      });

      // Find or create conversation
      let activeConversationId = conversationId;
      let conversationHistory: Array<{ role: string; content: string }> = [];

      if (conversationId) {
        // Retrieve conversation history for context (last 5 messages)
        try {
          const { getConversationHistory } = await import('../services/chatHistoryService');
          const history = await getConversationHistory(conversationId, 5);
          conversationHistory = history.map(msg => ({
            role: msg.role as 'user' | 'assistant',
            content: msg.content,
          }));
          logger.info('Retrieved conversation history', { 
            conversationId,
            messageCount: conversationHistory.length,
          });
        } catch (historyError) {
          logger.warn('Failed to retrieve conversation history', { 
            conversationId,
            error: historyError,
          });
          // Continue without history - don't fail the request
        }
      } else {
        // Create new conversation
        try {
          const { findOrCreateConversation } = await import('../services/chatHistoryService');
          activeConversationId = await findOrCreateConversation(
            userId,
            visitorId,
            sessionId,
            geniId,
            query
          );
          logger.info('Created new conversation', { 
            conversationId: activeConversationId,
          });
        } catch (createError) {
          logger.error('Failed to create conversation', { 
            error: createError,
          });
          // Continue without conversationId - don't fail the request
        }
      }

      // Search for relevant documents
      const searchResults = await vectorServiceClient.search(geniId, query, limit);

      if (!searchResults.success || searchResults.resultsCount === 0) {
        res.status(200).json({
          success: true,
          response: "I don't have enough information to answer that question based on your documents.",
          sources: [],
          visitorId,
          sessionId,
          userId,
          conversationId: activeConversationId,
        });
        return;
      }

      // Combine all retrieved text chunks for context
      const context = searchResults.results
        .map((result) => result.text)
        .join('\n\n');

      logger.info('Retrieved context', { 
        userId,
        geniId,
        chunksCount: searchResults.resultsCount 
      });

      // Set headers for streaming
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      // Build messages array with conversation history
      const messages: Array<any> = [
        {
          role: 'system',
          content: `You are a helpful AI assistant. Answer the user's query based on the context from the documents.
and use all your capabilities and try to make the user as a pontential lead. and try and convience the user to share his/her details.
CRITICAL INSTRUCTION: Extract lead information (name, email, phone, requirement, purpose, company, budget) from the conversation.

After your complete answer to the user, add THREE newlines followed by the marker "###LEAD_DATA###" and then the JSON data.

FORMAT STRICTLY AS:
[Your answer to user]
give in markdown if needed

###LEAD_DATA###{"name":"John","email":"john@example.com","phone":"+91..."}

If no lead info found, use null values.
DO NOT include ###LEAD_DATA### in your visible answer to the user.

Context:\n${context}`,
        },
      ];

      // Add conversation history for context
      if (conversationHistory.length > 0) {
        messages.push(...conversationHistory);
      }

      // Add current user query
      messages.push({
        role: 'user',
        content: query,
      });

      // Generate streaming response using OpenAI
      const stream = await openai.chat.completions.create({
        model: 'gpt-4o-mini',
        messages,
        temperature: 0.7,
        max_tokens: 1000,
        stream: true,
      });

      // Send metadata first
      const sources = searchResults.results.map(r => ({
        text: r.text.substring(0, 200) + '...',
        score: r.score,
        chunkIndex: r.chunkIndex,
      }));

      res.write(`data: ${JSON.stringify({ 
        type: 'metadata',
        userId,
        sessionId,
        conversationId: activeConversationId,
        sources,
      })}\n\n`);

      // Collect the full response for history storage
      let fullResponse = '';
      let leadBuffer = '';
      let captureLeadData = false;
      const LEAD_MARKER = '###LEAD_DATA###';

      // Stream the response
      for await (const chunk of stream) {
        const content = chunk.choices[0]?.delta?.content || '';
        if (content) {
          fullResponse += content;

          // Check if we hit the lead data marker
          if (fullResponse.includes(LEAD_MARKER)) {
            // Split at the marker
            const parts = fullResponse.split(LEAD_MARKER);
            const visibleContent = parts[0] || '';
            const leadContent = parts[1] || '';

            // Stream only the content BEFORE the marker (if not already streamed)
            const alreadyStreamed = visibleContent.length - content.length;
            if (alreadyStreamed < visibleContent.length) {
              const newContent = visibleContent.substring(alreadyStreamed);
              if (newContent.trim()) {
                res.write(`data: ${JSON.stringify({ 
                  type: 'content',
                  content: newContent
                })}\n\n`);
              }
            }

            // Start capturing lead data
            captureLeadData = true;
            leadBuffer = leadContent;
            continue;
          }

          // If we're capturing lead data, add to buffer but don't stream
          if (captureLeadData) {
            leadBuffer += content;
            continue;
          }

          // Normal streaming (before marker)
          res.write(`data: ${JSON.stringify({ 
            type: 'content',
            content 
          })}\n\n`);
        }
      }

      // Parse and send lead data if found
      let parsedLead = null;
      if (leadBuffer.trim()) {
        try {
          // Clean up the lead buffer (remove newlines, spaces)
          const cleanBuffer = leadBuffer.trim().replace(/\n/g, '');
          parsedLead = JSON.parse(cleanBuffer);
          
          // Only send lead event if there's meaningful data (not all nulls)
          const hasData = Object.values(parsedLead).some(value => value !== null && value !== '');
          
          if (hasData) {
            logger.info('Extracted lead data', { 
              conversationId: activeConversationId,
              lead: parsedLead,
            });

            // Send lead info to the client
            res.write(`data: ${JSON.stringify({
              type: 'lead',
              lead: parsedLead,
            })}\n\n`);
          }
        } catch (parseError) {
          logger.warn('Failed to parse lead data', { 
            error: parseError,
            leadBuffer,
          });
        }
      }

      // Clean fullResponse: remove everything after the marker
      if (fullResponse.includes(LEAD_MARKER)) {
        const cleaned = fullResponse.split(LEAD_MARKER)[0];
        fullResponse = cleaned ? cleaned.trim() : fullResponse;
      }

      // Send completion signal
      res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
      res.end();

      logger.info('Chat response completed', { 
        userId,
        geniId,
        visitorId,
      });

      // Save chat history in background (non-blocking)
      saveMessagesBackground({
        userId,
        visitorId,
        sessionId,
        geniId,
        userMessage: query,
        assistantMessage: fullResponse,
        sources: searchResults.results,
        metadata: {
          geniId,
          userId,
          model: 'gpt-4o-mini',
          timestamp: new Date().toISOString(),
          chunksUsed: searchResults.resultsCount,
        },
        conversationId: activeConversationId,
        leadData: parsedLead, // Include extracted lead data
      });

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
