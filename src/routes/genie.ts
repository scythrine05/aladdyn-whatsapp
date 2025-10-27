import { Router } from 'express';
import { PrismaClient } from '@prisma/client';
import { GenieController } from '@/controllers/genieController';
import { authenticate } from '@/middleware/auth';
import { generalLimiter } from '@/middleware/rateLimiter';

const router = Router();
const prisma = new PrismaClient();
const genieController = new GenieController(prisma);

// Apply rate limiting
// router.use(generalLimiter);

/**
 * @route   GET /api/genies/projects
 * @desc    Get user's projects and genies with collaboration data
 * @access  Private
 */
router.get('/projects', authenticate, genieController.getProjectsAndGenies);

/**
 * @route   GET /api/genies
 * @desc    Get user's own genies
 * @access  Private
 */
router.get('/', authenticate, genieController.getUserGenies);

/**
 * @route   GET /api/genies/:genieId/details
 * @desc    Get genie details by ID
 * @access  Private
 */
router.get('/:genieId/details', authenticate, genieController.getGenieDetails);

/**
 * @route   GET /api/genies/:genieId/prompt
 * @desc    Get genie's current prompt
 * @access  Private
 */
router.get('/:genieId/prompt', authenticate, genieController.getGeniePrompt);

/**
 * @route   GET /api/genies/:genieId/styling
 * @desc    Get genie's current styling
 * @access  Private
 */
router.get('/:genieId/styling', authenticate, genieController.getGenieStyling);

export default router;
