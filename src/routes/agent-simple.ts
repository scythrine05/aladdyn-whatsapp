/**
 * Simple Agent Routes
 * Proxy routes for external vector database service
 */

import express from 'express';
import { SimpleAgentController } from '../controllers/simpleAgentController.js';

const router = express.Router();
const agentController = new SimpleAgentController();

/**
 * @swagger
 * /api/agent/store:
 *   post:
 *     summary: Store website documents in vector database
 *     tags: [Agent]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - urls
 *             properties:
 *               userId:
 *                 type: string
 *                 description: Unique user identifier
 *                 example: "user123"
 *               urls:
 *                 type: array
 *                 items:
 *                   type: string
 *                 description: Array of URLs to store
 *                 example: ["https://example.com", "https://example.com/about"]
 *     responses:
 *       200:
 *         description: Successfully stored documents
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 userId:
 *                   type: string
 *                 documentsStored:
 *                   type: number
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Failed to store documents
 */
router.post('/store', agentController.storeWebsiteData);

/**
 * @swagger
 * /api/agent/chat:
 *   post:
 *     summary: Chat with AI using RAG (Retrieval Augmented Generation)
 *     tags: [Agent]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - userId
 *               - query
 *             properties:
 *               userId:
 *                 type: string
 *                 description: Unique user identifier
 *                 example: "user123"
 *               query:
 *                 type: string
 *                 description: User question
 *                 example: "What is machine learning?"
 *               limit:
 *                 type: number
 *                 description: Maximum number of relevant chunks to retrieve
 *                 example: 3
 *                 default: 3
 *     responses:
 *       200:
 *         description: Streaming response with AI-generated answer
 *         content:
 *           text/event-stream:
 *             schema:
 *               type: string
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Failed to generate response
 */
router.post('/chat', agentController.chat);

/**
 * @swagger
 * /api/agent/mail:
 *   post:
 *     summary: Send/receive mail via Genie (non-streaming)
 *     tags: [Agent]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - from
 *               - to
 *               - subject
 *               - body
 *             properties:
 *               from:
 *                 type: string
 *                 example: "nishaanthms1@gmail.com"
 *               to:
 *                 type: string
 *                 example: "royalenfield@aladdyn.io"
 *               thread_id:
 *                 type: string
 *                 example: "XXXXXXXXXXXXX"
 *               subject:
 *                 type: string
 *               body:
 *                 type: string
 *     responses:
 *       200:
 *         description: JSON reply with subject and body
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 to:
 *                   type: string
 *                 thread_id:
 *                   type: string
 *                 subject:
 *                   type: string
 *                 body:
 *                   type: string
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Failed to generate mail reply
 */
router.post('/mail', agentController.mail);

/**
 * @swagger
 * /api/agent/mail/genie/{genieId}:
 *   get:
 *     summary: Get all mail conversations for a genie
 *     tags: [Agent]
 *     parameters:
 *       - in: path
 *         name: genieId
 *         required: true
 *         schema:
 *           type: string
 *         description: Genie ID
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *           default: 1
 *         description: Page number
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *           default: 20
 *         description: Items per page
 *     responses:
 *       200:
 *         description: Successfully retrieved mail conversations
 *       400:
 *         description: Missing genieId
 *       500:
 *         description: Failed to fetch mail conversations
 */
router.get('/mail/genie/:genieId', agentController.getMailConversationsByGenie);

/**
 * @swagger
 * /api/agent/mail/conversation/{threadId}:
 *   get:
 *     summary: Get mail conversation details with all messages
 *     tags: [Agent]
 *     parameters:
 *       - in: path
 *         name: threadId
 *         required: true
 *         schema:
 *           type: string
 *         description: Mail thread ID
 *     responses:
 *       200:
 *         description: Successfully retrieved mail conversation
 *       404:
 *         description: Mail conversation not found
 *       500:
 *         description: Failed to fetch mail conversation
 */
router.get('/mail/conversation/:threadId', agentController.getMailConversation);

/**
 * @swagger
 * /api/agent/mail/conversation/{threadId}:
 *   delete:
 *     summary: Delete mail conversation and all its messages
 *     tags: [Agent]
 *     parameters:
 *       - in: path
 *         name: threadId
 *         required: true
 *         schema:
 *           type: string
 *         description: Mail thread ID
 *     responses:
 *       200:
 *         description: Successfully deleted mail conversation
 *       404:
 *         description: Mail conversation not found
 *       500:
 *         description: Failed to delete mail conversation
 */
router.delete('/mail/conversation/:threadId', agentController.deleteMailConversation);

/**
 * @swagger
 * /api/agent/documents/{userId}:
 *   delete:
 *     summary: Delete all documents for a user
 *     tags: [Agent]
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     responses:
 *       200:
 *         description: Successfully deleted documents
 *       400:
 *         description: Missing userId
 *       500:
 *         description: Failed to delete documents
 */
router.delete('/documents/:userId', agentController.deleteDocuments);

export default router;
