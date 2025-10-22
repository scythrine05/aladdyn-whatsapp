/**
 * Upload Routes
 * File upload endpoints using MinIO
 */

import { Router } from 'express';
import { UploadController } from '../controllers/uploadController';
import { uploadSingle, uploadMultiple, handleMulterError } from '../middleware/uploadMiddleware';

const router = Router();
const uploadController = new UploadController();

/**
 * @swagger
 * /api/upload/single:
 *   post:
 *     summary: Upload single file
 *     tags: [Upload]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - file
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *                 description: File to upload (max 100MB)
 *     responses:
 *       200:
 *         description: File uploaded successfully
 *       400:
 *         description: Bad request - no file or invalid file
 *       500:
 *         description: Server error
 */
router.post('/single', uploadSingle, handleMulterError, uploadController.uploadSingle);

/**
 * @swagger
 * /api/upload/multiple:
 *   post:
 *     summary: Upload multiple files
 *     tags: [Upload]
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required:
 *               - files
 *             properties:
 *               files:
 *                 type: array
 *                 items:
 *                   type: string
 *                   format: binary
 *                 description: Files to upload (max 10 files, 100MB each)
 *     responses:
 *       200:
 *         description: Files uploaded successfully
 *       400:
 *         description: Bad request - no files or invalid files
 *       500:
 *         description: Server error
 */
router.post('/multiple', uploadMultiple, handleMulterError, uploadController.uploadMultiple);

/**
 * @swagger
 * /api/upload/{fileName}:
 *   delete:
 *     summary: Delete file
 *     tags: [Upload]
 *     parameters:
 *       - in: path
 *         name: fileName
 *         required: true
 *         schema:
 *           type: string
 *         description: Name of file to delete
 *     responses:
 *       200:
 *         description: File deleted successfully
 *       404:
 *         description: File not found
 *       500:
 *         description: Server error
 */
router.delete('/:fileName', uploadController.deleteFile);

/**
 * @swagger
 * /api/upload/info/{fileName}:
 *   get:
 *     summary: Get file information
 *     tags: [Upload]
 *     parameters:
 *       - in: path
 *         name: fileName
 *         required: true
 *         schema:
 *           type: string
 *         description: Name of file to get info
 *     responses:
 *       200:
 *         description: File information retrieved
 *       404:
 *         description: File not found
 *       500:
 *         description: Server error
 */
router.get('/info/:fileName', uploadController.getFileInfo);

/**
 * @swagger
 * /api/upload/list:
 *   get:
 *     summary: List all files
 *     tags: [Upload]
 *     parameters:
 *       - in: query
 *         name: prefix
 *         schema:
 *           type: string
 *         description: Filter files by prefix
 *     responses:
 *       200:
 *         description: Files list retrieved
 *       500:
 *         description: Server error
 */
router.get('/list', uploadController.listFiles);

/**
 * @swagger
 * /api/upload/health:
 *   get:
 *     summary: Check MinIO connection health
 *     tags: [Upload]
 *     responses:
 *       200:
 *         description: Health check successful
 *       500:
 *         description: MinIO connection failed
 */
router.get('/health', uploadController.healthCheck);

export default router;
