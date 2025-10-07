import { Router, Request, Response } from 'express';
import {
  getUserConversations,
  getFullConversation,
  getConversationHistory,
  deleteOldConversations,
} from '../services/chatHistoryService.js';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger.js';

const router = Router();
const logger = createLogger({ service: 'chat-history-routes' });
const prisma = new PrismaClient();

/**
 * @swagger
 * /api/chat-history/conversations:
 *   get:
 *     summary: Get user's conversations (recent 10 by default)
 *     description: Retrieve conversations for a user with optional visitor ID filter and pagination
 *     tags: [Chat History]
 *     parameters:
 *       - in: query
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *       - in: query
 *         name: visitorId
 *         schema:
 *           type: string
 *         description: Optional visitor ID to filter conversations
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 10
 *         description: Maximum number of conversations to return
 *     responses:
 *       200:
 *         description: List of recent conversations
 *       400:
 *         description: Missing userId
 *       500:
 *         description: Server error
 */
router.get('/conversations', async (req: Request, res: Response) => {
  try {
    const { userId, visitorId, limit } = req.query;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'userId is required',
      });
    }

    const conversations = await getUserConversations(
      userId as string,
      visitorId as string | undefined,
      limit ? parseInt(limit as string) : 10 // Default to 10 recent conversations
    );

    return res.status(200).json({
      success: true,
      userId,
      conversations,
      count: conversations.length,
    });
  } catch (error) {
    logger.error('Error fetching conversations', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch conversations',
    });
  }
});

/**
 * @swagger
 * /api/chat-history/conversation/{conversationId}:
 *   get:
 *     summary: Get conversation messages with pagination
 *     description: Retrieve messages for a conversation with cursor-based pagination
 *     tags: [Chat History]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *         description: Conversation ID
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 50
 *         description: Number of messages per page
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *         description: Cursor for pagination (message ID)
 *       - in: query
 *         name: before
 *         schema:
 *           type: string
 *         description: Get messages before this timestamp (ISO format)
 *     responses:
 *       200:
 *         description: Messages with pagination info
 *       400:
 *         description: Missing conversationId
 *       404:
 *         description: Conversation not found
 *       500:
 *         description: Server error
 */
router.get('/conversation/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { limit, cursor, before } = req.query;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    // Check if conversation exists
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        userId: true,
        visitorId: true,
        sessionId: true,
        title: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
      },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found',
      });
    }

    // Build query with pagination
    const limitNum = limit ? parseInt(limit as string) : 50;
    const whereClause: any = { conversationId };

    // Cursor-based pagination
    if (cursor) {
      whereClause.id = { lt: cursor };
    }

    // Time-based filtering
    if (before) {
      whereClause.createdAt = { lt: new Date(before as string) };
    }

    const messages = await prisma.message.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      take: limitNum + 1, // Fetch one extra to check if there are more
      select: {
        id: true,
        role: true,
        content: true,
        sources: true,
        metadata: true,
        createdAt: true,
      },
    });

    // Check if there are more messages
    const hasMore = messages.length > limitNum;
    const returnMessages = hasMore ? messages.slice(0, limitNum) : messages;

    // Reverse to show oldest first
    returnMessages.reverse();

    // Get next cursor (safe access)
    const nextCursor = hasMore && messages[limitNum] ? messages[limitNum].id : null;

    return res.status(200).json({
      success: true,
      conversation,
      messages: returnMessages,
      pagination: {
        hasMore,
        nextCursor,
        limit: limitNum,
        count: returnMessages.length,
      },
    });
  } catch (error) {
    logger.error('Error fetching conversation', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch conversation',
    });
  }
});

/**
 * @swagger
 * /api/chat-history/conversation:
 *   post:
 *     summary: Create a new conversation
 *     description: Create a new conversation for a user
 *     tags: [Chat History]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - visitorId
 *               - sessionId
 *             properties:
 *               userId:
 *                 type: string
 *               visitorId:
 *                 type: string
 *               sessionId:
 *                 type: string
 *               title:
 *                 type: string
 *     responses:
 *       201:
 *         description: Conversation created
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Server error
 */
router.post('/conversation', async (req: Request, res: Response) => {
  try {
    const { userId, visitorId, sessionId, geniId, title } = req.body;

    if (!userId || !visitorId || !sessionId || !geniId) {
      return res.status(400).json({
        success: false,
        error: 'userId, visitorId, sessionId, and geniId are required',
      });
    }

    const conversation = await prisma.conversation.create({
      data: {
        userId,
        visitorId,
        sessionId,
        geniId,
        title: title || 'New Conversation',
      },
    });

    logger.info('Conversation created', { conversationId: conversation.id, userId });

    return res.status(201).json({
      success: true,
      conversation,
    });
  } catch (error) {
    logger.error('Error creating conversation', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to create conversation',
    });
  }
});

/**
 * @swagger
 * /api/chat-history/conversation/{conversationId}:
 *   delete:
 *     summary: Delete a conversation
 *     description: Delete a conversation and all its messages
 *     tags: [Chat History]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *         description: Conversation ID
 *     responses:
 *       200:
 *         description: Conversation deleted
 *       400:
 *         description: Missing conversationId
 *       404:
 *         description: Conversation not found
 *       500:
 *         description: Server error
 */
router.delete('/conversation/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    // Check if conversation exists
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found',
      });
    }

    // Delete conversation (cascade deletes messages)
    await prisma.conversation.delete({
      where: { id: conversationId },
    });

    logger.info('Conversation deleted', { conversationId });

    return res.status(200).json({
      success: true,
      message: 'Conversation deleted successfully',
      conversationId,
    });
  } catch (error) {
    logger.error('Error deleting conversation', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to delete conversation',
    });
  }
});

/**
 * @swagger
 * /api/chat-history/messages/{conversationId}:
 *   get:
 *     summary: Get conversation messages (simple)
 *     description: Retrieve recent messages for a specific conversation
 *     tags: [Chat History]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *         description: Conversation ID
 *       - in: query
 *         name: limit
 *         schema:
 *           type: number
 *           default: 50
 *         description: Maximum number of messages to return
 *     responses:
 *       200:
 *         description: List of messages
 *       400:
 *         description: Missing conversationId
 *       500:
 *         description: Server error
 */
router.get('/messages/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { limit } = req.query;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    const messages = await getConversationHistory(
      conversationId,
      limit ? parseInt(limit as string) : 50
    );

    return res.status(200).json({
      success: true,
      conversationId,
      messages,
      count: messages.length,
    });
  } catch (error) {
    logger.error('Error fetching messages', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch messages',
    });
  }
});

export default router;
