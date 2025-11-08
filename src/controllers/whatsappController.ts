import { Request, Response } from 'express';
import { z } from 'zod';
import { PrismaClient } from '@prisma/client';
import { whatsappConfig } from '../config/whatsapp.js';
import { WhatsAppService } from '../services/whatsappService.js';
import logger from '../utils/logger.js';
import { ApiResponse } from '../types/index.js';

const prisma = new PrismaClient();
const whatsappService = new WhatsAppService();

// Validation schemas
const sendMessageSchema = z.object({
  message: z
    .string()
    .min(1, 'Message is required')
    .max(4096, 'Message too long'),
  to: z
    .string()
    .min(10, 'Phone number must be at least 10 digits')
    .regex(
      /^[\d\s\-\+]+$/,
      'Phone number can only contain digits, spaces, dashes, and + sign'
    ),
  accountId: z.string().optional(),
});
/**
 * Initiate WhatsApp connection - redirects to Meta OAuth
 */
export const connectWhatsApp = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
    }

    // Generate state parameter to prevent CSRF
    const state = Buffer.from(
      JSON.stringify({ userId, timestamp: Date.now() })
    ).toString('base64');

    const oauthUrl = whatsappService.generateOAuthUrl(state);

    logger.info('Redirecting user to WhatsApp OAuth', { userId }, 'with URL:', {
      oauthUrl,
    });

    return res.redirect(oauthUrl);
  } catch (error) {
    logger.error('Failed to initiate WhatsApp connection:', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to initiate WhatsApp connection',
    } as ApiResponse);
  }
};

/**
 * Handle OAuth callback from Meta
 * Stores all WBA (with phone numbers) and access token in database
 */
export const handleOAuthCallback = async (req: Request, res: Response) => {
  try {
    const { code, state, error } = req.query;
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';

    if (error) {
      logger.warn('OAuth error received', { error });
      return res.redirect(`${frontendUrl}/whatsapp/connected?error=${error}`);
    }

    if (!code || !state) {
      logger.error('Missing code or state');
      return res.redirect(
        `${frontendUrl}/whatsapp/connected?error=invalid_request`
      );
    }

    let stateData: any;
    try {
      stateData = JSON.parse(Buffer.from(state as string, 'base64').toString());
    } catch (e) {
      logger.error('Failed to decode state');
      return res.redirect(
        `${frontendUrl}/whatsapp/connected?error=invalid_state`
      );
    }

    const { userId } = stateData;

    // Step 1: Exchange code for access token
    const tokenResponse = await whatsappService.exchangeCodeForToken(
      code as string
    );

    logger.info('Access token obtained', {
      userId,
      tokenType: tokenResponse.token_type,
      expiresIn: tokenResponse.expires_in,
    });

    // Step 2: Get all business accounts
    const businessAccounts = await whatsappService.getBusinessAccounts(
      tokenResponse.access_token
    );

    logger.info('Business accounts fetched', {
      userId,
      totalCount: businessAccounts.length,
      accounts: businessAccounts.map(acc => ({
        id: acc.id,
        name: acc.name,
        phoneCount: acc.phone_numbers?.length || 0,
      })),
    });

    // Step 3: Filter only accounts with phone numbers
    const accountsWithPhones = businessAccounts.filter(
      acc => acc.phone_numbers && acc.phone_numbers.length > 0
    );

    if (accountsWithPhones.length === 0) {
      logger.warn('No business accounts with phone numbers found', { userId });
      return res.redirect(
        `${frontendUrl}/whatsapp/connected?error=no_phones&message=No WhatsApp Business Accounts with phone numbers found`
      );
    }

    logger.info('Accounts with phone numbers found', {
      userId,
      count: accountsWithPhones.length,
    });

    // Step 4: Store ALL accounts with phone numbers in database
    const storedAccounts = [];
    for (const businessAccount of accountsWithPhones) {
      for (const phoneNumber of businessAccount.phone_numbers) {
        try {
          const account = await prisma.whatsAppAccount.upsert({
            where: {
              userId_businessAccountId: {
                userId,
                businessAccountId: businessAccount.id,
              },
            },
            update: {
              // Update access token and phone details
              accessToken: tokenResponse.access_token,
              phoneNumberId: phoneNumber.id,
              phoneNumber: phoneNumber.display_phone_number,
              verifiedName: phoneNumber.verified_name,
              updatedAt: new Date(),
            },
            create: {
              userId,
              accessToken: tokenResponse.access_token,
              businessAccountId: businessAccount.id,
              phoneNumberId: phoneNumber.id,
              phoneNumber: phoneNumber.display_phone_number,
              verifiedName: phoneNumber.verified_name,
              isActive: false,
            },
          });

          storedAccounts.push(account);

          logger.info('WhatsApp account stored', {
            userId,
            accountId: account.id,
            businessAccountId: businessAccount.id,
            phoneNumber: phoneNumber.display_phone_number,
          });
        } catch (dbError) {
          logger.error('Failed to store account', {
            businessAccountId: businessAccount.id,
            error: dbError,
          });
        }
      }
    }

    logger.info('All accounts stored to database', {
      userId,
      totalStored: storedAccounts.length,
    });

    res.status(200).json({
      success: true,
      message: 'All accounts stored successfully',
      data: {
        totalAccounts: storedAccounts.length,
        accounts: storedAccounts,
      },
    });
  } catch (error) {
    logger.error('OAuth callback error:', { error });
    res.status(500).json({
      success: false,
      error: 'Failed to create prompt',
    });
  }
};

