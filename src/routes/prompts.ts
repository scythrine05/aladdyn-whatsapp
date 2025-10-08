import express from 'express';
import { PromptController } from '../controllers/promptController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const promptController = new PromptController();

/**
 * @swagger
 * /api/prompts:
 *   get:
 *     summary: Get all prompts
 *     tags: [Prompts]
 *     responses:
 *       200:
 *         description: Successfully retrieved prompts
 */
router.get('/', authenticate, promptController.getAll);

/**
 * @swagger
 * /api/prompts:
 *   post:
 *     summary: Create new prompt
 *     tags: [Prompts]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - genieId
 *               - value
 *             properties:
 *               genieId:
 *                 type: string
 *               value:
 *                 type: string
 *               is_template:
 *                 type: boolean
 *               website_type:
 *                 type: string
 *               qualities:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     value:
 *                       type: string
 *                     is_template:
 *                       type: boolean
 *     responses:
 *       201:
 *         description: Prompt created successfully
 */
router.post('/', authenticate, promptController.create);

/**
 * @swagger
 * /api/prompts/{id}:
 *   put:
 *     summary: Update existing prompt
 *     tags: [Prompts]
 *     parameters:
 *       - in: path
 *         name: id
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
 *               value:
 *                 type: string
 *               is_template:
 *                 type: boolean
 *               website_type:
 *                 type: string
 *               qualities:
 *                 type: array
 *                 items:
 *                   type: object
 *                   properties:
 *                     value:
 *                       type: string
 *                     is_template:
 *                       type: boolean
 *     responses:
 *       200:
 *         description: Prompt updated successfully
 */
router.put('/:id', authenticate, promptController.update);

export default router;