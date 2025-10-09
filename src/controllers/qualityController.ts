import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'quality-controller' });

export class QualityController {
  /**
   * Get all qualities
   * GET /api/qualities
   */
  public getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const qualities = await prisma.quality.findMany({
        include: {
          prompt: {
            select: {
              id: true,
              value: true,
              website_type: true
            }
          }
        },
        orderBy: {
          createdAt: 'desc'
        }
      });

      res.status(200).json({
        success: true,
        data: qualities
      });
    } catch (error) {
      logger.error('Error getting qualities', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to get qualities'
      });
    }
  };

  /**
   * Create new quality
   * POST /api/qualities
   */
  public create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { promptId, value, is_template } = req.body;

      if (!promptId || !value) {
        res.status(400).json({
          success: false,
          error: 'promptId and value are required'
        });
        return;
      }

      const quality = await prisma.quality.create({
        data: {
          promptId,
          value,
          is_template: is_template || false
        },
        include: {
          prompt: {
            select: {
              id: true,
              value: true
            }
          }
        }
      });

      res.status(201).json({
        success: true,
        data: quality
      });
    } catch (error) {
      logger.error('Error creating quality', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to create quality'
      });
    }
  };

  /**
   * Update existing quality
   * PUT /api/qualities/:id
   */
  public update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { value, is_template } = req.body;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Quality ID is required'
        });
        return;
      }

      const updateData: any = {};
      if (value) updateData.value = value;
      if (is_template !== undefined) updateData.is_template = is_template;

      const quality = await prisma.quality.update({
        where: { id },
        data: updateData,
        include: {
          prompt: {
            select: {
              id: true,
              value: true
            }
          }
        }
      });

      res.status(200).json({
        success: true,
        data: quality
      });
    } catch (error) {
      logger.error('Error updating quality', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to update quality'
      });
    }
  };
}