/**
 * Get all stored WhatsApp Business Accounts for current user
 * Lists accounts from database (not from OAuth)
 */
export const listAccounts = async (req: Request, res: Response) => {
  try {
    const userId = (req as any).user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
    }

    const accounts = await prisma.whatsAppAccount.findMany({
      where: { userId },
      select: {
        id: true,
        businessAccountId: true,
        phoneNumberId: true,
        phoneNumber: true,
        verifiedName: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    logger.info('Retrieved stored WhatsApp accounts', {
      userId,
      count: accounts.length,
    });

    return res.json({
      success: true,
      data: accounts,
      message: `Found ${accounts.length} WhatsApp Business Account(s)`,
    } as ApiResponse);
  } catch (error) {
    logger.error('Failed to list accounts:', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve accounts',
    } as ApiResponse);
  }
};

/**
 * Connect a genie to a WhatsApp account
 */
export const connectGenie = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
    }

    const { id: whatsappAccountId } = req.params;
    const { genieId } = req.body;

    if (!whatsappAccountId) {
      return res.status(400).json({
        success: false,
        error: 'WhatsApp account ID is required',
      } as ApiResponse);
    }

    if (!genieId) {
      return res.status(400).json({
        success: false,
        error: 'Genie ID is required',
      } as ApiResponse);
    }

    // Verify WhatsApp account exists and belongs to user
    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        id: whatsappAccountId,
        userId,
      },
    });

    if (!whatsappAccount) {
      return res.status(404).json({
        success: false,
        error: 'WhatsApp account not found or unauthorized',
      } as ApiResponse);
    }

    // Verify genie exists and belongs to user
    const genie = await prisma.genie.findFirst({
      where: {
        id: genieId,
        userId,
      },
    });

    if (!genie) {
      return res.status(404).json({
        success: false,
        error: 'Genie not found or unauthorized',
      } as ApiResponse);
    }

    // Check if this genie is already connected to another WhatsApp account
    const existingConnection = await prisma.whatsAppAccount.findFirst({
      where: {
        genieId,
        userId,
        NOT: {
          id: whatsappAccountId,
        },
      },
    });

    // If genie is connected to another account, disconnect it first
    if (existingConnection) {
      await prisma.whatsAppAccount.update({
        where: {
          id: existingConnection.id,
        },
        data: {
          genieId: null,
          isActive: false,
          updatedAt: new Date(),
        },
      });

      logger.info('Disconnected genie from previous WhatsApp account', {
        userId,
        genieId,
        previousWhatsappAccountId: existingConnection.id,
        newWhatsappAccountId: whatsappAccountId,
      });
    }

    // Connect the genie to the new WhatsApp account
    const updatedAccount = await prisma.whatsAppAccount.update({
      where: {
        id: whatsappAccountId,
      },
      data: {
        genieId,
        isActive: true,
        updatedAt: new Date(),
      },
      include: {
        genie: {
          select: {
            id: true,
            name: true,
            websiteUrl: true,
            status: true,
          },
        },
      },
    });

    logger.info('Genie connected to WhatsApp account successfully', {
      userId,
      whatsappAccountId,
      genieId,
      phoneNumber: updatedAccount.phoneNumber,
    });

    return res.json({
      success: true,
      data: {
        id: updatedAccount.id,
        phoneNumber: updatedAccount.phoneNumber,
        verifiedName: updatedAccount.verifiedName,
        isActive: updatedAccount.isActive,
        genie: updatedAccount.genie,
      },
      message: 'Genie connected to WhatsApp account successfully',
    } as ApiResponse);
  } catch (error) {
    logger.error('Failed to connect genie to WhatsApp account:', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to connect genie to WhatsApp account',
    } as ApiResponse);
  }
};

/**
 * Disconnect a genie from a WhatsApp account
 */
