import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { asyncHandler } from '@/middleware/errorHandler';
import { ApiResponse } from '@/types';
import { maybeEncrypt, maybeDecrypt, encrypt } from '@/utils/crypto';
import { google } from 'googleapis';

const logger = createLogger({ service: 'integration-controller' });

export class IntegrationController {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  // Get user's Google Calendar integrations
  getIntegrations = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    try {
      // Get all genies owned by the user
      const userGenies = await this.prisma.genie.findMany({
        where: {
          OR: [
            { userId },
            { 
              collaborations: {
                some: { userId }
              }
            }
          ]
        },
        select: { id: true }
      });

      const genieIds = userGenies.map(g => g.id);

      const integrations = await this.prisma.googleCalendarIntegration.findMany({
        where: { 
          genieId: {
            in: genieIds
          }
        },
        select: {
          id: true,
          genieId: true,
          calendarId: true,
          calendarName: true,
          isActive: true,
          autoSync: true,
          defaultDuration: true,
          bufferTime: true,
          timezone: true,
          createdAt: true,
          updatedAt: true,
          expiryDate: true,
        },
        orderBy: { createdAt: 'desc' },
      });

      const response: ApiResponse = {
        success: true,
        data: integrations,
        message: 'Google Calendar integrations retrieved successfully'
      };

      res.json(response);
    } catch (error) {
      logger.error('Error fetching integrations', { error, userId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch Google Calendar integrations' 
      });
    }
  });

  // Get specific integration by genieId
  getIntegrationByGenie = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { genieId } = req.params;
  const includeSecrets = String(req.query.includeSecrets || 'false') === 'true';

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!genieId) {
      res.status(400).json({ success: false, error: 'Genie ID is required' });
      return;
    }

    try {
      // Verify user has access to this genie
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

      const selectBase = {
        id: true,
        genieId: true,
        calendarId: true,
        calendarName: true,
        isActive: true,
        autoSync: true,
        defaultDuration: true,
        bufferTime: true,
        timezone: true,
        createdAt: true,
        updatedAt: true,
        expiryDate: true,
      } as const;

      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: includeSecrets
          ? {
              ...selectBase,
              accessToken: true,
              refreshToken: true,
              tokenType: true,
              scope: true,
            }
          : selectBase,
      });

      if (!integration) {
        res.status(404).json({ 
          success: false, 
          error: 'Google Calendar integration not found' 
        });
        return;
      }

      const response: ApiResponse = includeSecrets
        ? {
            success: true,
            data: integration && {
              ...integration,
              accessToken: maybeDecrypt((integration as any).accessToken),
              refreshToken: maybeDecrypt((integration as any).refreshToken),
            },
          }
        : {
            success: true,
            data: integration,
          };

      res.json(response);
    } catch (error) {
      logger.error('Error fetching integration by genie', { error, userId, genieId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to fetch Google Calendar integration' 
      });
    }
  });

  // Create or update Google Calendar integration
  createOrUpdateIntegration = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    
    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    const {
      genieId,
      accessToken,
      refreshToken,
      tokenType,
      expiryDate,
      scope,
  // client fields intentionally omitted from handler until Prisma client is updated
      calendarId,
      calendarName,
      isActive,
      autoSync,
      defaultDuration,
      bufferTime,
      timezone,
    } = req.body;

    // Validate required fields
    if (!genieId) {
      res.status(400).json({ 
        success: false, 
        error: 'genieId is required' 
      });
      return;
    }

    if (!accessToken) {
      res.status(400).json({ 
        success: false, 
        error: 'accessToken is required' 
      });
      return;
    }

    try {
      // Check if genie exists and user has access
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

      // Upsert integration
      const integration = await this.prisma.googleCalendarIntegration.upsert({
        where: {
          genieId
        },
        update: {
          accessToken: maybeEncrypt(accessToken)!,
          ...(refreshToken !== undefined
            ? { refreshToken: maybeEncrypt(refreshToken) ?? null }
            : {}),
          ...(tokenType !== undefined && { tokenType }),
          ...(expiryDate !== undefined && { expiryDate: new Date(expiryDate) }),
          ...(scope !== undefined && { scope }),
          calendarId: calendarId || 'primary',
          ...(calendarName !== undefined && { calendarName }),
          isActive: isActive ?? true,
          autoSync: autoSync ?? true,
          defaultDuration: defaultDuration || 30,
          bufferTime: bufferTime || 0,
          timezone: timezone || 'UTC',
          updatedAt: new Date(),
        },
        create: {
          genieId,
          accessToken: maybeEncrypt(accessToken)!,
          ...(refreshToken !== undefined
            ? { refreshToken: maybeEncrypt(refreshToken) ?? null }
            : {}),
          ...(tokenType !== undefined && { tokenType }),
          ...(expiryDate !== undefined && { expiryDate: new Date(expiryDate) }),
          ...(scope !== undefined && { scope }),
          calendarId: calendarId || 'primary',
          ...(calendarName !== undefined && { calendarName }),
          isActive: isActive ?? true,
          autoSync: autoSync ?? true,
          defaultDuration: defaultDuration || 30,
          bufferTime: bufferTime || 0,
          timezone: timezone || 'UTC',
        },
        select: {
          id: true,
          genieId: true,
          calendarId: true,
          calendarName: true,
          isActive: true,
          autoSync: true,
          defaultDuration: true,
          bufferTime: true,
          timezone: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse = {
        success: true,
        data: integration,
        message: 'Google Calendar integration saved successfully'
      };

      logger.info('Google Calendar integration saved', { userId, genieId, integrationId: integration.id });
      res.status(200).json(response);
    } catch (error) {
      logger.error('Error saving Google Calendar integration', { error, userId, genieId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to save Google Calendar integration' 
      });
    }
  });

  // Update integration settings
  updateIntegrationSettings = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { integrationId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!integrationId) {
      res.status(400).json({ success: false, error: 'Integration ID is required' });
      return;
    }

    const {
      calendarId,
      calendarName,
      isActive,
      autoSync,
      defaultDuration,
      bufferTime,
      timezone,
      accessToken,
      refreshToken,
      tokenType,
      expiryDate,
      scope,
    } = req.body;

    try {
      // Fetch integration and verify access
      const existingIntegration = await this.prisma.googleCalendarIntegration.findUnique({
        where: { id: integrationId },
      });

      if (!existingIntegration) {
        res.status(404).json({ 
          success: false, 
          error: 'Google Calendar integration not found' 
        });
        return;
      }

      // Verify user has access to this genie
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: existingIntegration.genieId,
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
        res.status(403).json({ 
          success: false, 
          error: 'You do not have access to this integration' 
        });
        return;
      }

      // Update integration
      const integration = await this.prisma.googleCalendarIntegration.update({
        where: { id: integrationId },
        data: {
          calendarId: calendarId !== undefined ? calendarId : existingIntegration.calendarId,
          calendarName: calendarName !== undefined ? calendarName : existingIntegration.calendarName,
          isActive: isActive !== undefined ? isActive : existingIntegration.isActive,
          autoSync: autoSync !== undefined ? autoSync : existingIntegration.autoSync,
          defaultDuration: defaultDuration !== undefined ? defaultDuration : existingIntegration.defaultDuration,
          bufferTime: bufferTime !== undefined ? bufferTime : existingIntegration.bufferTime,
          timezone: timezone !== undefined ? timezone : existingIntegration.timezone,
          updatedAt: new Date(),
          ...(accessToken !== undefined && { accessToken: maybeEncrypt(accessToken)! }),
          ...(refreshToken !== undefined && { refreshToken: maybeEncrypt(refreshToken) ?? null }),
          ...(tokenType !== undefined && { tokenType }),
          ...(expiryDate !== undefined && { expiryDate: new Date(expiryDate) }),
          ...(scope !== undefined && { scope }),
        },
        select: {
          id: true,
          genieId: true,
          calendarId: true,
          calendarName: true,
          isActive: true,
          autoSync: true,
          defaultDuration: true,
          bufferTime: true,
          timezone: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse = {
        success: true,
        data: integration,
        message: 'Integration settings updated successfully'
      };

      logger.info('Integration settings updated', { userId, integrationId });
      res.json(response);
    } catch (error) {
      logger.error('Error updating integration settings', { error, userId, integrationId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to update integration settings' 
      });
    }
  });

  // Delete integration
  deleteIntegration = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { integrationId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!integrationId) {
      res.status(400).json({ success: false, error: 'Integration ID is required' });
      return;
    }

    try {
      // Fetch integration and verify access
      const existingIntegration = await this.prisma.googleCalendarIntegration.findUnique({
        where: { id: integrationId },
      });

      if (!existingIntegration) {
        res.status(404).json({ 
          success: false, 
          error: 'Google Calendar integration not found' 
        });
        return;
      }

      // Verify user has access to this genie
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: existingIntegration.genieId,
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
        res.status(403).json({ 
          success: false, 
          error: 'You do not have access to this integration' 
        });
        return;
      }

      // Delete integration
      await this.prisma.googleCalendarIntegration.delete({
        where: { id: integrationId },
      });

      const response: ApiResponse = {
        success: true,
        message: 'Google Calendar integration deleted successfully'
      };

      logger.info('Google Calendar integration deleted', { userId, integrationId });
      res.json(response);
    } catch (error) {
      logger.error('Error deleting integration', { error, userId, integrationId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to delete Google Calendar integration' 
      });
    }
  });

  // Refresh access token
  refreshAccessToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { integrationId } = req.params;

    if (!userId) {
      res.status(401).json({ success: false, error: 'Unauthorized' });
      return;
    }

    if (!integrationId) {
      res.status(400).json({ success: false, error: 'Integration ID is required' });
      return;
    }

  const { accessToken, expiryDate } = req.body;

    if (!accessToken) {
      res.status(400).json({ 
        success: false, 
        error: 'accessToken is required' 
      });
      return;
    }

    try {
      // Fetch integration and verify access
      const existingIntegration = await this.prisma.googleCalendarIntegration.findUnique({
        where: { id: integrationId },
      });

      if (!existingIntegration) {
        res.status(404).json({ 
          success: false, 
          error: 'Google Calendar integration not found' 
        });
        return;
      }

      // Verify user has access to this genie
      const genie = await this.prisma.genie.findFirst({
        where: {
          id: existingIntegration.genieId,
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
        res.status(403).json({ 
          success: false, 
          error: 'You do not have access to this integration' 
        });
        return;
      }

      // Update access token
      const integration = await this.prisma.googleCalendarIntegration.update({
        where: { id: integrationId },
        data: {
          accessToken: maybeEncrypt(accessToken)!,
          ...(expiryDate !== undefined && { expiryDate: new Date(expiryDate) }),
          updatedAt: new Date(),
        },
        select: {
          id: true,
          genieId: true,
          expiryDate: true,
        },
      });

      const response: ApiResponse = {
        success: true,
        data: integration,
        message: 'Access token refreshed successfully'
      };

      logger.info('Access token refreshed', { userId, integrationId });
      res.json(response);
    } catch (error) {
      logger.error('Error refreshing access token', { error, userId, integrationId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to refresh access token' 
      });
    }
  });

  // Setup OAuth credentials for a genie
  setupOAuthCredentials = asyncHandler(async (req: Request, res: Response): Promise<void> => {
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

    const { clientId, clientSecret, redirectUri } = req.body;

    if (!clientId || !clientSecret || !redirectUri) {
      res.status(400).json({ 
        success: false, 
        error: 'clientId, clientSecret, and redirectUri are required' 
      });
      return;
    }

    try {
      // Check if genie exists and user has access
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

      // Create or update integration with OAuth credentials
      const integration = await this.prisma.googleCalendarIntegration.upsert({
        where: {
          genieId
        },
        update: {
          clientId,
          clientSecret: encrypt(clientSecret),
          redirectUri,
          updatedAt: new Date(),
        },
        create: {
          genieId,
          clientId,
          clientSecret: encrypt(clientSecret),
          redirectUri,
          accessToken: '', // Will be filled after OAuth
          calendarId: 'primary',
          isActive: false, // Inactive until OAuth completes
          autoSync: true,
          defaultDuration: 30,
          bufferTime: 0,
          timezone: 'UTC',
        },
        select: {
          id: true,
          genieId: true,
          clientId: true,
          redirectUri: true,
          isActive: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      const response: ApiResponse = {
        success: true,
        data: integration,
        message: 'OAuth credentials saved successfully. Now redirect user to authorization URL.'
      };

      logger.info('OAuth credentials saved', { userId, genieId, integrationId: integration.id });
      res.status(200).json(response);
    } catch (error) {
      console.log(error);
      logger.error('Error saving OAuth credentials', { error, userId, genieId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to save OAuth credentials' 
      });
    }
  });

  // Generate Google OAuth authorization URL
  getAuthorizationUrl = asyncHandler(async (req: Request, res: Response): Promise<void> => {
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
      // Verify user has access to this genie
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

      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: {
          clientId: true,
          clientSecret: true,
          redirectUri: true,
        },
      });

      if (!integration || !integration.clientId || !integration.clientSecret || !integration.redirectUri) {
        res.status(404).json({ 
          success: false, 
          error: 'OAuth credentials not set up. Call POST /setup-oauth first.' 
        });
        return;
      }

      const oauth2Client = new google.auth.OAuth2(
        integration.clientId || undefined,
        maybeDecrypt(integration.clientSecret) || undefined,
        integration.redirectUri || undefined
      );

      const authUrl = oauth2Client.generateAuthUrl({
        access_type: 'offline',
        scope: ['https://www.googleapis.com/auth/calendar'],
        prompt: 'consent', // Force consent to get refresh token
        state: JSON.stringify({ userId, genieId }), // Pass state for callback
      });

      const response: ApiResponse = {
        success: true,
        data: {
          authorizationUrl: authUrl,
          message: 'Redirect user to this URL to authorize access'
        }
      };

      logger.info('Authorization URL generated', { userId, genieId });
      res.json(response);
    } catch (error) {
      logger.error('Error generating authorization URL', { error, userId, genieId });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to generate authorization URL' 
      });
    }
  });

  // Handle OAuth callback and exchange code for tokens
  handleOAuthCallback = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const { code, state } = req.query;

    if (!code || !state) {
      res.status(400).json({ 
        success: false, 
        error: 'Authorization code and state are required' 
      });
      return;
    }

    try {
      const { userId, genieId } = JSON.parse(state as string);

      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: {
          id: true,
          clientId: true,
          clientSecret: true,
          redirectUri: true,
        },
      });

      if (!integration || !integration.clientId || !integration.clientSecret) {
        res.status(404).json({ 
          success: false, 
          error: 'Integration not found or OAuth not set up' 
        });
        return;
      }

      const oauth2Client = new google.auth.OAuth2(
        integration.clientId || undefined,
        maybeDecrypt(integration.clientSecret) || undefined,
        integration.redirectUri || undefined
      );

      // Exchange code for tokens
      const { tokens } = await oauth2Client.getToken(code as string);

      if (!tokens.access_token) {
        res.status(500).json({ 
          success: false, 
          error: 'Failed to get access token' 
        });
        return;
      }

      // Update integration with tokens
      await this.prisma.googleCalendarIntegration.update({
        where: {
          genieId
        },
        data: {
          accessToken: encrypt(tokens.access_token),
          ...(tokens.refresh_token ? { refreshToken: encrypt(tokens.refresh_token) } : {}),
          tokenType: tokens.token_type || 'Bearer',
          ...(tokens.expiry_date ? { expiryDate: new Date(tokens.expiry_date) } : {}),
          ...(tokens.scope !== undefined ? { scope: tokens.scope } : {}),
          isActive: true, // Now active
          tokenRevoked: false,
          updatedAt: new Date(),
        },
      });

      const response: ApiResponse = {
        success: true,
        message: 'Google Calendar integration authorized successfully!',
        data: {
          genieId,
          message: 'You can now use the Calendar API for this genie'
        }
      };

      logger.info('OAuth tokens exchanged successfully', { userId, genieId });
      res.json(response);
    } catch (error) {
      logger.error('Error handling OAuth callback', { error, code, state });
      res.status(500).json({ 
        success: false, 
        error: 'Failed to complete OAuth authorization' 
      });
    }
  });

  // Auto-refresh expired access token using refresh token
  autoRefreshToken = asyncHandler(async (req: Request, res: Response): Promise<void> => {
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
      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: {
          id: true,
          clientId: true,
          clientSecret: true,
          refreshToken: true,
          redirectUri: true,
          tokenRevoked: true,
        },
      });

      if (!integration) {
        res.status(404).json({ 
          success: false, 
          error: 'Integration not found' 
        });
        return;
      }

      if (!integration.refreshToken) {
        res.status(400).json({ 
          success: false, 
          error: 'No refresh token available. User must re-authorize.' 
        });
        return;
      }

      if (integration.tokenRevoked) {
        res.status(400).json({ 
          success: false, 
          error: 'Token has been revoked. User must re-authorize.' 
        });
        return;
      }

      const oauth2Client = new google.auth.OAuth2(
        integration.clientId || undefined,
        maybeDecrypt(integration.clientSecret) || undefined,
        integration.redirectUri || undefined
      );

      oauth2Client.setCredentials({
        refresh_token: maybeDecrypt(integration.refreshToken) || null,
      });

      // Refresh the access token
      const { credentials } = await oauth2Client.refreshAccessToken();

      if (!credentials.access_token) {
        res.status(500).json({ 
          success: false, 
          error: 'Failed to refresh access token' 
        });
        return;
      }

      // Update with new access token
      await this.prisma.googleCalendarIntegration.update({
        where: {
          genieId
        },
        data: {
          accessToken: encrypt(credentials.access_token),
          ...(credentials.expiry_date ? { expiryDate: new Date(credentials.expiry_date) } : {}),
          updatedAt: new Date(),
        },
      });

      const response: ApiResponse = {
        success: true,
        message: 'Access token refreshed automatically',
        data: {
          expiryDate: credentials.expiry_date ? new Date(credentials.expiry_date) : null
        }
      };

      logger.info('Access token auto-refreshed', { userId, genieId });
      res.json(response);
    } catch (error) {
      logger.error('Error auto-refreshing token', { error, userId, genieId });
      
      // Check if refresh token is invalid
      if ((error as any).message?.includes('invalid_grant')) {
        // Mark token as revoked
        await this.prisma.googleCalendarIntegration.update({
          where: {
            genieId
          },
          data: {
            tokenRevoked: true,
            isActive: false,
            updatedAt: new Date(),
          },
        });

        res.status(401).json({ 
          success: false, 
          error: 'Refresh token invalid or expired. User must re-authorize.' 
        });
        return;
      }

      res.status(500).json({ 
        success: false, 
        error: 'Failed to refresh access token' 
      });
    }
  });
}
