import Razorpay from 'razorpay';
import crypto from 'crypto';
import { createLogger } from '@/utils/logger';

const logger = createLogger({ service: 'razorpay-service' });

export class RazorpayService {
  private razorpay: Razorpay;

  constructor() {
    if (!process.env.RAZORPAY_KEY_ID || !process.env.RAZORPAY_KEY_SECRET) {
      throw new Error('Razorpay credentials not configured');
    }

    this.razorpay = new Razorpay({
      key_id: process.env.RAZORPAY_KEY_ID,
      key_secret: process.env.RAZORPAY_KEY_SECRET,
    });
  }

  /**
   * Create a Razorpay order for one-time payment
   */
  async createOrder(amount: number, currency: string = 'INR', receipt?: string) {
    try {
      const options = {
        amount: amount * 100, // Razorpay expects amount in paise
        currency,
        receipt: receipt || `receipt_${Date.now()}`,
      };

      const order = await this.razorpay.orders.create(options);
      logger.info('Razorpay order created', { orderId: order.id, amount, currency });
      
      return order;
    } catch (error) {
      logger.error('Failed to create Razorpay order', { error });
      throw error;
    }
  }

  /**
   * Verify payment signature
   */
  verifyPaymentSignature(
    orderId: string,
    paymentId: string,
    signature: string
  ): boolean {
    try {
      const text = `${orderId}|${paymentId}`;
      const generated_signature = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
        .update(text)
        .digest('hex');

      const isValid = generated_signature === signature;
      
      if (isValid) {
        logger.info('Payment signature verified successfully', { orderId, paymentId });
      } else {
        logger.warn('Payment signature verification failed', { orderId, paymentId });
      }

      return isValid;
    } catch (error) {
      logger.error('Error verifying payment signature', { error });
      return false;
    }
  }

  /**
   * Create a Razorpay plan for subscriptions
   */
  async createPlan(
    planName: string,
    amount: number,
    interval: string = 'monthly',
    currency: string = 'INR'
  ) {
    try {
      const period = interval === 'yearly' ? 'yearly' : 'monthly';
      const intervalCount = 1;

      const options: any = {
        period,
        interval: intervalCount,
        item: {
          name: planName,
          amount: amount * 100, // Amount in paise
          currency,
          description: `${planName} subscription plan`,
        },
      };

      const plan: any = await this.razorpay.plans.create(options);
      logger.info('Razorpay plan created', { planId: plan.id, planName, amount });
      
      return plan;
    } catch (error) {
      logger.error('Failed to create Razorpay plan', { error, planName });
      throw error;
    }
  }

  /**
   * Create a subscription
   */
  async createSubscription(
    planId: string,
    customerId: string,
    totalCount?: number,
    startAt?: number
  ) {
    try {
      const options: any = {
        plan_id: planId,
        customer_notify: 1,
        total_count: totalCount || 12, // Default 12 billing cycles
      };

      if (startAt) {
        options.start_at = startAt;
      }

      if (customerId) {
        options.customer_id = customerId;
      }

      const subscription = await this.razorpay.subscriptions.create(options);
      logger.info('Razorpay subscription created', { 
        subscriptionId: subscription.id, 
        planId 
      });
      
      return subscription;
    } catch (error) {
      logger.error('Failed to create Razorpay subscription', { error, planId });
      throw error;
    }
  }

  /**
   * Cancel a subscription
   */
  async cancelSubscription(subscriptionId: string, cancelAtCycleEnd: boolean = false) {
    try {
      const subscription = await this.razorpay.subscriptions.cancel(
        subscriptionId,
        cancelAtCycleEnd
      );
      
      logger.info('Razorpay subscription cancelled', { 
        subscriptionId, 
        cancelAtCycleEnd 
      });
      
      return subscription;
    } catch (error) {
      logger.error('Failed to cancel Razorpay subscription', { 
        error, 
        subscriptionId 
      });
      throw error;
    }
  }

  /**
   * Fetch subscription details
   */
  async fetchSubscription(subscriptionId: string) {
    try {
      const subscription = await this.razorpay.subscriptions.fetch(subscriptionId);
      return subscription;
    } catch (error) {
      logger.error('Failed to fetch subscription', { error, subscriptionId });
      throw error;
    }
  }

  /**
   * Create a customer
   */
  async createCustomer(name: string, email: string, contact?: string) {
    try {
      const options: any = {
        name,
        email,
        fail_existing: 0, // Don't fail if customer with same email exists
      };

      if (contact) {
        options.contact = contact;
      }

      const customer = await this.razorpay.customers.create(options);
      logger.info('Razorpay customer created', { customerId: customer.id, email });
      
      return customer;
    } catch (error) {
      logger.error('Failed to create Razorpay customer', { error, email });
      throw error;
    }
  }

  /**
   * Fetch payment details
   */
  async fetchPayment(paymentId: string) {
    try {
      const payment = await this.razorpay.payments.fetch(paymentId);
      return payment;
    } catch (error) {
      logger.error('Failed to fetch payment', { error, paymentId });
      throw error;
    }
  }

  /**
   * Create a refund
   */
  async createRefund(paymentId: string, amount?: number) {
    try {
      const options: any = {
        payment_id: paymentId,
      };

      if (amount) {
        options.amount = amount * 100; // Amount in paise
      }

      const refund = await this.razorpay.payments.refund(paymentId, options);
      logger.info('Refund created', { refundId: refund.id, paymentId, amount });
      
      return refund;
    } catch (error) {
      logger.error('Failed to create refund', { error, paymentId });
      throw error;
    }
  }

  /**
   * Verify webhook signature
   */
  verifyWebhookSignature(payload: string, signature: string, secret: string): boolean {
    try {
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(payload)
        .digest('hex');

      return expectedSignature === signature;
    } catch (error) {
      logger.error('Error verifying webhook signature', { error });
      return false;
    }
  }
}

export default RazorpayService;