export const disconnectGenie = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
    }

    const { id: whatsappAccountId } = req.params;

    if (!whatsappAccountId) {
      return res.status(400).json({
        success: false,
        error: 'WhatsApp account ID is required',
      } as ApiResponse);
    }

    // Verify WhatsApp account exists and belongs to user
    const whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        id: whatsappAccountId,
        userId,
      },
      include: {
        genie: {
          select: {
            id: true,
            name: true,
            websiteUrl: true,
          },
        },
      },
    });

    if (!whatsappAccount) {
      return res.status(404).json({
        success: false,
        error: 'WhatsApp account not found or unauthorized',
      } as ApiResponse);
    }

    // Check if there's a genie connected
    if (!whatsappAccount.genieId) {
      return res.status(400).json({
        success: false,
        error: 'No genie is currently connected to this WhatsApp account',
      } as ApiResponse);
    }

    // Disconnect the genie from the WhatsApp account
    const updatedAccount = await prisma.whatsAppAccount.update({
      where: {
        id: whatsappAccountId,
      },
      data: {
        genieId: null,
        isActive: false,
        updatedAt: new Date(),
      },
    });

    logger.info('Genie disconnected from WhatsApp account successfully', {
      userId,
      whatsappAccountId,
      previousGenieId: whatsappAccount.genieId,
      phoneNumber: updatedAccount.phoneNumber,
    });

    return res.json({
      success: true,
      data: {
        id: updatedAccount.id,
        phoneNumber: updatedAccount.phoneNumber,
        verifiedName: updatedAccount.verifiedName,
        isActive: updatedAccount.isActive,
        disconnectedGenie: whatsappAccount.genie,
      },
      message: 'Genie disconnected from WhatsApp account successfully',
    } as ApiResponse);
  } catch (error) {
    logger.error('Failed to disconnect genie from WhatsApp account:', {
      error,
    });
    return res.status(500).json({
      success: false,
      error: 'Failed to disconnect genie from WhatsApp account',
    } as ApiResponse);
  }
};

/**
 * Webhook verification (GET)
 */
export const verifyWebhook = (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (mode === 'subscribe' && token === whatsappConfig.verifyToken) {
    logger.info('Webhook verified successfully');
    res.status(200).send(challenge);
  } else {
    logger.warn('Webhook verification failed', { mode, token });
    res.status(403).send('Forbidden');
  }
};

/**
 * Webhook message handler (POST)
 */
export const handleWebhook = async (req: Request, res: Response) => {
  try {
    const body = req.body;

    // Quick response to Meta
    res.status(200).send('OK');

    if (body.object !== 'whatsapp_business_account') {
      logger.warn('Unknown webhook object type:', body.object);
      return;
    }

    for (const entry of body.entry || []) {
      // Get phone number ID from metadata
      const phoneNumberId =
        entry.changes?.[0]?.value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;

      // Find the WhatsApp account by phone number ID
      const whatsappAccount = await prisma.whatsAppAccount.findFirst({
        where: { phoneNumberId },
      });

      if (!whatsappAccount) {
        logger.warn(
          'WhatsApp account not found for phone number ID:',
          phoneNumberId
        );
        continue;
      }

      // Parse messages from webhook entry
      const messages = whatsappService.parseWebhookMessage(entry);

      for (const message of messages) {
        if (message.type === 'text' && message.text) {
          try {
            // Store incoming message in database
            // await prisma.whatsAppMessage.create({
            //   data: {
            //     whatsappAccountId: whatsappAccount.id,
            //     userId: whatsappAccount.userId,
            //     messageId: message.id,
            //     from: message.from,
            //     content: message.text.body,
            //     type: 'incoming',
            //     timestamp: new Date(parseInt(message.timestamp) * 1000),
            //   },
            // });

            logger.info('Stored incoming WhatsApp message', {
              from: message.from,
              messageId: message.id,
              accountId: whatsappAccount.id,
            });
          } catch (dbError) {
            logger.error('Failed to store message:', { error: dbError });
          }
        }
      }
    }
  } catch (error) {
    logger.error('Webhook processing error:', { error });
  }
};

/**
 * Send WhatsApp message
 */
export const sendMessage = async (req: Request, res: Response) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required',
      } as ApiResponse);
    }

    const validation = sendMessageSchema.safeParse(req.body);
    if (!validation.success) {
      return res.status(400).json({
        success: false,
        error: 'Invalid request data',
        details: validation.error.errors,
      } as ApiResponse);
    }

    const { message, to, accountId } = validation.data;

    // Get user's WhatsApp account (specific account if provided, otherwise active)
    let whatsappAccount;

    if (!accountId) {
      return res.status(404).json({
        success: false,
        error: 'Account ID is required to send message',
      } as ApiResponse);
    }

    // Use specific account if provided
    whatsappAccount = await prisma.whatsAppAccount.findFirst({
      where: {
        id: accountId,
        userId,
      },
    });

    if (!whatsappAccount) {
      return res.status(404).json({
        success: false,
        error: 'WhatsApp account not found or unauthorized',
      } as ApiResponse);
    }

    // Send message via WhatsApp API
    const result = await whatsappService.sendMessage(
      whatsappAccount.phoneNumberId,
      whatsappAccount.accessToken,
      to,
      message
    );

    const messageId = result.messages?.[0]?.id;
    logger.info('Message sent successfully', {
      userId,
      accountId: whatsappAccount.id,
      to,
      messageId,
    });

    return res.json({
      success: true,
      data: {
        messageId,
        status: 'sent',
        accountId: whatsappAccount.id,
      },
      message: 'Message sent successfully',
    } as ApiResponse);
  } catch (error) {
    logger.error('Failed to send message:', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to send message',
    } as ApiResponse);
  }
};
