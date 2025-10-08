import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'prompt-controller' });

export class PromptController {
  /**
   * Get all prompts
   * GET /api/prompts
   */
  public getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const prompts = await prisma.prompt.findMany({
        include: {
          qualities: true,
          genie: {
            select: {
              id: true,
              name: true,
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
        data: prompts
      });
    } catch (error) {
      logger.error('Error getting prompts', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to get prompts'
      });
    }
  };

  /**
   * Create new prompt
   * POST /api/prompts
   */
  public create = async (req: Request, res: Response): Promise<void> => {
    try {
      const { genieId, value, is_template, website_type, qualities } = req.body;

      if (!value) {
        res.status(400).json({
          success: false,
          error: 'value is required'
        });
        return;
      }

      const promptData: any = {
        value,
        is_template: is_template || false,
        website_type: website_type || 'enterprise'
      };

      if (genieId) {
        promptData.genieId = genieId;
      }

      if (qualities) {
        promptData.qualities = {
          create: qualities.map((q: any) => ({
            value: q.value,
            is_template: q.is_template || false
          }))
        };
      }

      const prompt = await prisma.prompt.create({
        data: promptData,
        include: {
          qualities: true
        }
      });

      res.status(201).json({
        success: true,
        data: prompt
      });
    } catch (error) {
      logger.error('Error creating prompt', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to create prompt'
      });
    }
  };

  /**
   * Update existing prompt
   * PUT /api/prompts/:id
   */
  public update = async (req: Request, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const { value, is_template, website_type, qualities } = req.body;

      if (!id) {
        res.status(400).json({
          success: false,
          error: 'Prompt ID is required'
        });
        return;
      }

      const updateData: any = {};
      if (value) updateData.value = value;
      if (is_template !== undefined) updateData.is_template = is_template;
      if (website_type) updateData.website_type = website_type;
      
      if (qualities) {
        updateData.qualities = {
          deleteMany: {},
          create: qualities.map((q: any) => ({
            value: q.value,
            is_template: q.is_template || false
          }))
        };
      }

      const prompt = await prisma.prompt.update({
        where: { id },
        data: updateData,
        include: {
          qualities: true
        }
      });

      res.status(200).json({
        success: true,
        data: prompt
      });
    } catch (error) {
      logger.error('Error updating prompt', { error });
      res.status(500).json({
        success: false,
        error: 'Failed to update prompt'
      });
    }
  };
}