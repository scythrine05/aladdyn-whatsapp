import { PrismaClient } from '@prisma/client';
import { SubscriptionStatus, PaymentStatus } from '@prisma/client';
import { RazorpayService } from './razorpayService';
import { createLogger } from '@/utils/logger';

const logger = createLogger({ service: 'subscription-service' });

export class SubscriptionService {
  constructor(
    private prisma: PrismaClient,
    private razorpayService: RazorpayService
  ) {}

  /**
   * Get all active pricing plans
   */
  async getActivePlans() {
    return this.prisma.pricingPlan.findMany({
      where: { isActive: true },
      orderBy: { price: 'asc' },
    });
  }

  /**
   * Get a specific pricing plan
   */
  async getPlanById(planId: string) {
    return this.prisma.pricingPlan.findUnique({
      where: { id: planId },
    });
  }

  /**
   * Get user's active subscription
   */
  async getUserActiveSubscription(userId: string) {
    return this.prisma.subscription.findFirst({
      where: {
        userId,
        status: {
          in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
        },
      },
      include: {
        plan: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Get all user subscriptions
   */
  async getUserSubscriptions(userId: string) {
    return this.prisma.subscription.findMany({
      where: { userId },
      include: {
        plan: true,
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Create a new subscription
   */
  async createSubscription(
    userId: string,
    planId: string,
    razorpayPaymentId?: string,
    razorpayOrderId?: string,
    razorpaySignature?: string
  ) {
    try {
      const plan = await this.getPlanById(planId);
      if (!plan) {
        throw new Error('Plan not found');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        throw new Error('User not found');
      }

      // Cancel any existing active subscriptions
      await this.prisma.subscription.updateMany({
        where: {
          userId,
          status: {
            in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
          },
        },
        data: {
          status: SubscriptionStatus.CANCELLED,
          canceledAt: new Date(),
        },
      });

      const currentDate = new Date();
      const nextMonthDate = new Date(currentDate);
      nextMonthDate.setMonth(nextMonthDate.getMonth() + (plan.interval === 'yearly' ? 12 : 1));

      // Create Razorpay customer if doesn't exist
      let razorpayCustomerId: string | undefined;
      try {
        const customer = await this.razorpayService.createCustomer(
          user.name,
          user.email
        );
        razorpayCustomerId = customer.id;
      } catch (error) {
        logger.warn('Failed to create Razorpay customer', { error, userId });
      }

      // Create subscription in database
      const subscription = await this.prisma.subscription.create({
        data: {
          userId,
          planId,
          status: plan.price === 0 ? SubscriptionStatus.ACTIVE : SubscriptionStatus.PENDING,
          razorpayCustomerId: razorpayCustomerId || null,
          currentPeriodStart: currentDate,
          currentPeriodEnd: nextMonthDate,
        },
        include: {
          plan: true,
        },
      });

      // If payment details provided, update or create payment record
      if (razorpayPaymentId && razorpayOrderId) {
        // Check if payment already exists
        const existingPayment = await this.prisma.payment.findFirst({
          where: {
            OR: [
              { razorpayPaymentId },
              { razorpayOrderId },
            ],
          },
        });

        if (existingPayment) {
          // Update existing payment
          await this.prisma.payment.update({
            where: { id: existingPayment.id },
            data: {
              subscriptionId: subscription.id,
              status: PaymentStatus.SUCCESS,
              razorpayPaymentId,
              razorpaySignature: razorpaySignature || null,
              paidAt: new Date(),
            },
          });
        } else {
          // Create new payment
          await this.prisma.payment.create({
            data: {
              userId,
              subscriptionId: subscription.id,
              amount: plan.price,
              currency: plan.currency,
              status: PaymentStatus.SUCCESS,
              razorpayPaymentId,
              razorpayOrderId,
              razorpaySignature: razorpaySignature || null,
              paidAt: new Date(),
              description: `Payment for ${plan.displayName}`,
            },
          });
        }

        // Update subscription status to active
        await this.prisma.subscription.update({
          where: { id: subscription.id },
          data: { status: SubscriptionStatus.ACTIVE },
        });
      }

      logger.info('Subscription created successfully', {
        subscriptionId: subscription.id,
        userId,
        planId,
      });

      return subscription;
    } catch (error) {
      logger.error('Failed to create subscription', { error, userId, planId });
      throw error;
    }
  }

  /**
   * Create a payment order
   */
  async createPaymentOrder(userId: string, planId: string) {
    try {
      const plan = await this.getPlanById(planId);
      if (!plan) {
        throw new Error('Plan not found');
      }

      // Create short receipt (max 40 chars)
      const timestamp = Date.now().toString().slice(-8);
      const userIdShort = userId.slice(0, 8);
      const receipt = `ord_${userIdShort}_${timestamp}`;

      const order = await this.razorpayService.createOrder(
        plan.price,
        plan.currency,
        receipt
      );

      // Create pending payment record
      const payment = await this.prisma.payment.create({
        data: {
          userId,
          amount: plan.price,
          currency: plan.currency,
          status: PaymentStatus.PENDING,
          razorpayOrderId: order.id,
          description: `Payment for ${plan.displayName}`,
        },
      });

      logger.info('Payment order created', {
        orderId: order.id,
        userId,
        planId,
        amount: plan.price,
      });

      return { order, payment, plan };
    } catch (error) {
      logger.error('Failed to create payment order', { error, userId, planId });
      throw error;
    }
  }

  /**
   * Verify and complete payment
   */
  async verifyAndCompletePayment(
    orderId: string,
    paymentId: string,
    signature: string,
    planId: string,
    userId: string
  ) {
    try {
      // Verify signature
      const isValid = this.razorpayService.verifyPaymentSignature(
        orderId,
        paymentId,
        signature
      );

      if (!isValid) {
        throw new Error('Invalid payment signature');
      }

      // Update payment record
      await this.prisma.payment.updateMany({
        where: {
          razorpayOrderId: orderId,
          userId,
        },
        data: {
          status: PaymentStatus.SUCCESS,
          razorpayPaymentId: paymentId,
          razorpaySignature: signature,
          paidAt: new Date(),
        },
      });

      // Create or update subscription
      const subscription = await this.createSubscription(
        userId,
        planId,
        paymentId,
        orderId,
        signature
      );

      logger.info('Payment verified and subscription activated', {
        orderId,
        paymentId,
        subscriptionId: subscription.id,
      });

      return { subscription, verified: true };
    } catch (error) {
      logger.error('Payment verification failed', { error, orderId, paymentId });
      
      // Mark payment as failed
      await this.prisma.payment.updateMany({
        where: {
          razorpayOrderId: orderId,
        },
        data: {
          status: PaymentStatus.FAILED,
          failedAt: new Date(),
          failureReason: error instanceof Error ? error.message : 'Unknown error',
        },
      });

      throw error;
    }
  }

  /**
   * Cancel subscription
   */
  async cancelSubscription(subscriptionId: string, userId: string, immediate: boolean = false) {
    try {
      const subscription = await this.prisma.subscription.findFirst({
        where: {
          id: subscriptionId,
          userId,
        },
        include: {
          plan: true,
        },
      });

      if (!subscription) {
        throw new Error('Subscription not found');
      }

      if (subscription.razorpaySubscriptionId) {
        await this.razorpayService.cancelSubscription(
          subscription.razorpaySubscriptionId,
          !immediate
        );
      }

      const updateData: any = {
        canceledAt: new Date(),
        cancelAtPeriodEnd: !immediate,
      };

      if (immediate) {
        updateData.status = SubscriptionStatus.CANCELLED;
      }

      const updatedSubscription = await this.prisma.subscription.update({
        where: { id: subscriptionId },
        data: updateData,
        include: {
          plan: true,
        },
      });

      logger.info('Subscription cancelled', {
        subscriptionId,
        userId,
        immediate,
      });

      return updatedSubscription;
    } catch (error) {
      logger.error('Failed to cancel subscription', {
        error,
        subscriptionId,
        userId,
      });
      throw error;
    }
  }

  /**
   * Handle webhook events from Razorpay
   */
  async handleWebhook(event: string, payload: any) {
    try {
      logger.info('Processing Razorpay webhook', { event });

      switch (event) {
        case 'payment.captured':
          await this.handlePaymentCaptured(payload);
          break;

        case 'payment.failed':
          await this.handlePaymentFailed(payload);
          break;

        case 'subscription.activated':
          await this.handleSubscriptionActivated(payload);
          break;

        case 'subscription.cancelled':
          await this.handleSubscriptionCancelled(payload);
          break;

        case 'subscription.charged':
          await this.handleSubscriptionCharged(payload);
          break;

        default:
          logger.info('Unhandled webhook event', { event });
      }
    } catch (error) {
      logger.error('Webhook processing failed', { error, event });
      throw error;
    }
  }

  private async handlePaymentCaptured(payload: any) {
    const { payment } = payload;
    
    await this.prisma.payment.updateMany({
      where: { razorpayPaymentId: payment.entity.id },
      data: {
        status: PaymentStatus.SUCCESS,
        paidAt: new Date(payment.entity.created_at * 1000),
      },
    });
  }

  private async handlePaymentFailed(payload: any) {
    const { payment } = payload;
    
    await this.prisma.payment.updateMany({
      where: { razorpayPaymentId: payment.entity.id },
      data: {
        status: PaymentStatus.FAILED,
        failedAt: new Date(payment.entity.created_at * 1000),
        failureReason: payment.entity.error_description,
      },
    });
  }

  private async handleSubscriptionActivated(payload: any) {
    const { subscription } = payload;
    
    await this.prisma.subscription.updateMany({
      where: { razorpaySubscriptionId: subscription.entity.id },
      data: {
        status: SubscriptionStatus.ACTIVE,
        currentPeriodStart: new Date(subscription.entity.current_start * 1000),
        currentPeriodEnd: new Date(subscription.entity.current_end * 1000),
      },
    });
  }

  private async handleSubscriptionCancelled(payload: any) {
    const { subscription } = payload;
    
    await this.prisma.subscription.updateMany({
      where: { razorpaySubscriptionId: subscription.entity.id },
      data: {
        status: SubscriptionStatus.CANCELLED,
        canceledAt: new Date(),
      },
    });
  }

  private async handleSubscriptionCharged(payload: any) {
    const { payment, subscription } = payload;
    
    const sub = await this.prisma.subscription.findFirst({
      where: { razorpaySubscriptionId: subscription.entity.id },
      include: { plan: true },
    });

    if (sub) {
      await this.prisma.payment.create({
        data: {
          userId: sub.userId,
          subscriptionId: sub.id,
          amount: payment.entity.amount / 100,
          currency: payment.entity.currency,
          status: PaymentStatus.SUCCESS,
          razorpayPaymentId: payment.entity.id,
          paidAt: new Date(payment.entity.created_at * 1000),
          description: `Subscription renewal - ${sub.plan.displayName}`,
        },
      });
    }
  }

  /**
   * Get user's payment history
   */
  async getUserPayments(userId: string, limit: number = 10) {
    return this.prisma.payment.findMany({
      where: { userId },
      include: {
        subscription: {
          include: {
            plan: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}

export default SubscriptionService;

