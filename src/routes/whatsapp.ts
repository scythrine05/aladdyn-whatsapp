import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import * as whatsappController from '../controllers/whatsappController.js';

const router = Router();

/**
 * @swagger
 * tags:
 *   name: WhatsApp
 *   description: WhatsApp Business API integration
 */

/**
 * @swagger
 * /api/whatsapp/connect:
 *   get:
 *     summary: Connect WhatsApp Business Account
 *     description: Redirects to Meta OAuth for WhatsApp Business API authentication
 *     tags: [WhatsApp]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       302:
 *         description: Redirect to Meta OAuth
 *       401:
 *         description: Authentication required
 *       500:
 *         description: Server error
 */
router.get('/connect', authenticate, whatsappController.connectWhatsApp);

/**
 * @swagger
 * /api/whatsapp/callback:
 *   get:
 *     summary: OAuth Callback
 *     description: Handles OAuth callback from Meta and stores account details
 *     tags: [WhatsApp]
 *     parameters:
 *       - in: query
 *         name: code
 *         required: true
 *         schema:
 *           type: string
 *         description: Authorization code from Meta
 *       - in: query
 *         name: state
 *         required: true
 *         schema:
 *           type: string
 *         description: State parameter for CSRF protection
 *     responses:
 *       302:
 *         description: Redirect to frontend with success/error
 *       400:
 *         description: Invalid request parameters
 */
router.get('/callback', whatsappController.handleOAuthCallback);

/**
 * @swagger
 * /api/whatsapp/list-accounts:
 *   get:
 *     summary: Get Listed Accounts
 *     description: Get all WhatsApp Business accounts connected to the current user
 *     tags: [WhatsApp]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of connected accounts
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       id:
 *                         type: string
 *                       businessAccountId:
 *                         type: string
 *                       phoneNumberId:
 *                         type: string
 *                       phoneNumber:
 *                         type: string
 *                       verifiedName:
 *                         type: string
 *                       isActive:
 *                         type: boolean
 *                       createdAt:
 *                         type: string
 *                       updatedAt:
 *                         type: string
 *                 message:
 *                   type: string
 *       401:
 *         description: Authentication required
 *       500:
 *         description: Server error
 */
router.get('/list-accounts', authenticate, whatsappController.listAccounts);


/**
 * @swagger
 * /api/whatsapp/{id}/connect-genie:
 *   post:
 *     summary: Connect Genie to WhatsApp Account
 *     description: Connect a genie to a specific WhatsApp account and disconnect from any other account
 *     tags: [WhatsApp]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: WhatsApp account ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - genieId
 *             properties:
 *               genieId:
 *                 type: string
 *                 description: ID of the genie to connect
 *     responses:
 *       200:
 *         description: Genie connected successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     phoneNumber:
 *                       type: string
 *                     verifiedName:
 *                       type: string
 *                     isActive:
 *                       type: boolean
 *                     genie:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         name:
 *                           type: string
 *                         websiteUrl:
 *                           type: string
 *                         status:
 *                           type: string
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid request
 *       401:
 *         description: Authentication required
 *       404:
 *         description: WhatsApp account or genie not found
 *       500:
 *         description: Server error
 */
router.post('/:id/connect-genie', authenticate, whatsappController.connectGenie);

/**
 * @swagger
 * /api/whatsapp/{id}/disconnect-genie:
 *   post:
 *     summary: Disconnect Genie from WhatsApp Account
 *     description: Disconnect a genie from a specific WhatsApp account and set account as inactive
 *     tags: [WhatsApp]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: WhatsApp account ID
 *     responses:
 *       200:
 *         description: Genie disconnected successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     phoneNumber:
 *                       type: string
 *                     verifiedName:
 *                       type: string
 *                     isActive:
 *                       type: boolean
 *                     disconnectedGenie:
 *                       type: object
 *                       properties:
 *                         id:
 *                           type: string
 *                         name:
 *                           type: string
 *                         websiteUrl:
 *                           type: string
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid request or no genie connected
 *       401:
 *         description: Authentication required
 *       404:
 *         description: WhatsApp account not found
 *       500:
 *         description: Server error
 */
router.post('/:id/disconnect-genie', authenticate, whatsappController.disconnectGenie);

/**
 * @swagger
 * /api/whatsapp/webhook:
 *   get:
 *     summary: Webhook Verification
 *     description: Verifies webhook URL with Meta
 *     tags: [WhatsApp]
 *     parameters:
 *       - in: query
 *         name: hub.mode
 *         required: true
 *         schema:
 *           type: string
 *         description: Webhook mode
 *       - in: query
 *         name: hub.verify_token
 *         required: true
 *         schema:
 *           type: string
 *         description: Verification token
 *       - in: query
 *         name: hub.challenge
 *         required: true
 *         schema:
 *           type: string
 *         description: Challenge string
 *     responses:
 *       200:
 *         description: Webhook verified
 *       403:
 *         description: Verification failed
 */
router.get('/webhook', whatsappController.verifyWebhook);

/**
 * @swagger
 * /api/whatsapp/webhook:
 *   post:
 *     summary: Receive WhatsApp Messages
 *     description: Handles incoming WhatsApp messages from Meta webhook
 *     tags: [WhatsApp]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               object:
 *                 type: string
 *                 example: "whatsapp_business_account"
 *               entry:
 *                 type: array
 *                 items:
 *                   type: object
 *     responses:
 *       200:
 *         description: Message processed
 */
router.post('/webhook', whatsappController.handleWebhook);

/**
 * @swagger
 * /api/whatsapp/send:
 *   post:
 *     summary: Send WhatsApp Message
 *     description: Send a text message via WhatsApp Business API
 *     tags: [WhatsApp]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - message
 *               - to
 *             properties:
 *               message:
 *                 type: string
 *                 description: Message text to send
 *                 example: "Hello from our AI assistant!"
 *               to:
 *                 type: string
 *                 description: Recipient phone number (international format)
 *                 example: "1234567890"
 *     responses:
 *       200:
 *         description: Message sent successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: object
 *                   properties:
 *                     messageId:
 *                       type: string
 *                     status:
 *                       type: string
 *                 message:
 *                   type: string
 *       400:
 *         description: Invalid request data
 *       401:
 *         description: Authentication required
 *       404:
 *         description: WhatsApp account not connected
 *       500:
 *         description: Server error
 */
router.post('/send', authenticate, whatsappController.sendMessage);

export default router;