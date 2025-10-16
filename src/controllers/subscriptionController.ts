import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { SubscriptionService } from '@/services/subscriptionService';
import { RazorpayService } from '@/services/razorpayService';
import { createLogger } from '@/utils/logger';
import { asyncHandler } from '@/middleware/errorHandler';

const logger = createLogger({ service: 'subscription-controller' });

export class SubscriptionController {
  private subscriptionService: SubscriptionService;

  constructor(
    private prisma: PrismaClient,
    private razorpayService: RazorpayService
  ) {
    this.subscriptionService = new SubscriptionService(prisma, razorpayService);
  }

  /**
   * Get all pricing plans
   */
  getPlans = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const plans = await this.subscriptionService.getActivePlans();

    res.json({
      success: true,
      data: plans,
      message: 'Pricing plans retrieved successfully',
    });
  });

  /**
   * Get user's active subscription
   */
  getActiveSubscription = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    const subscription = await this.subscriptionService.getUserActiveSubscription(userId);

    res.json({
      success: true,
      data: subscription,
      message: 'Active subscription retrieved successfully',
    });
  });

  /**
   * Get all user subscriptions
   */
  getUserSubscriptions = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    const subscriptions = await this.subscriptionService.getUserSubscriptions(userId);

    res.json({
      success: true,
      data: subscriptions,
      message: 'Subscriptions retrieved successfully',
    });
  });

  /**
   * Create payment order
   */
  createOrder = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { planId } = req.body;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    if (!planId) {
      res.status(400).json({
        success: false,
        error: 'Plan ID is required',
      });
      return;
    }

    const { order, payment, plan } = await this.subscriptionService.createPaymentOrder(
      userId,
      planId
    );

    res.json({
      success: true,
      data: {
        orderId: order.id,
        amount: order.amount,
        currency: order.currency,
        paymentId: payment.id,
        plan: {
          id: plan.id,
          name: plan.displayName,
          price: plan.price,
        },
        razorpayKeyId: process.env.RAZORPAY_KEY_ID,
      },
      message: 'Payment order created successfully',
    });
  });

  /**
   * Verify payment and activate subscription
   */
  verifyPayment = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      planId,
    } = req.body;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature || !planId) {
      res.status(400).json({
        success: false,
        error: 'Missing required payment parameters',
      });
      return;
    }

    try {
      const { subscription, verified } = await this.subscriptionService.verifyAndCompletePayment(
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        planId,
        userId
      );

      res.json({
        success: true,
        data: {
          verified,
          subscription,
        },
        message: 'Payment verified and subscription activated successfully',
      });
    } catch (error) {
      logger.error('Payment verification failed', { error, userId });
      
      res.status(400).json({
        success: false,
        error: 'Payment verification failed',
        details: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  });

  /**
   * Subscribe to free plan (no payment required)
   */
  subscribeFreePlan = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    // Find freemium plan
    const freePlan = await this.prisma.pricingPlan.findFirst({
      where: {
        name: 'freemium',
        isActive: true,
      },
    });

    if (!freePlan) {
      res.status(404).json({
        success: false,
        error: 'Free plan not found',
      });
      return;
    }

    const subscription = await this.subscriptionService.createSubscription(
      userId,
      freePlan.id
    );

    res.json({
      success: true,
      data: subscription,
      message: 'Successfully subscribed to free plan',
    });
  });

  /**
   * Cancel subscription
   */
  cancelSubscription = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const { subscriptionId } = req.params;
    const { immediate } = req.body;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    if (!subscriptionId) {
      res.status(400).json({
        success: false,
        error: 'Subscription ID is required',
      });
      return;
    }

    const subscription = await this.subscriptionService.cancelSubscription(
      subscriptionId,
      userId,
      immediate === true
    );

    res.json({
      success: true,
      data: subscription,
      message: immediate
        ? 'Subscription cancelled immediately'
        : 'Subscription will be cancelled at period end',
    });
  });

  /**
   * Get payment history
   */
  getPaymentHistory = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const userId = req.user?.id;
    const limit = parseInt(req.query.limit as string) || 10;

    if (!userId) {
      res.status(401).json({
        success: false,
        error: 'User not authenticated',
      });
      return;
    }

    const payments = await this.subscriptionService.getUserPayments(userId, limit);

    res.json({
      success: true,
      data: payments,
      message: 'Payment history retrieved successfully',
    });
  });

  /**
   * Webhook handler for Razorpay events
   */
  handleWebhook = asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const signature = req.headers['x-razorpay-signature'] as string;
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;

    if (!webhookSecret) {
      logger.error('Webhook secret not configured');
      res.status(500).json({
        success: false,
        error: 'Webhook not configured',
      });
      return;
    }

    const payload = JSON.stringify(req.body);
    
    // Verify webhook signature
    const isValid = this.razorpayService.verifyWebhookSignature(
      payload,
      signature,
      webhookSecret
    );

    if (!isValid) {
      logger.warn('Invalid webhook signature');
      res.status(400).json({
        success: false,
        error: 'Invalid signature',
      });
      return;
    }

    const { event, payload: eventPayload } = req.body;

    try {
      await this.subscriptionService.handleWebhook(event, eventPayload);
      
      res.json({
        success: true,
        message: 'Webhook processed successfully',
      });
    } catch (error) {
      logger.error('Webhook processing failed', { error, event });
      
      res.status(500).json({
        success: false,
        error: 'Webhook processing failed',
      });
    }
  });
}

export default SubscriptionController;

