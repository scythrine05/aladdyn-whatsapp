/**
 * Simple Agent Controller
 * Proxy for external vector database service with authentication & rate limiting
 */

import { Request, Response } from 'express';
import OpenAI from 'openai';
import { PrismaClient } from '@prisma/client';
import crypto from 'crypto';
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

// Initialize Prisma for database operations
const prisma = new PrismaClient();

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
   * Chat with AI using RAG with visitor tracking, authentication, and rate limiting
   * POST /api/agent/chat
   */
  public chat = async (req: Request, res: Response): Promise<void> => {
    try {
      const { geniId, query, limit = 3, conversationId, id: providedUserId } = req.body;

      // Validate required fields
      if (!geniId || !query) {
        res.status(400).json({
          success: false,
          error: 'geniId and query are required',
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
      const userId = providedUserId ? providedUserId : generateVisitId(sessionId);

      logger.info('Chat request initiated', { 
        userId,
        geniId,
        visitorId,
        sessionId,
        query,
        limit,
        conversationId,
      });

      // ============================================
      // Step 1: Fetch Genie Details with User Info
      // ============================================
      let genieDetails = null;
      let userDetails = null;
      let isAuthenticated = false;
      let messageCount = 0;

      try {
        genieDetails = await prisma.genie.findUnique({
          where: { id: geniId },
        });

        if (!genieDetails) {
          logger.warn('Genie not found', { geniId });
          res.status(404).json({
            success: false,
            error: 'Genie not found',
          });
          return;
        }

        // Fetch user details separately if userId exists
        if (genieDetails.userId) {
          userDetails = await prisma.user.findUnique({
            where: { id: genieDetails.userId },
            select: {
              id: true,
              email: true,
              name: true,
              isAuthenticated: true,
            },
          });

          // Consider user authenticated if email is verified
          isAuthenticated = userDetails?.isAuthenticated || false;
        }

        logger.info('Genie details retrieved', {
          geniId,
          userId: genieDetails.userId,
          isAuthenticated,
        });
      } catch (genieError) {
        logger.error('Error fetching genie details', { geniId, error: genieError });
        res.status(500).json({
          success: false,
          error: 'Failed to fetch genie details',
        });
        return;
      }

      // ============================================
      // Step 2: Authentication & Rate Limiting Check
      // ============================================
      if (!isAuthenticated) {
        // Check message count for unauthenticated users
        try {
          messageCount = await prisma.message.count({
            where: {
              conversation: {
                geniId: geniId,
              },
            },
          });

          logger.info('Unauthenticated user message count', {
            geniId,
            messageCount,
          });

          // Limit: Maximum 10 messages for unauthenticated users
          if (messageCount >= 10) {
            logger.warn('Unauthenticated user exceeded message limit', {
              geniId,
              messageCount,
              limit: 10,
            });

            // Send response as SSE stream (same format as chat)
            res.setHeader('Content-Type', 'text/event-stream');
            res.setHeader('Cache-Control', 'no-cache');
            res.setHeader('Connection', 'keep-alive');

            // Send metadata first
            res.write(`data: ${JSON.stringify({ 
              type: 'metadata',
              userId,
              sessionId,
              conversationId: conversationId || null,
              isAuthenticated: false,
              requiresLogin: true,
              sources: [],
              genie: {
                id: genieDetails.id,
                name: genieDetails.name,
                type: genieDetails.type,
                status: genieDetails.status,
              },
              user: null,
            })}\n\n`);

            // Send the login prompt as content
            const loginMessage = '🔐 Please login to continue using this chatbot. You have reached the maximum limit of 10 messages for anonymous users. Sign up now to unlock unlimited conversations!';
            res.write(`data: ${JSON.stringify({ 
              type: 'content',
              content: loginMessage
            })}\n\n`);

            // Send completion signal
            res.write(`data: ${JSON.stringify({ 
              type: 'done',
              isAuthenticated: false,
              messageCountRemaining: 0,
              requiresLogin: true,
            })}\n\n`);
            
            res.end();
            return;
          }
        } catch (countError) {
          logger.error('Error counting messages', { geniId, error: countError });
          // Continue despite error - don't block the user
        }
      }

      // ============================================
      // Step 3: Find or Create Conversation
      // ============================================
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
        }
      }

      // ============================================
      // Step 4: Vector Search & Response Generation
      // ============================================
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
          genie: {
            id: genieDetails.id,
            name: genieDetails.name,
            type: genieDetails.type,
          },
          user: isAuthenticated ? userDetails : null,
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

      // ============================================
      // Step 5: Stream Response with SSE
      // ============================================
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      // Build messages array with conversation history
      const messages: Array<any> = [
        {
          role: 'system',
          content: `You are a helpful AI assistant. Answer the user's query based on the context from the documents.
Use all your capabilities and try to make the user a potential lead. Try to convince the user to share their details.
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

      // Send metadata first (includes genie and user details)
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
        isAuthenticated,
        sources,
        genie: {
          id: genieDetails.id,
          name: genieDetails.name,
          type: genieDetails.type,
          status: genieDetails.status,
        },
        user: isAuthenticated ? {
          id: userDetails?.id,
          email: userDetails?.email,
          name: userDetails?.name,
        } : null,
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

      // Send completion signal with authentication status
      res.write(`data: ${JSON.stringify({ 
        type: 'done',
        isAuthenticated,
        messageCountRemaining: !isAuthenticated ? Math.max(0, 10 - messageCount - 1) : null,
      })}\n\n`);
      res.end();

      logger.info('Chat response completed', { 
        userId,
        geniId,
        visitorId,
        isAuthenticated,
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
          isAuthenticated,
          genieType: genieDetails.type,
        },
        conversationId: activeConversationId,
        leadData: parsedLead,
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

  /**
   * Mail endpoint: non-streaming mail reply via Genie
   * POST /api/agent/mail
   */
  public mail = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { from, to, thread_id, subject, body, genieId } = req.body;

      if (!from || !to || !subject || !body || !genieId) {
        return res.status(400).json({ success: false, error: 'from, to, subject, body and genieId are required' });
      }

      // Find genie by provided genieId
      const genie = await prisma.genie.findUnique({
        where: { id: genieId },
      });

      if (!genie) {
        return res.status(404).json({ success: false, error: 'Genie not found' });
      }

      // Find or create mail conversation by thread_id
      let mailConv = null as any;
      if (thread_id) {
        mailConv = await prisma.mailConversation.findUnique({ where: { threadId: thread_id } });
      }

      const threadId = thread_id || crypto.randomUUID();

      if (!mailConv) {
        mailConv = await prisma.mailConversation.create({
          data: {
            threadId,
            genieId: genie.id,
            fromAddr: from,
            toAddr: to,
            subject,
            snippet: String(body).slice(0, 512),
          },
        });
      }

      // Save incoming mail message
      await prisma.mailMessage.create({
        data: {
          mailConversationId: mailConv.id,
          role: 'from',
          subject,
          content: body,
        },
      });

      // Fetch previous mail messages (last 10) as context
      const previous = await prisma.mailMessage.findMany({
        where: { mailConversationId: mailConv.id },
        orderBy: { createdAt: 'asc' },
        take: 50,
      });

      // Build messages for the model: instruct to reply JSON {subject, body}
      const sysPrompt = `You are a professional email assistant writing a reply to an incoming customer email. Produce a JSON object ONLY (no extra text) with keys \"subject\" and \"body\". The subject should be concise. The body should be professional, avoid spammy promotional language, and use plain text suitable for email clients (no HTML). Keep it helpful and not overly promotional so it doesn't trigger spam filters.`;

      const historyMessages = previous.map(m => ({
        role: m.role === 'from' ? 'user' : 'assistant',
        content: `${m.subject ? `${m.subject}\n\n` : ''}${m.content}`,
      }));

      const userPrompt = `Reply to this new message:\nSubject: ${subject}\nBody: ${body}\n\nUse the conversation history for context. Output ONLY a JSON object: {\"subject\": string, \"body\": string }`;

      const modelMessages = [
        { role: 'system', content: sysPrompt },
        ...historyMessages,
        { role: 'user', content: userPrompt },
      ];

      // Call OpenAI for a single non-streaming response
            const completion = await openai.chat.completions.create({
              model: 'gpt-4o-mini',
              messages: modelMessages as any,
              temperature: 0.6,
              max_tokens: 800,
              stream: false,
            });

      const replyText =
        completion?.choices?.[0]?.message?.content ||
        (typeof completion === 'string' ? completion : '');

      // Parse JSON reply
      let parsed = null as any;
      try {
        parsed = JSON.parse(replyText.trim());
      } catch (e) {
        // Fallback: create a safe reply
        parsed = {
          subject: `Re: ${subject}`,
          body:
            `Hi,\n\nThank you for reaching out. ${String(body).slice(0, 200)}\n\nPlease let us know any further details and we will get back to you shortly.\n\nBest regards,`,
        };
      }

      const replySubject = parsed.subject || `Re: ${subject}`;
      const replyBody = parsed.body || '';

      // Save reply message
      await prisma.mailMessage.create({
        data: {
          mailConversationId: mailConv.id,
          role: 'to',
          subject: replySubject,
          content: replyBody,
        },
      });

      // Update conversation snippet/subject
      await prisma.mailConversation.update({
        where: { id: mailConv.id },
        data: {
          subject: replySubject,
          snippet: replyBody.slice(0, 512),
          updatedAt: new Date(),
        },
      });

      // Return JSON response (reply should go to original sender)
      return res.status(200).json({
        to: from,
        thread_id: mailConv.threadId,
        subject: replySubject,
        body: replyBody,
      });
    } catch (error) {
      logger.error('Error processing mail', { error });
      return res.status(500).json({ success: false, error: 'Failed to process mail' });
    }
  };

  /**
   * Get mail conversations by genieId
   * GET /api/agent/mail/genie/:genieId
   */
  public getMailConversationsByGenie = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { genieId } = req.params;
      const { page = 1, limit = 20 } = req.query;

      if (!genieId) {
        return res.status(400).json({ success: false, error: 'genieId is required' });
      }

      const pageNum = Number(page);
      const limitNum = Number(limit);
      const skip = (pageNum - 1) * limitNum;

      const [conversations, total] = await Promise.all([
        prisma.mailConversation.findMany({
          where: { genieId },
          include: {
            messages: {
              orderBy: { createdAt: 'desc' },
              take: 1, // Include only the last message
            },
          },
          orderBy: { updatedAt: 'desc' },
          skip,
          take: limitNum,
        }),
        prisma.mailConversation.count({ where: { genieId } }),
      ]);

      return res.status(200).json({
        success: true,
        data: conversations.map(conv => ({
          id: conv.id,
          threadId: conv.threadId,
          genieId: conv.genieId,
          fromAddr: conv.fromAddr,
          toAddr: conv.toAddr,
          subject: conv.subject,
          snippet: conv.snippet,
          lastMessage: conv.messages[0] || null,
          createdAt: conv.createdAt,
          updatedAt: conv.updatedAt,
        })),
        pagination: {
          page: pageNum,
          limit: limitNum,
          total,
          totalPages: Math.ceil(total / limitNum),
        },
      });
    } catch (error) {
      logger.error('Error fetching mail conversations', { error });
      return res.status(500).json({ success: false, error: 'Failed to fetch mail conversations' });
    }
  };

  /**
   * Get mail conversation details with all messages
   * GET /api/agent/mail/conversation/:threadId
   */
  public getMailConversation = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { threadId } = req.params;

      if (!threadId) {
        return res.status(400).json({ success: false, error: 'threadId is required' });
      }

      const conversation = await prisma.mailConversation.findUnique({
        where: { threadId },
        include: {
          messages: {
            orderBy: { createdAt: 'asc' },
          },
          genie: {
            select: {
              id: true,
              name: true,
              websiteId: true,
              websiteUrl: true,
            },
          },
        },
      });

      if (!conversation) {
        return res.status(404).json({ success: false, error: 'Mail conversation not found' });
      }

      return res.status(200).json({
        success: true,
        data: {
          id: conversation.id,
          threadId: conversation.threadId,
          genieId: conversation.genieId,
          fromAddr: conversation.fromAddr,
          toAddr: conversation.toAddr,
          subject: conversation.subject,
          snippet: conversation.snippet,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
          genie: conversation.genie,
          messages: conversation.messages.map(msg => ({
            id: msg.id,
            role: msg.role,
            subject: msg.subject,
            content: msg.content,
            createdAt: msg.createdAt,
          })),
        },
      });
    } catch (error) {
      logger.error('Error fetching mail conversation', { error });
      return res.status(500).json({ success: false, error: 'Failed to fetch mail conversation' });
    }
  };

  /**
   * Delete mail conversation
   * DELETE /api/agent/mail/conversation/:threadId
   */
  public deleteMailConversation = async (req: Request, res: Response): Promise<Response> => {
    try {
      const { threadId } = req.params;

      if (!threadId) {
        return res.status(400).json({ success: false, error: 'threadId is required' });
      }

      const conversation = await prisma.mailConversation.findUnique({
        where: { threadId },
      });

      if (!conversation) {
        return res.status(404).json({ success: false, error: 'Mail conversation not found' });
      }

      // Delete will cascade to messages automatically due to onDelete: Cascade in schema
      await prisma.mailConversation.delete({
        where: { threadId },
      });

      return res.status(200).json({
        success: true,
        message: 'Mail conversation deleted successfully',
      });
    } catch (error) {
      logger.error('Error deleting mail conversation', { error });
      return res.status(500).json({ success: false, error: 'Failed to delete mail conversation' });
    }
  };
}
