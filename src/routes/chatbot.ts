import { Router } from 'express';
import {
  initializeChatbot,
  updateCustomization,
  getCustomizationSettings,
} from '../controllers/chatbotController';

const router = Router();

/**
 * @swagger
 * /api/chatbot/init:
 *   post:
 *     summary: Initialize chatbot session
 *     description: Initialize chatbot with visitor tracking, customization, and conversation history
 *     tags: [Chatbot]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - geniId
 *             properties:
 *               userId:
 *                 type: string
 *                 description: User ID
 *               geniId:
 *                 type: string
 *                 description: Bot/Agent ID
 *               screen:
 *                 type: string
 *                 example: "1920x1080"
 *               language:
 *                 type: string
 *                 example: "en-US"
 *     responses:
 *       200:
 *         description: Chatbot initialized successfully
 *       400:
 *         description: Missing required parameters
 *       500:
 *         description: Server error
 */
router.post('/init', initializeChatbot);

/**
 * @swagger
 * /api/chatbot/customization/{geniId}:
 *   get:
 *     summary: Get chatbot customization settings
 *     description: Retrieve UI customization settings for a specific chatbot
 *     tags: [Chatbot]
 *     parameters:
 *       - in: path
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Customization settings retrieved
 *       400:
 *         description: Missing geniId
 *       500:
 *         description: Server error
 */
router.get('/customization/:geniId', getCustomizationSettings);

/**
 * @swagger
 * /api/chatbot/customization/{geniId}:
 *   put:
 *     summary: Update chatbot customization settings
 *     description: Update UI customization settings for a specific chatbot
 *     tags: [Chatbot]
 *     parameters:
 *       - in: path
 *         name: geniId
 *         required: true
 *         schema:
 *           type: string
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               headerBg:
 *                 type: string
 *               botName:
 *                 type: string
 *               welcomeMessage:
 *                 type: string
 *     responses:
 *       200:
 *         description: Customization updated
 *       400:
 *         description: Missing geniId
 *       500:
 *         description: Server error
 */
router.put('/customization/:geniId', updateCustomization);

export default router;
