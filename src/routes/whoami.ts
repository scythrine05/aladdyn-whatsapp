import { Router } from 'express';
import { whoami } from '../controllers/whoamiController';

const router = Router();

/**
 * @swagger
 * /api/whoami:
 *   get:
 *     summary: Get client information with visitor tracking
 *     description: Returns visitor ID, session ID, visit ID, device type, browser, OS, and location information. Includes bot detection.
 *     tags: [Client Info]
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               screen:
 *                 type: string
 *                 example: "1920x1080"
 *                 description: Screen resolution for device detection
 *               language:
 *                 type: string
 *                 example: "en-US"
 *                 description: Preferred language
 *     responses:
 *       200:
 *         description: Successfully retrieved client information
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                   example: true
 *                 data:
 *                   type: object
 *                   properties:
 *                     visitorId:
 *                       type: string
 *                       example: "a1b2c3d4e5f6..."
 *                       description: Unique visitor fingerprint
 *                     sessionId:
 *                       type: string
 *                       example: "f6e5d4c3b2a1..."
 *                       description: Session ID (resets monthly)
 *                     visitId:
 *                       type: string
 *                       example: "1a2b3c4d5e6f..."
 *                       description: Visit ID (resets hourly)
 *                     timestamp:
 *                       type: number
 *                       example: 1696723200
 *                       description: Unix timestamp
 *                     location:
 *                       type: object
 *                       properties:
 *                         country:
 *                           type: string
 *                           example: "US"
 *                         region:
 *                           type: string
 *                           example: "CA"
 *                         city:
 *                           type: string
 *                           example: "San Francisco"
 *                     client:
 *                       type: object
 *                       properties:
 *                         device:
 *                           type: string
 *                           example: "desktop"
 *                           enum: [desktop, laptop, tablet, mobile, unknown]
 *                         browser:
 *                           type: string
 *                           example: "chrome"
 *                         os:
 *                           type: string
 *                           example: "Mac OS"
 *       500:
 *         description: Server error
 */
router.get('/', whoami);

export default router;
