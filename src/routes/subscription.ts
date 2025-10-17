import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { SubscriptionController } from '@/controllers/subscriptionController';
import { RazorpayService } from '@/services/razorpayService';
import { authenticate, optionalAuth } from '@/middleware/auth';
import { generalLimiter } from '@/middleware/rateLimiter';

const router = Router();
const prisma = new PrismaClient();
const razorpayService = new RazorpayService();
const subscriptionController = new SubscriptionController(prisma, razorpayService);

// Apply rate limiting
// router.use(generalLimiter);

/**
 * @route   GET /api/subscriptions/plans
 * @desc    Get all pricing plans
 * @access  Public
 */
router.get('/plans', subscriptionController.getPlans);

/**
 * @route   GET /api/subscriptions/active
 * @desc    Get user's active subscription
 * @access  Private
 */
router.get('/active', authenticate, subscriptionController.getActiveSubscription);

/**
 * @route   GET /api/subscriptions
 * @desc    Get all user subscriptions
 * @access  Private
 */
router.get('/', authenticate, subscriptionController.getUserSubscriptions);

/**
 * @route   POST /api/subscriptions/order
 * @desc    Create payment order
 * @access  Private
 */
router.post('/order', authenticate, subscriptionController.createOrder);

/**
 * @route   POST /api/subscriptions/verify
 * @desc    Verify payment and activate subscription
 * @access  Private
 */
router.post('/verify', authenticate, subscriptionController.verifyPayment);

/**
 * @route   POST /api/subscriptions/free
 * @desc    Subscribe to free plan
 * @access  Private
 */
router.post('/free', authenticate, subscriptionController.subscribeFreePlan);

/**
 * @route   POST /api/subscriptions/:subscriptionId/cancel
 * @desc    Cancel subscription
 * @access  Private
 */
router.post('/:subscriptionId/cancel', authenticate, subscriptionController.cancelSubscription);

/**
 * @route   GET /api/subscriptions/payments
 * @desc    Get payment history
 * @access  Private
 */
router.get('/payments', authenticate, subscriptionController.getPaymentHistory);

/**
 * @route   POST /api/subscriptions/webhook
 * @desc    Razorpay webhook handler
 * @access  Public (but verified via signature)
 */
router.post('/webhook', subscriptionController.handleWebhook);

export default router;

