import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';
import { stat } from 'fs';

const router = Router();
const prisma = new PrismaClient();
const logger = createLogger({ service: 'leads' });

/**
 * @swagger
 * /api/leads:
 *   get:
 *     summary: Get all leads with filters
 *     tags: [Leads]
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
 *         name: hasEmail
 *         schema:
 *           type: boolean
 *       - in: query
 *         name: hasPhone
 *         schema:
 *           type: boolean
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
 *         description: List of leads
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const { 
      geniId, 
      status, 
      hasEmail, 
      hasPhone, 
      limit = 50, 
      cursor 
    } = req.query;

    if (!geniId || typeof geniId !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    // Build where clause
    const where: any = {
      geniId,
    };

    if (status && status !== 'ONLY_LEADS') {
      where.overallStatus = status;
    } else {
      // Use 'in' operator for multiple values
      where.overallStatus = { 
        in: ['PROSPECTS', 'WARM_LEADS', 'POTENTIAL_CLIENTS', 'CONVERTED_CLIENTS'] 
      };
    }

    if (hasEmail === 'true') {
      where.email = { not: null };
    }

    if (hasPhone === 'true') {
      where.phoneNumber = { not: null };
    }

    // Query with cursor pagination
    const leads = await prisma.conversation.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phoneNumber: true,
        purpose: true,
        requirement: true,
        overallStatus: true,
        visitorId: true,
        createdAt: true,
        lastMessageAt: true,
        source: true,
        _count: {
          select: { messages: true },
        },
      },
      take: Number(limit) + 1,
      ...(cursor && typeof cursor === 'string' && {
        cursor: { id: cursor },
        skip: 1,
      }),
      orderBy: {
        lastMessageAt: 'desc',
      },
    });

    const hasMore = leads.length > Number(limit);
    const results = hasMore ? leads.slice(0, -1) : leads;
    const lastResult = results[results.length - 1];

    return res.json({
      success: true,
      leads: results,
      pagination: {
        nextCursor: hasMore && lastResult ? lastResult.id : null,
        hasMore,
      },
    });
  } catch (error) {
    logger.error('Error fetching leads', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch leads',
    });
  }
});

/**
 * @swagger
 * /api/leads/{conversationId}:
 *   get:
 *     summary: Get single lead details
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: conversationId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Lead details with full conversation
 */
router.get('/:conversationId', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    const lead = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        messages: {
          orderBy: { createdAt: 'asc' },
          take: 50,
        },
      },
    });

    if (!lead) {
      return res.status(404).json({
        success: false,
        error: 'Lead not found',
      });
    }

    return res.json({
      success: true,
      lead,
    });
  } catch (error) {
    logger.error('Error fetching lead', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch lead',
    });
  }
});

/**
 * @swagger
 * /api/leads/{conversationId}/status:
 *   put:
 *     summary: Update lead status
 *     tags: [Leads]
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
 *         description: Status updated successfully
 */
router.put('/:conversationId/status', async (req: Request, res: Response) => {
  try {
    const { conversationId } = req.params;
    const { status } = req.body;

    if (!conversationId) {
      return res.status(400).json({
        success: false,
        error: 'conversationId is required',
      });
    }

    const validStatuses = ['JUNK', 'PROSPECTS', 'WARM_LEADS', 'POTENTIAL_CLIENTS', 'CONVERTED_CLIENTS'];
    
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

    logger.info('Lead status updated', { conversationId, status });

    return res.json({
      success: true,
      lead: updated,
    });
  } catch (error) {
    logger.error('Error updating lead status', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to update lead status',
    });
  }
});

/**
 * @swagger
 * /api/leads/stats/{geniId}:
 *   get:
 *     summary: Get lead statistics
 *     tags: [Leads]
 *     parameters:
 *       - in: path
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Lead statistics
 */
router.get('/stats/:geniId', async (req: Request, res: Response) => {
  try {
    const geniId = req.params.geniId;

    if (!geniId) {
      return res.status(400).json({
        success: false,
        error: 'geniId is required',
      });
    }

    // Simple stats without groupBy for now
    const [total, withEmail, withPhone] = await Promise.all([
      prisma.conversation.count({
        where: { geniId } as any,
      }),
      
      prisma.conversation.count({
        where: { 
          geniId,
          email: { not: null },
        } as any,
      }),
      
      prisma.conversation.count({
        where: { 
          geniId,
          phoneNumber: { not: null },
        } as any,
      }),
    ]);

    return res.json({
      success: true,
      stats: {
        total,
        withEmail,
        withPhone,
      },
    });
  } catch (error) {
    logger.error('Error fetching lead stats', { error });
    return res.status(500).json({
      success: false,
      error: 'Failed to fetch lead stats',
    });
  }
});

export default router;
