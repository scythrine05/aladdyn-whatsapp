import express from 'express';
import {
  initializeVectorStore,
  createCollection,
  storeWebsiteData,
  generateChatResponse,
} from '../services/vectorStore.js';
import { createLogger } from '../utils/logger.js';

const router = express.Router();
const logger = createLogger({ service: 'agent' });

// Initialize vector store on module load
let isVectorStoreReady = false;
try {
  isVectorStoreReady = initializeVectorStore();
  if (isVectorStoreReady) {
    createCollection().catch((err) => logger.error('Failed to create collection:', err));
  }
} catch (error) {
  logger.error('Failed to initialize vector store:', error);
}

/**
 * @swagger
 * /api/agent/store:
 *   post:
 *     summary: Store website content in vector database
 *     tags: [Agent]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - websiteId
 *               - websiteUrl
 *               - content
 *             properties:
 *               websiteId:
 *                 type: string
 *               websiteUrl:
 *                 type: string
 *               content:
 *                 type: string
 *     responses:
 *       200:
 *         description: Successfully stored website data
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Failed to store data
 */
router.post('/store', async (req, res) => {
  try {
    const { websiteId, websiteUrl, content } = req.body;

    if (!websiteId || !websiteUrl || !content) {
      return res.status(400).json({
        error: 'websiteId, websiteUrl, and content are required',
      });
    }

    if (!isVectorStoreReady) {
      logger.warn('Vector store not ready - please configure AstraDB and OpenAI credentials');
      return res.json({
        success: false,
        message: 'Vector store not configured. Add ASTRA_DB and OPENAI_API_KEY to .env file.',
        skipped: true,
      });
    }

    logger.info(`Storing data for website: ${websiteUrl}`);

    const result = await storeWebsiteData(websiteId, websiteUrl, content);

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error('Error storing website data:', error);
    return res.status(500).json({
      error: 'Failed to store website data',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * @swagger
 * /api/agent/chat:
 *   post:
 *     summary: Chat with AI agent about website content
 *     tags: [Agent]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - websiteId
 *               - query
 *             properties:
 *               websiteId:
 *                 type: string
 *               query:
 *                 type: string
 *     responses:
 *       200:
 *         description: Successfully generated response
 *       400:
 *         description: Missing required fields
 *       500:
 *         description: Failed to generate response
 */
router.post('/chat', async (req, res) => {
  try {
    const { websiteId, query } = req.body;

    if (!websiteId || !query) {
      return res.status(400).json({
        error: 'websiteId and query are required',
      });
    }

    if (!isVectorStoreReady) {
      logger.warn('Vector store not ready - returning fallback response');
      return res.json({
        success: true,
        response: 'I apologize, but I need to be configured with AstraDB and OpenAI credentials to answer questions. Please contact the administrator to set up the AI agent.',
        sources: [],
      });
    }

    logger.info(`Generating response for query: ${query}`);

    const result = await generateChatResponse(query, websiteId);

    return res.json({
      success: true,
      ...result,
    });
  } catch (error) {
    logger.error('Error generating chat response:', error);
    return res.status(500).json({
      error: 'Failed to generate response',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

