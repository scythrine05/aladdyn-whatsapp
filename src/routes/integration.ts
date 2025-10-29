import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { IntegrationController } from '@/controllers/integrationController';
import { authenticate } from '@/middleware/auth';

const router = Router();
const prisma = new PrismaClient();
const integrationController = new IntegrationController(prisma);

/**
 * @route   GET /api/integrations/google-calendar
 * @desc    Get all Google Calendar integrations for authenticated user
 * @access  Private
 */
router.get('/google-calendar', authenticate, integrationController.getIntegrations);

/**
 * @route   GET /api/integrations/google-calendar/genie/:genieId
 * @desc    Get Google Calendar integration for specific genie
 * @access  Private
 */
router.get('/google-calendar/genie/:genieId', authenticate, integrationController.getIntegrationByGenie);

/**
 * @route   POST /api/integrations/google-calendar
 * @desc    Create or update Google Calendar integration
 * @access  Private
 * @body    { genieId, accessToken, refreshToken, tokenType, expiryDate, scope, calendarId, calendarName, isActive, autoSync, defaultDuration, bufferTime, timezone }
 */
router.post('/google-calendar', authenticate, integrationController.createOrUpdateIntegration);

/**
 * @route   PUT /api/integrations/google-calendar/:integrationId
 * @desc    Update Google Calendar integration settings
 * @access  Private
 * @body    { calendarId, calendarName, isActive, autoSync, defaultDuration, bufferTime, timezone }
 */
router.put('/google-calendar/:integrationId', authenticate, integrationController.updateIntegrationSettings);

/**
 * @route   DELETE /api/integrations/google-calendar/:integrationId
 * @desc    Delete Google Calendar integration
 * @access  Private
 */
router.delete('/google-calendar/:integrationId', authenticate, integrationController.deleteIntegration);

/**
 * @route   POST /api/integrations/google-calendar/:integrationId/refresh
 * @desc    Refresh access token for Google Calendar integration
 * @access  Private
 * @body    { accessToken, expiryDate }
 */
router.post('/google-calendar/:integrationId/refresh', authenticate, integrationController.refreshAccessToken);

/**
 * @route   POST /api/integrations/google-calendar/:genieId/setup-oauth
 * @desc    Setup OAuth credentials (clientId, clientSecret, redirectUri) for a genie
 * @access  Private
 * @body    { clientId, clientSecret, redirectUri }
 */
router.post('/google-calendar/:genieId/setup-oauth', authenticate, integrationController.setupOAuthCredentials);

/**
 * @route   GET /api/integrations/google-calendar/:genieId/auth-url
 * @desc    Generate Google OAuth authorization URL
 * @access  Private
 */
router.get('/google-calendar/:genieId/auth-url', authenticate, integrationController.getAuthorizationUrl);

/**
 * @route   GET /api/integrations/google-calendar/oauth-callback
 * @desc    Handle OAuth callback and exchange authorization code for tokens
 * @access  Public
 * @query   { code, state }
 */
router.get('/google-calendar/oauth-callback', integrationController.handleOAuthCallback);

/**
 * @route   POST /api/integrations/google-calendar/:genieId/auto-refresh
 * @desc    Auto-refresh expired access token using refresh token
 * @access  Private
 */
router.post('/google-calendar/:genieId/auto-refresh', authenticate, integrationController.autoRefreshToken);

export default router;
