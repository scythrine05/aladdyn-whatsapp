import { Router } from 'express';
import { whoami } from '../controllers/whoamiController';

const router = Router();

/**
 * @swagger
 * /api/whoami:
 *   get:
 *     summary: Get client information
 *     description: Returns IP address, user agent, device type, browser, OS, and location information
 *     tags: [Client Info]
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
 *                     ip:
 *                       type: string
 *                       example: "192.168.1.1"
 *                     userAgent:
 *                       type: string
 *                       example: "Mozilla/5.0..."
 *                     device:
 *                       type: string
 *                       example: "desktop"
 *                     browser:
 *                       type: string
 *                       example: "chrome"
 *                     os:
 *                       type: string
 *                       example: "Mac OS"
 *                     country:
 *                       type: string
 *                       example: "US"
 *                     region:
 *                       type: string
 *                       example: "CA"
 *                     city:
 *                       type: string
 *                       example: "San Francisco"
 *       500:
 *         description: Server error
 */
router.get('/', whoami);

export default router;
