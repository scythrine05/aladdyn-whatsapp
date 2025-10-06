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
