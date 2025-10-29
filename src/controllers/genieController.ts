import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { asyncHandler } from '@/middleware/errorHandler';
import { ApiResponse } from '@/types';

const logger = createLogger({ service: 'genie-controller' });

export class GenieController {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // Get user's projects and genies with collaboration data
  getProjectsAndGenies = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    try {
      // Get user's own genies
      const userGenies = await this.prisma.genie.findMany({
        where: { userId },
        select: {
          id: true,
          websiteId: true,
          name: true,
          status: true,
          websiteUrl: true,
          stage: true,
          type: true,
          website_type: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      // Get genies where user is a collaborator
      const collaborationGenies = await this.prisma.genieCollaboration.findMany({
        where: { 
          userId,
          role: { not: 'owner' } // Don't include owner role as it's handled above
        },
        include: {
          genie: {
            select: {
              id: true,
              websiteId: true,
              name: true,
              status: true,
              websiteUrl: true,
              stage: true,
              type: true,
              website_type: true,
              createdAt: true,
              user: {
                select: {
                  name: true,
                  email: true,
                }
              }
            }
          },
          user: {
            select: {
              name: true,
              email: true,
            }
          }
        },
        orderBy: { createdAt: 'desc' },
      });

      // Structure the data - group all genies by owner
      const allGenies = [
        ...userGenies.map((genie: any) => ({
          ...genie,
          owner: { name: req.user?.name || 'Your', email: req.user?.email || '' },
          role: 'owner'
        })),
        ...collaborationGenies.map((collab: any) => ({
          ...collab.genie,
          owner: collab.genie.user,
          role: collab.role
        }))
      ];

      // Group all genies by owner
      const projectsByOwner = this.groupAllGeniesByOwner(allGenies);
      
      // Find user's own project
      const userProject = projectsByOwner.find(p => p.owner.email === req.user?.email);
      const otherProjects = projectsByOwner.filter(p => p.owner.email !== req.user?.email);

      const structuredData = {
        userGenies: userProject ? userProject.genies : [],
        otherGenies: otherProjects.flatMap(project => project.genies),
      };

      const response: ApiResponse = {
        success: true,
        data: structuredData,
        message: 'Projects and genies retrieved successfully'
      };

      res.json(response);
    } catch (error) {
      logger.error('Error fetching projects and genies', { error, userId });
      res.status(500).json({ success: false, error: 'Failed to fetch projects and genies' });
    }
  });

  // Get user's own genies only
  getUserGenies = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    try {
      const genies = await this.prisma.genie.findMany({
        where: { userId },
        select: {
          id: true,
          name: true,
          status: true,
          websiteUrl: true,
          stage: true,
          type: true,
          website_type: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      const response: ApiResponse = {
        success: true,
        data: genies,
        message: 'User genies retrieved successfully'
      };

      res.json(response);
    } catch (error) {
      logger.error('Error fetching user genies', { error, userId });
      res.status(500).json({ success: false, error: 'Failed to fetch user genies' });
    }
  });

  // Helper method to get appropriate icon for genie
  private getGenieIcon(type: string, websiteType: string): string {
    if (websiteType === 'E-commerce') {
      return '🛒';
    }
    
    switch (type) {
      case 'onboarding':
        return '🚀';
      case 'normal':
        return '🤖';
      default:
        return '🤖';
    }
  }

  // Helper method to group all genies by owner
  private groupAllGeniesByOwner(allGenies: any[]): any[] {
    const grouped = allGenies.reduce((acc, genie) => {
      const ownerName = genie.owner?.name;
      const ownerEmail = genie.owner?.email;
      
      // Skip if no owner
      if (!ownerName || !ownerEmail) {
        return acc;
      }
      
      // Create a project key based on owner
      const projectKey = `project-${ownerEmail}`;
      
      if (!acc[projectKey]) {
        acc[projectKey] = {
          id: projectKey,
          name: `${ownerName}'s Project`,
          status: 'active',
          icon: ownerEmail === 'n@n.com' ? '🏠' : '👥',
          genies: [],
          owner: {
            name: ownerName,
            email: ownerEmail,
          }
        };
      }
      
      acc[projectKey].genies.push({
        id: genie.id,
        websiteId: genie.websiteId,
        name: genie.name || 'Unnamed Genie',
        status: genie.status === 'active' ? 'active' : 
               genie.status === 'processing' ? 'training' : 'inactive',
        icon: this.getGenieIcon(genie.type, genie.website_type),
        websiteUrl: genie.websiteUrl,
        stage: genie.stage,
        type: genie.type,
        website_type: genie.website_type,
        role: genie.role,
      });
      
      return acc;
    }, {});

    return Object.values(grouped);
  }

  // Get genie details by ID
  getGenieDetails = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { genieId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!genieId) {
      res.status(400).json({ success: false, error: 'Genie ID is required' });
      return;
    }

    try {
      // Find the genie - either owned by user or collaborated
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: genieId,
          OR: [
            { userId }, // User owns the genie
            { 
              collaborations: {
                some: { userId } // User is a collaborator
              }
            }
          ]
        },
        select: {
          id: true,
          websiteId: true,
          name: true,
          status: true,
          websiteUrl: true,
          stage: true,
          type: true,
          website_type: true,
          createdAt: true,
          userId: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true,
            }
          },
          collaborations: {
            where: { userId },
            select: {
              role: true,
            }
          }
        },
      });

      if (!genie) {
        res.status(404).json({ 
          success: false, 
          error: 'Genie not found or you do not have access' 
        });
        return;
      }

      // Determine user's role
      const isOwner = genie.userId === userId;
      const role = isOwner ? 'owner' : (genie.collaborations[0]?.role || 'viewer');

      const response: ApiResponse = {
        success: true,
        data: {
          id: genie.id,
          websiteId: genie.websiteId,
          name: genie.name || 'Unnamed Genie',
          status: genie.status === 'active' ? 'active' : 
                 genie.status === 'processing' ? 'training' : 'inactive',
          icon: this.getGenieIcon(genie.type, genie.website_type),
          websiteUrl: genie.websiteUrl,
          stage: genie.stage,
          type: genie.type,
          website_type: genie.website_type,
          role: role,
          owner: genie.user,
          createdAt: genie.createdAt,
        }
      };

      logger.info(`Genie details retrieved for ${genieId} by user ${userId}`);
      res.json(response);
    } catch (error) {
      logger.error('Failed to get genie details:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to retrieve genie details' 
      });
    }
  });

  // Get genie's current prompt
  getGeniePrompt = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { genieId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!genieId) {
      res.status(400).json({ success: false, error: 'Genie ID is required' });
      return;
    }

    try {
      // Find the genie - either owned by user or collaborated
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: genieId,
          OR: [
            { userId },
            { 
              collaborations: {
                some: { userId }
              }
            }
          ]
        },
        include: {
          prompt: {
            include: {
              qualities: true,
            },
          }
        },
      });

      if (!genie) {
        res.status(404).json({ 
          success: false, 
          error: 'Genie not found or you do not have access' 
        });
        return;
      }

      const currentPrompt = genie.prompt;

      if (!currentPrompt) {
        res.json({ 
          success: true, 
          data: null 
        });
        return;
      }

      const response: ApiResponse = {
        success: true,
        data: {
          promptId: currentPrompt.id,
          value: currentPrompt.value,
          tag: (currentPrompt as any).tag || 'Custom',
          isCustom: !currentPrompt.is_template,
          qualities: currentPrompt.qualities.map((q: any) => q.value),
        }
      };

      logger.info(`Genie prompt retrieved for ${genieId}`);
      res.json(response);
    } catch (error) {
      logger.error('Failed to get genie prompt:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to retrieve genie prompt' 
      });
    }
  });

  // Get genie's current styling
  getGenieStyling = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { genieId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!genieId) {
      res.status(400).json({ success: false, error: 'Genie ID is required' });
      return;
    }

    try {
      // Find the genie - either owned by user or collaborated
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: genieId,
          OR: [
            { userId },
            { 
              collaborations: {
                some: { userId }
              }
            }
          ]
        },
      });

      if (!genie) {
        res.status(404).json({ 
          success: false, 
          error: 'Genie not found or you do not have access' 
        });
        return;
      }

      // Get styling from ChatbotCustomization table via Genie relation
      const genieWithCustomization = await this.prisma.genie.findUnique({
        where: { id: genieId },
        include: { customization: true },
      });

      const customization = genieWithCustomization?.customization;

      let stylingData: any = null;

      if (customization) {
        // Convert ChatbotCustomization fields to styles format
        stylingData = {
          id: customization.id,
          styles: {
            headerBg: customization.headerBg,
            headerText: customization.headerText,
            botName: customization.botName,
            botStatus: customization.botStatus,
            botBubbleBg: customization.botBubbleBg,
            botBubbleText: customization.botBubbleText,
            userBubbleBg: customization.userBubbleBg,
            userBubbleText: customization.userBubbleText,
            bgFrom: customization.bgFrom,
            bgTo: customization.bgTo,
            fontSize: customization.fontSize,
            fontFamily: customization.fontFamily,
            botAvatar: customization.botAvatar,
            userAvatar: customization.userAvatar,
            inputBg: customization.inputBg,
            inputBorder: customization.inputBorder,
            inputText: customization.inputText,
            inputPlaceholder: customization.inputPlaceholder,
            buttonBg: customization.buttonBg,
            buttonText: customization.buttonText,
            buttonShadow: customization.buttonShadow,
            buttonHover: customization.buttonHover,
            borderRadius: customization.borderRadius,
            shadow: customization.shadow,
            welcomeMessage: customization.welcomeMessage,
          },
          createdAt: customization.createdAt,
          updatedAt: customization.updatedAt,
        };
      }

      const response: ApiResponse = {
        success: true,
        data: stylingData
      };

      logger.info(`Genie styling retrieved for ${genieId}`);
      res.json(response);
    } catch (error) {
      logger.error('Failed to get genie styling:', error);
      res.status(500).json({ 
        success: false, 
        error: 'Failed to retrieve genie styling' 
      });
    }
  });
}
