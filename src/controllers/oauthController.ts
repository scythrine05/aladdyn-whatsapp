import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { OAuthService } from '@/services/oauthService';
import { AuditService } from '@/services/auditService';
import { createLogger } from '@/utils/logger';
import { asyncHandler } from '@/middleware/errorHandler';

const logger = createLogger({ service: 'oauth-controller' });

export class OAuthController {
  private oauthService: OAuthService;

  constructor(
    private prisma: PrismaClient,
    private auditService: AuditService
  ) {
    this.oauthService = new OAuthService(prisma);
  }

  /**
   * Google OAuth callback
   */
  googleCallback = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    try {
      const { code } = req.query;

      if (!code) {
        res.redirect(`${process.env.FRONTEND_URL}/login?error=no_code`);
        return;
      }

      // Exchange code for tokens and get user profile
      const profile = await this.getGoogleProfile(code as string);

      const result = await this.oauthService.handleOAuthLogin('google', {
        id: profile.id,
        email: profile.email,
        name: profile.name,
        avatar: profile.picture,
      });

      await this.auditService.logAction(
        'OAUTH_LOGIN',
        'user',
        result.user.id,
        { provider: 'google', email: result.user.email },
        result.user.id,
        req.ip,
        req.get('User-Agent')
      );

      // Redirect to frontend with token
      res.redirect(
        `${process.env.FRONTEND_URL}/auth/callback?token=${result.token}&provider=google`
      );
    } catch (error) {
      logger.error('Google OAuth callback error', { error });
      res.redirect(`${process.env.FRONTEND_URL}/login?error=google_auth_failed`);
    }
  });

  /**
   * GitHub OAuth callback
   */
  githubCallback = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    try {
      const { code } = req.query;

      if (!code) {
        res.redirect(`${process.env.FRONTEND_URL}/login?error=no_code`);
        return;
      }

      // Exchange code for tokens and get user profile
      const profile = await this.getGitHubProfile(code as string);

      const result = await this.oauthService.handleOAuthLogin('github', {
        id: profile.id.toString(),
        email: profile.email || `${profile.login}@github.local`,
        name: profile.name || profile.login,
        avatar: profile.avatar_url,
      });

      await this.auditService.logAction(
        'OAUTH_LOGIN',
        'user',
        result.user.id,
        { provider: 'github', email: result.user.email },
        result.user.id,
        req.ip,
        req.get('User-Agent')
      );

      // Redirect to frontend with token
      res.redirect(
        `${process.env.FRONTEND_URL}/auth/callback?token=${result.token}&provider=github`
      );
    } catch (error) {
      logger.error('GitHub OAuth callback error', { error });
      res.redirect(`${process.env.FRONTEND_URL}/login?error=github_auth_failed`);
    }
  });

  /**
   * Get Google user profile
   */
  private async getGoogleProfile(code: string) {
    try {
      // Exchange code for access token
      const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code,
          client_id: process.env.GOOGLE_CLIENT_ID,
          client_secret: process.env.GOOGLE_CLIENT_SECRET,
          redirect_uri: `${process.env.BACKEND_URL}/api/auth/google/callback`,
          grant_type: 'authorization_code',
        }),
      });

      const tokens = await tokenResponse.json();

      if (!tokens.access_token) {
        throw new Error('Failed to get access token');
      }

      // Get user profile
      const profileResponse = await fetch(
        'https://www.googleapis.com/oauth2/v2/userinfo',
        {
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
          },
        }
      );

      const profile = await profileResponse.json();
      return profile;
    } catch (error) {
      logger.error('Failed to get Google profile', { error });
      throw error;
    }
  }

  /**
   * Get GitHub user profile
   */
  private async getGitHubProfile(code: string) {
    try {
      // Exchange code for access token
      const tokenResponse = await fetch(
        'https://github.com/login/oauth/access_token',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify({
            code,
            client_id: process.env.GITHUB_CLIENT_ID,
            client_secret: process.env.GITHUB_CLIENT_SECRET,
            redirect_uri: `${process.env.BACKEND_URL}/api/auth/github/callback`,
          }),
        }
      );

      const tokens = await tokenResponse.json();

      if (!tokens.access_token) {
        throw new Error('Failed to get access token');
      }

      // Get user profile
      const profileResponse = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
          Accept: 'application/json',
        },
      });

      const profile = await profileResponse.json();

      // Get user email if not in profile (some GitHub users hide email)
      if (!profile.email) {
        const emailResponse = await fetch('https://api.github.com/user/emails', {
          headers: {
            Authorization: `Bearer ${tokens.access_token}`,
            Accept: 'application/json',
          },
        });

        const emails = await emailResponse.json();
        const primaryEmail = emails.find((e: any) => e.primary);
        profile.email = primaryEmail?.email || emails[0]?.email;
      }

      return profile;
    } catch (error) {
      logger.error('Failed to get GitHub profile', { error });
      throw error;
    }
  }

  /**
   * Get user's linked accounts
   */
  getUserAccounts = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    const accounts = await this.oauthService.getUserAccounts(userId);

    res.json({
      success: true,
      data: accounts,
      message: 'Linked accounts retrieved successfully',
    });
  });

  /**
   * Unlink OAuth account
   */
  unlinkAccount = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { provider } = req.params;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    if (!provider || !['google', 'github'].includes(provider)) {
      res.status(400).json({
        success: false,
        error: 'Invalid provider',
      });
      return;
    }

    const result = await this.oauthService.unlinkAccount(userId, provider);

    await this.auditService.logAction(
      'OAUTH_UNLINK',
      'user',
      userId,
      { provider },
      userId,
      req.ip,
      req.get('User-Agent')
    );

    res.json({
      success: true,
      data: result,
      message: `${provider} account unlinked successfully`,
    });
  });
}

export default OAuthController;

