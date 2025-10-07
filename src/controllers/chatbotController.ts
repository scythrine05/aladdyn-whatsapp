import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';
import { getClientInfo } from '../lib/ip';
import {
  generateVisitorId,
  generateSessionId,
} from '../utils/visitor';
import { getCustomization } from '../services/chatbotCustomizationService';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'chatbot-init-controller' });

/**
 * Initialize chatbot - Check visitor and return customization + conversation history
 * POST /api/chatbot/init
 */
export const initializeChatbot = async (req: Request, res: Response): Promise<void> => {
  try {
    const { userId, geniId, screen, language } = req.body;

    if (!geniId) {
      res.status(400).json({
        success: false,
        error: 'userId and geniId are required',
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
      screen,
      language: language || req.get('accept-language'),
    });

    const websiteId = process.env.WEBSITE_ID || 'default';
    const sessionId = generateSessionId(websiteId, visitorId);

    logger.info('Chatbot initialization', {
      userId,
      geniId,
      visitorId,
      sessionId,
    });

    // Get chatbot customization settings
    const customization = await getCustomization(geniId);

    // Check if visitor has existing conversations
    const existingConversations = await prisma.conversation.findMany({
      where: {
        userId,
        visitorId,
        geniId,
      },
      orderBy: {
        lastMessageAt: 'desc',
      },
      take: 10, // Last 10 conversations
      include: {
        messages: {
          orderBy: {
            createdAt: 'asc',
          },
          take: 20, // Last 20 messages per conversation (10 exchanges)
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            messages: true,
          },
        },
      },
    });

    const isNewVisitor = existingConversations.length === 0;

    // Format response
    const response: any = {
      success: true,
      visitor: {
        visitorId,
        sessionId,
        isNew: isNewVisitor,
      },
      customization: {
        // Header
        headerBg: customization.headerBg,
        headerText: customization.headerText,
        botName: customization.botName,
        botStatus: customization.botStatus,

        // Message bubbles
        botBubbleBg: customization.botBubbleBg,
        botBubbleText: customization.botBubbleText,
        userBubbleBg: customization.userBubbleBg,
        userBubbleText: customization.userBubbleText,

        // Background
        bgFrom: customization.bgFrom,
        bgTo: customization.bgTo,

        // Typography
        fontSize: customization.fontSize,
        fontFamily: customization.fontFamily,

        // Avatars
        botAvatar: customization.botAvatar,
        userAvatar: customization.userAvatar,

        // Input
        inputBg: customization.inputBg,
        inputBorder: customization.inputBorder,
        inputText: customization.inputText,
        inputPlaceholder: customization.inputPlaceholder,

        // Button
        buttonBg: customization.buttonBg,
        buttonText: customization.buttonText,
        buttonShadow: customization.buttonShadow,
        buttonHover: customization.buttonHover,

        // Border and shadows
        borderRadius: customization.borderRadius,
        shadow: customization.shadow,
      },
    };

    if (isNewVisitor) {
      // New visitor - send welcome message
      response.welcomeMessage = customization.welcomeMessage;
      response.conversations = [];
    } else {
      // Returning visitor - send conversation history
      response.conversations = existingConversations.map((conv) => ({
        id: conv.id,
        title: conv.title,
        messageCount: conv._count.messages,
        lastMessageAt: conv.lastMessageAt,
        createdAt: conv.createdAt,
        messages: conv.messages,
      }));
    }

    res.status(200).json(response);

    logger.info('Chatbot initialized', {
      userId,
      geniId,
      visitorId,
      isNewVisitor,
      conversationCount: existingConversations.length,
    });
  } catch (error) {
    logger.error('Error initializing chatbot', { error });

    res.status(500).json({
      success: false,
      error: 'Failed to initialize chatbot',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Update chatbot customization
 * PUT /api/chatbot/customization/:geniId
 */
export const updateCustomization = async (req: Request, res: Response): Promise<void> => {
  try {
    const { geniId } = req.params;
    const customizationData = req.body;

    if (!geniId) {
      res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
      return;
    }

    const { updateCustomization: updateCustomizationService } = await import(
      '../services/chatbotCustomizationService'
    );

    const updated = await updateCustomizationService(geniId, customizationData);

    res.status(200).json({
      success: true,
      customization: updated,
    });

    logger.info('Customization updated', { geniId });
  } catch (error) {
    logger.error('Error updating customization', { error });

    res.status(500).json({
      success: false,
      error: 'Failed to update customization',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * Get chatbot customization
 * GET /api/chatbot/customization/:geniId
 */
export const getCustomizationSettings = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { geniId } = req.params;

    if (!geniId) {
      res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
      return;
    }

    const customization = await getCustomization(geniId);

    res.status(200).json({
      success: true,
      customization,
    });
  } catch (error) {
    logger.error('Error getting customization', { error });

    res.status(500).json({
      success: false,
      error: 'Failed to get customization',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
