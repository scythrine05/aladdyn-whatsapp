import { PrismaClient, SubscriptionStatus } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { createLogger } from '@/utils/logger';

const logger = createLogger({ service: 'oauth-service' });

export class OAuthService {
  constructor(private prisma: PrismaClient) {}

  /**
   * Handle OAuth login (Google/GitHub)
   * Creates user if doesn't exist, assigns Freemium plan
   */
  async handleOAuthLogin(
    provider: 'google' | 'github',
    profile: {
      id: string;
      email: string;
      name: string;
      avatar?: string;
    }
  ) {
    try {
      const { id: providerId, email, name, avatar } = profile;

      // Check if user exists with this email
      let user = await this.prisma.user.findUnique({
        where: { email },
        include: {
          accounts: true,
          subscriptions: {
            where: {
              status: {
                in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
              },
            },
            include: { plan: true },
          },
        },
      });

      let isNewUser = false;

      if (!user) {
        // Create new user
        isNewUser = true;
        user = await this.prisma.user.create({
          data: {
            email,
            name,
            password: null, // OAuth users don't have password
          },
          include: {
            accounts: true,
            subscriptions: {
              where: {
                status: {
                  in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
                },
              },
              include: { plan: true },
            },
          },
        });

        logger.info('New OAuth user created', { userId: user.id, email, provider });
      }

      // Link OAuth account if not already linked
      const existingAccount = user.accounts.find(
        acc => acc.provider === provider && acc.providerAccountId === providerId
      );

      if (!existingAccount) {
        await this.prisma.account.create({
          data: {
            userId: user.id,
            type: 'oauth',
            provider,
            providerAccountId: providerId,
            scope: provider === 'google' ? 'email profile' : 'user:email',
          },
        });

        logger.info('OAuth account linked', { userId: user.id, provider });
      }

      // Assign Freemium plan if user doesn't have any active subscription
      if (user.subscriptions.length === 0) {
        await this.assignFreemiumPlan(user.id);
      }

      // Generate JWT token
      const token = jwt.sign(
        { userId: user.id, email: user.email },
        process.env.JWT_SECRET || 'fallback-secret',
        { expiresIn: '7d' }
      );

      logger.info('OAuth login successful', {
        userId: user.id,
        email,
        provider,
        isNewUser,
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
        },
        token,
        isNewUser,
      };
    } catch (error) {
      logger.error('OAuth login failed', { error, provider, email: profile.email });
      throw error;
    }
  }

  /**
   * Assign Freemium plan to user
   */
  private async assignFreemiumPlan(userId: string) {
    try {
      const freemiumPlan = await this.prisma.pricingPlan.findUnique({
        where: { name: 'freemium' },
      });

      if (!freemiumPlan) {
        logger.error('Freemium plan not found in database');
        return;
      }

      const currentDate = new Date();
      const nextYear = new Date();
      nextYear.setFullYear(currentDate.getFullYear() + 10); // Freemium never expires

      await this.prisma.subscription.create({
        data: {
          userId,
          planId: freemiumPlan.id,
          status: SubscriptionStatus.ACTIVE,
          currentPeriodStart: currentDate,
          currentPeriodEnd: nextYear,
        },
      });

      logger.info('Freemium plan assigned', { userId });
    } catch (error) {
      logger.error('Failed to assign Freemium plan', { error, userId });
      // Don't throw - we still want OAuth login to succeed
    }
  }

  /**
   * Unlink OAuth account
   */
  async unlinkAccount(userId: string, provider: string) {
    try {
      // Check if user has other login methods
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        include: {
          accounts: true,
        },
      });

      if (!user) {
        throw new Error('User not found');
      }

      // Prevent unlinking if it's the only login method
      if (user.accounts.length === 1 && !user.password) {
        throw new Error('Cannot unlink the only login method');
      }

      await this.prisma.account.deleteMany({
        where: {
          userId,
          provider,
        },
      });

      logger.info('OAuth account unlinked', { userId, provider });

      return { success: true };
    } catch (error) {
      logger.error('Failed to unlink account', { error, userId, provider });
      throw error;
    }
  }

  /**
   * Get user's linked accounts
   */
  async getUserAccounts(userId: string) {
    return this.prisma.account.findMany({
      where: { userId },
      select: {
        id: true,
        provider: true,
        providerAccountId: true,
        type: true,
        scope: true,
      },
    });
  }
}

export default OAuthService;

