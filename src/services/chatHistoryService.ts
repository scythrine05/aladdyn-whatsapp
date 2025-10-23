import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'chat-history' });

/**
 * Chat history service with background processing
 * Handles conversation and message storage without blocking the response
 */

interface SaveMessageData {
  userId: string;
  visitorId: string;
  sessionId: string;
  geniId: string;
  userMessage: string;
  assistantMessage: string;
  sources?: any[];
  metadata?: any;
  conversationId?: string;
  leadData?: {
    name?: string;
    email?: string;
    phone?: string;
    phoneNumber?: string;
    requirement?: string;
    purpose?: string;
    company?: string;
    budget?: string;
  } | null;
}

/**
 * Queue for background processing
 * In production, use Redis Queue, Bull, or similar
 */
class BackgroundQueue {
  private queue: Array<() => Promise<void>> = [];
  private processing = false;

  async add(task: () => Promise<void>): Promise<void> {
    this.queue.push(task);
    if (!this.processing) {
      this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    this.processing = true;
    while (this.queue.length > 0) {
      const task = this.queue.shift();
      if (task) {
        try {
          await task();
        } catch (error) {
          logger.error('Background task failed', { error });
        }
      }
    }
    this.processing = false;
  }
}

const backgroundQueue = new BackgroundQueue();

/**
 * Find or create a conversation
 */
export async function findOrCreateConversation(
  userId: string,
  visitorId: string,
  sessionId: string,
  geniId: string,
  firstMessage?: string
): Promise<string> {
  try {

    // Create new conversation
    const title = firstMessage 
      ? firstMessage.substring(0, 100) + (firstMessage.length > 100 ? '...' : '')
      : 'New Conversation';

    const conversation = await prisma.conversation.create({
      data: {
        userId,
        visitorId,
        sessionId,
        geniId,
        title,
      },
    });

    logger.info('New conversation created', { 
      conversationId: conversation.id,
      userId,
      visitorId,
    });

    return conversation.id;
  } catch (error) {
    logger.error('Error creating conversation', { error, userId, visitorId });
    throw error;
  }
}

/**
 * Save messages to database (synchronous)
 */
export async function saveMessages(data: SaveMessageData): Promise<void> {
  try {
    const {
      userId,
      visitorId,
      sessionId,
      geniId,
      userMessage,
      assistantMessage,
      sources,
      metadata,
      conversationId: existingConversationId,
      leadData,
    } = data;

    // Find or create conversation
    const conversationId = existingConversationId || 
      await findOrCreateConversation(userId, visitorId, sessionId, geniId, userMessage);

    // Save both messages in a transaction
    await prisma.$transaction(async (tx: any) => {
      // Save user message
      await tx.message.create({
        data: {
          conversationId,
          role: 'user',
          content: userMessage,
          metadata: {
            timestamp: new Date().toISOString(),
          },
        },
      });

      // Save assistant message
      await tx.message.create({
        data: {
          conversationId,
          role: 'assistant',
          content: assistantMessage,
          sources: sources ? JSON.parse(JSON.stringify(sources)) : null,
          metadata: metadata ? JSON.parse(JSON.stringify(metadata)) : null,
        },
      });

      // Update conversation with lead data if available
      const updateData: any = { 
        lastMessageAt: new Date(),
      };

      if (leadData) {
        // Only update fields that have values
        if (leadData.name) updateData.name = leadData.name;
        if (leadData.email) updateData.email = leadData.email;
        if (leadData.phone || leadData.phoneNumber) {
          updateData.phoneNumber = leadData.phone || leadData.phoneNumber;
        }
        if (leadData.requirement) updateData.requirement = leadData.requirement;
        if (leadData.purpose) updateData.purpose = leadData.purpose;

        // Optionally upgrade status if we have meaningful lead data
        if (leadData.email || leadData.phone || leadData.phoneNumber) {
          updateData.overallStatus = 'PROSPECTS';
        }

        logger.info('Updating conversation with lead data', { 
          conversationId,
          leadFields: Object.keys(leadData),
        });
      }

      await tx.conversation.update({
        where: { id: conversationId },
        data: updateData,
      });
    });

    logger.info('Messages saved', { conversationId, userId, hasLeadData: !!leadData });
  } catch (error) {
    logger.error('Error saving messages', { error });
    throw error;
  }
}

/**
 * Save messages in background (non-blocking)
 */
export function saveMessagesBackground(data: SaveMessageData): void {
  backgroundQueue.add(async () => {
    await saveMessages(data);
  });

  logger.info('Messages queued for background save', { 
    userId: data.userId,
    visitorId: data.visitorId,
  });
}

/**
 * Get conversation history
 */
export async function getConversationHistory(
  conversationId: string,
  limit = 50
): Promise<any[]> {
  try {
    const messages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: {
        id: true,
        role: true,
        content: true,
        sources: true,
        metadata: true,
        createdAt: true,
      },
    });

    return messages;
  } catch (error) {
    logger.error('Error fetching conversation history', { error, conversationId });
    throw error;
  }
}

/**
 * Get user's conversations
 */
export async function getUserConversations(
  userId: string,
  visitorId?: string,
  limit = 20
): Promise<any[]> {
  try {
    const where: any = { userId };
    if (visitorId) {
      where.visitorId = visitorId;
    }

    const conversations = await prisma.conversation.findMany({
      where,
      orderBy: { lastMessageAt: 'desc' },
      take: limit,
      include: {
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          select: {
            content: true,
            role: true,
            createdAt: true,
          },
        },
        _count: {
          select: { messages: true },
        },
      },
    });

    return conversations.map((conv: any) => ({
      id: conv.id,
      title: conv.title,
      lastMessageAt: conv.lastMessageAt,
      messageCount: conv._count.messages,
      lastMessage: conv.messages[0] || null,
    }));
  } catch (error) {
    logger.error('Error fetching user conversations', { error, userId });
    throw error;
  }
}

/**
 * Delete old conversations (cleanup)
 */
export async function deleteOldConversations(daysOld = 90): Promise<number> {
  try {
    const cutoffDate = new Date(Date.now() - daysOld * 24 * 60 * 60 * 1000);

    const result = await prisma.conversation.deleteMany({
      where: {
        lastMessageAt: {
          lt: cutoffDate,
        },
      },
    });

    logger.info('Old conversations deleted', { 
      count: result.count,
      olderThan: `${daysOld} days`,
    });

    return result.count;
  } catch (error) {
    logger.error('Error deleting old conversations', { error });
    throw error;
  }
}

/**
 * Get conversation with full message history
 */
export async function getFullConversation(conversationId: string): Promise<any> {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            role: true,
            content: true,
            sources: true,
            metadata: true,
            createdAt: true,
          },
        },
      },
    });

    return conversation;
  } catch (error) {
    logger.error('Error fetching full conversation', { error, conversationId });
    throw error;
  }
}

export default {
  findOrCreateConversation,
  saveMessages,
  saveMessagesBackground,
  getConversationHistory,
  getUserConversations,
  deleteOldConversations,
  getFullConversation,
};
