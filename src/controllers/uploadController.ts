/**
 * Upload Controller
 * Handles file upload operations
 */

import { Request, Response } from 'express';
import { minioService, FileMetadata } from '../services/minioService';
import { createLogger } from '../utils/logger';

const logger = createLogger({ service: 'upload-controller' });

export class UploadController {
  /**
   * Upload single file
   * POST /api/upload/single
   */
  public uploadSingle = async (req: Request, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: 'No file provided. Use "file" field name.',
        });
        return;
      }

      logger.info('Single file upload request', {
        originalName: req.file.originalname,
        mimetype: req.file.mimetype,
        size: req.file.size,
      });

      // Prepare file metadata
      const fileData: FileMetadata = {
        buffer: req.file.buffer,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      };

      // Upload to MinIO
      const result = await minioService.uploadFile(fileData);

      logger.info('File uploaded successfully', {
        fileName: result.fileName,
        fileUrl: result.fileUrl,
      });

      res.status(200).json({
        success: true,
        message: 'File uploaded successfully',
        data: result,
      });
    } catch (error) {
      logger.error('Error uploading single file', { error });
      
      res.status(500).json({
        success: false,
        error: 'Failed to upload file',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * Upload multiple files
   * POST /api/upload/multiple
   */
  public uploadMultiple = async (req: Request, res: Response): Promise<void> => {
    try {
      const files = req.files as Express.Multer.File[];

      if (!files || files.length === 0) {
        res.status(400).json({
          success: false,
          error: 'No files provided. Use "files" field name.',
        });
        return;
      }

      logger.info('Multiple files upload request', {
        count: files.length,
        totalSize: files.reduce((sum, f) => sum + f.size, 0),
      });

      // Prepare files metadata
      const filesData: FileMetadata[] = files.map(file => ({
        buffer: file.buffer,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
      }));

      // Upload to MinIO
      const results = await minioService.uploadMultipleFiles(filesData);

      logger.info('Multiple files uploaded successfully', {
        count: results.length,
      });

      res.status(200).json({
        success: true,
        message: `${results.length} files uploaded successfully`,
        data: {
          files: results,
          count: results.length,
          totalSize: results.reduce((sum, r) => sum + r.fileSize, 0),
        },
      });
    } catch (error) {
      logger.error('Error uploading multiple files', { error });
      
      res.status(500).json({
        success: false,
        error: 'Failed to upload files',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * Delete file
   * DELETE /api/upload/:fileName
   */
  public deleteFile = async (req: Request, res: Response): Promise<void> => {
    try {
      const { fileName } = req.params;

      if (!fileName) {
        res.status(400).json({
          success: false,
          error: 'fileName is required',
        });
        return;
      }

      logger.info('Delete file request', { fileName });

      await minioService.deleteFile(fileName);

      res.status(200).json({
        success: true,
        message: 'File deleted successfully',
        fileName,
      });
    } catch (error) {
      logger.error('Error deleting file', { error });
      
      res.status(500).json({
        success: false,
        error: 'Failed to delete file',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * Get file info
   * GET /api/upload/info/:fileName
   */
  public getFileInfo = async (req: Request, res: Response): Promise<void> => {
    try {
      const { fileName } = req.params;

      if (!fileName) {
        res.status(400).json({
          success: false,
          error: 'fileName is required',
        });
        return;
      }

      const fileInfo = await minioService.getFileInfo(fileName);

      res.status(200).json({
        success: true,
        data: fileInfo,
      });
    } catch (error) {
      logger.error('Error getting file info', { error });
      
      res.status(404).json({
        success: false,
        error: 'File not found',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * List all files
   * GET /api/upload/list
   */
  public listFiles = async (req: Request, res: Response): Promise<void> => {
    try {
      const { prefix } = req.query;

      const files = await minioService.listFiles(prefix as string);

      res.status(200).json({
        success: true,
        count: files.length,
        data: files,
      });
    } catch (error) {
      logger.error('Error listing files', { error });
      
      res.status(500).json({
        success: false,
        error: 'Failed to list files',
        message: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  };

  /**
   * Health check
   * GET /api/upload/health
   */
  public healthCheck = async (req: Request, res: Response): Promise<void> => {
    try {
      const isConnected = await minioService.checkConnection();

      res.status(200).json({
        success: true,
        minioConnected: isConnected,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error('Health check failed', { error });
      
      res.status(500).json({
        success: false,
        error: 'MinIO connection failed',
      });
    }
  };
}
