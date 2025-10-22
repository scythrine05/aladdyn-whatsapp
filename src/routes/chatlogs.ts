import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger.js';

const router = Router();
const prisma = new PrismaClient();
const logger = createLogger({ service: 'chatlogs' });

/**
 * @swagger
 * /api/chatlogs/conversations:
 *   get:
 *     summary: Get all conversations with pagination and filters
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: query
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [JUNK, PROSPECTS, WARM_LEADS, POTENTIAL_CLIENTS, CONVERTED_CLIENTS]
 *       - in: query
 *         name: hasContact
 *         schema:
 *           type: boolean
 *           description: Filter by email or phone presence
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *           description: Cursor for pagination
 *       - in: query
 *         name: searchText
 *         schema:
 *           type: string
 *           description: Search by name, email, or phone
 *     responses:
 *       200:
 *         description: List of conversations with pagination
 */
router.get('/conversations', async (req: Request, res: Response) => {
  try {
    const {
      geniId,
      status,
      hasContact,
      limit = 20,
      cursor,
      searchText,
    } = req.query;

    if (!geniId || typeof geniId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    const pageSize = Math.min(Number(limit) || 20, 100);

    // Build where clause
    const where: any = {
      geniId,
    };

    if (status && typeof status === 'string') {
      where.overallStatus = status;
    }

    if (hasContact === 'true') {
      where.OR = [
        { email: { not: null } },
        { phoneNumber: { not: null } },
      ];
    }

    if (searchText && typeof searchText === 'string') {
      where.OR = [
        { name: { contains: searchText, mode: 'insensitive' } },
        { email: { contains: searchText, mode: 'insensitive' } },
        { phoneNumber: { contains: searchText, mode: 'insensitive' } },
      ];
    }

    // Query with cursor pagination
    const conversations = await prisma.conversation.findMany({
      where,
      select: {
        id: true,
        title: true,
        name: true,
        email: true,
        phoneNumber: true,
        purpose: true,
        requirement: true,
        overallStatus: true,
        visitorId: true,
        createdAt: true,
        lastMessageAt: true,
        _count: {
          select: { messages: true },
        },
      },
      take: pageSize + 1,
      ...(cursor && typeof cursor === 'string' && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: {
        lastMessageAt: 'desc',
      },
    });

    const hasMore = conversations.length > pageSize;
    const results = hasMore ? conversations.slice(0, -1) : conversations;
    const lastResult = results[results.length - 1];

    return res.json({
      success: true,
      data: results,
      pagination: {
        nextCursor: hasMore && lastResult ? lastResult.id : null,
        hasMore,
        totalInPage: results.length,
      },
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
 * /api/chatlogs/conversation/{conversationId}:
 *   get:
 *     summary: Get single conversation with all messages (recent first)
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 50
 *       - in: query
 *         name: cursor
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Conversation with paginated messages
 */
router.get('/conversation/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { limit = 50, cursor } = req.query;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    const pageSize = Math.min(Number(limit) || 50, 200);

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      select: {
        id: true,
        title: true,
        name: true,
        email: true,
        phoneNumber: true,
        purpose: true,
        requirement: true,
        overallStatus: true,
        visitorId: true,
        sessionId: true,
        geniId: true,
        createdAt: true,
        updatedAt: true,
        lastMessageAt: true,
        meetingDetails: true,
      },
    });

    if (!conversation) {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found',
      });
    }

    // Get messages in descending order (recent first)
    const messages = await prisma.message.findMany({
      where: { conversationId },
      select: {
        id: true,
        role: true,
        content: true,
        metadata: true,
        createdAt: true,
      },
      take: pageSize + 1,
      ...(cursor && typeof cursor === 'string' && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: {
        createdAt: 'desc',
      },
    });

    const hasMore = messages.length > pageSize;
    const results = hasMore ? messages.slice(0, -1) : messages;
    const lastResult = results[results.length - 1];

    // Reverse to show in chronological order in response
    results.reverse();

    return res.json({
      success: true,
      conversation,
      messages: results,
      pagination: {
        nextCursor: hasMore && lastResult ? lastResult.id : null,
        hasMore,
        totalInPage: results.length,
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
 * /api/chatlogs/stats/{geniId}:
 *   get:
 *     summary: Get overall statistics for conversations and messages
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: path
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Overall statistics
 */
router.get('/stats/:geniId', async (req: Request, res: Response) => {
  try {
    const { geniId } = req.params;

    if (!geniId) {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    const [
      totalConversations,
      totalMessages,
      byStatus,
      withContact,
      withName,
      withEmail,
      withPhone,
    ] = await Promise.all([
      // Total conversations
      prisma.conversation.count({
        where: { geniId },
      }),

      // Total messages
      prisma.message.count({
        where: {
          conversation: { geniId },
        },
      }),

      // By status
      prisma.conversation.groupBy({
        by: ['overallStatus'],
        where: { geniId },
        _count: true,
      } as any),

      // With email or phone
      prisma.conversation.count({
        where: {
          geniId,
          OR: [
            { email: { not: null } },
            { phoneNumber: { not: null } },
          ],
        } as any,
      }),

      // With name
      prisma.conversation.count({
        where: {
          geniId,
          name: { not: null },
        } as any,
      }),

      // With email
      prisma.conversation.count({
        where: {
          geniId,
          email: { not: null },
        } as any,
      }),

      // With phone
      prisma.conversation.count({
        where: {
          geniId,
          phoneNumber: { not: null },
        } as any,
      }),
    ]);

    const statusBreakdown = byStatus.reduce((acc: any, item: any) => {
      acc[item.overallStatus] = item._count;
      return acc;
    }, {});

    logger.info('Fetched chat statistics', { geniId });

    return res.json({
      success: true,
      stats: {
        totalConversations,
        totalMessages,
        withContact,
        withName,
        withEmail,
        withPhone,
        byStatus: statusBreakdown,
        averageMessagesPerConversation:
          totalConversations > 0
            ? Math.round((totalMessages / totalConversations) * 100) / 100
            : 0,
      },
    });
  } catch (error) {
    logger.error('Error fetching statistics', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch statistics',
    });
  }
});

/**
 * @swagger
 * /api/chatlogs/conversation/{conversationId}/status:
 *   put:
 *     summary: Update conversation overall status
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - status
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [JUNK, PROSPECTS, WARM_LEADS, POTENTIAL_CLIENTS, CONVERTED_CLIENTS]
 *     responses:
 *       200:
 *         description: Status updated
 */
router.put('/conversation/:conversationId/status', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { status } = req.body;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    const validStatuses = [
      'JUNK',
      'PROSPECTS',
      'WARM_LEADS',
      'POTENTIAL_CLIENTS',
      'CONVERTED_CLIENTS',
    ];

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        error: 'Valid status is required',
      });
    }

    const updated = await prisma.conversation.update({
      where: { id: conversationId },
      data: { overallStatus: status as any },
    });

    logger.info('Conversation status updated', { conversationId, status });

    return res.json({
      success: true,
      message: 'Status updated successfully',
      conversation: updated,
    });
  } catch (error) {
    logger.error('Error updating conversation status', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to update status',
    });
  }
});

/**
 * @swagger
 * /api/chatlogs/conversation/{conversationId}:
 *   delete:
 *     summary: Delete a single conversation and all its messages
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Conversation deleted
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

    const deleted = await prisma.conversation.delete({
      where: { id: conversationId },
    });

    logger.info('Conversation deleted', { conversationId });

    return res.json({
      success: true,
      message: 'Conversation deleted successfully',
      deletedConversationId: deleted.id,
    });
  } catch (error: any) {
    if (error.code === 'P2025') {
      return res.status(404).json({
        success: false,
        error: 'Conversation not found',
      });
    }
    logger.error('Error deleting conversation', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to delete conversation',
    });
  }
});

/**
 * @swagger
 * /api/chatlogs/bulk-delete-junk:
 *   post:
 *     summary: Delete all JUNK conversations for a genie
 *     tags: [Chatlogs]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - geniId
 *             properties:
 *               geniId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Junk conversations deleted
 */
router.post('/bulk-delete-junk', async (req: Request, res: Response) => {
  try {
    const { geniId } = req.body;

    if (!geniId || typeof geniId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    const result = await prisma.conversation.deleteMany({
      where: {
        geniId,
        overallStatus: 'JUNK',
      },
    });

    logger.info('Bulk delete junk conversations', {
      geniId,
      deleted: result.count,
    });

    return res.json({
      success: true,
      message: `${result.count} junk conversations deleted successfully`,
      deletedCount: result.count,
    });
  } catch (error) {
    logger.error('Error bulk deleting junk conversations', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to delete junk conversations',
    });
  }
});

/**
 * @swagger
 * /api/chatlogs/export:
 *   get:
 *     summary: Export conversations data as JSON or CSV
 *     tags: [Chatlogs]
 *     parameters:
 *       - in: query
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *       - in: query
 *         name: format
 *         schema:
 *           type: string
 *           enum: [json, csv]
 *           default: json
 *     responses:
 *       200:
 *         description: Exported data
 */
router.get('/export', async (req: Request, res: Response) => {
  try {
    const { geniId, status, format = 'json' } = req.query;

    if (!geniId || typeof geniId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    const where: any = { geniId };
    if (status && typeof status === 'string') {
      where.overallStatus = status;
    }

    const conversations = await prisma.conversation.findMany({
      where,
      include: {
        messages: {
          select: {
            id: true,
            role: true,
            content: true,
            createdAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    if (format === 'csv') {
      const csv = convertToCSV(conversations);
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="chatlogs-${geniId}-${new Date().toISOString()}.csv"`
      );
      return res.send(csv);
    }

    res.setHeader('Content-Type', 'application/json');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="chatlogs-${geniId}-${new Date().toISOString()}.json"`
    );
    return res.json({
      success: true,
      exportedAt: new Date().toISOString(),
      geniId,
      totalConversations: conversations.length,
      data: conversations,
    });
  } catch (error) {
    logger.error('Error exporting chatlogs', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to export chatlogs',
    });
  }
});

/**
 * Helper function to convert conversations to CSV
 */
function convertToCSV(conversations: any[]): string {
  const headers = [
    'Conversation ID',
    'Title',
    'Name',
    'Email',
    'Phone',
    'Purpose',
    'Status',
    'Total Messages',
    'Created Date',
    'Last Message Date',
  ];

  const rows = conversations.map((conv) => [
    conv.id,
    conv.title || '',
    conv.name || '',
    conv.email || '',
    conv.phoneNumber || '',
    conv.purpose || '',
    conv.overallStatus,
    conv.messages.length,
    new Date(conv.createdAt).toISOString(),
    new Date(conv.lastMessageAt).toISOString(),
  ]);

  const csvContent = [
    headers.join(','),
    ...rows.map((row) =>
      row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')
    ),
  ].join('\n');

  return csvContent;
}

export default router;
