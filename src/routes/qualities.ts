import express from 'express';
import { QualityController } from '../controllers/qualityController.js';
import { authenticate } from '../middleware/auth.js';

const router = express.Router();
const qualityController = new QualityController();

/**
 * @swagger
 * /api/qualities:
 *   get:
 *     summary: Get all qualities
 *     tags: [Qualities]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Successfully retrieved qualities
 */
router.get('/', authenticate, qualityController.getAll);

/**
 * @swagger
 * /api/qualities:
 *   post:
 *     summary: Create new quality
 *     tags: [Qualities]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - promptId
 *               - value
 *             properties:
 *               promptId:
 *                 type: string
 *               value:
 *                 type: string
 *               is_template:
 *                 type: boolean
 *     responses:
 *       201:
 *         description: Quality created successfully
 */
router.post('/', authenticate, qualityController.create);

/**
 * @swagger
 * /api/qualities/{id}:
 *   put:
 *     summary: Update existing quality
 *     tags: [Qualities]
 *     security:
 *       - bearerAuth: []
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
 *     responses:
 *       200:
 *         description: Quality updated successfully
 */
router.put('/:id', authenticate, qualityController.update);

export default router;