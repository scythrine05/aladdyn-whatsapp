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
    console.log('Fetching projects and genies for user:', userId);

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
        ...userGenies.map(genie => ({
          ...genie,
          owner: { name: req.user?.name || 'Your', email: req.user?.email || '' },
          role: 'owner'
        })),
        ...collaborationGenies.map(collab => ({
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
      console.log('Structured Data:', structuredData);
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
}
