/**
 * MinIO Service - Microservice for file storage operations
 * Handles all S3-compatible storage interactions
 */

import * as Minio from 'minio';
import { createLogger } from '../utils/logger';
import crypto from 'crypto';
import path from 'path';

const logger = createLogger({ service: 'minio-service' });

// MinIO Configuration
const minioConfig = {
  endPoint: process.env.MINIO_ENDPOINT || 'localhost',
  port: parseInt(process.env.MINIO_PORT || '9000'),
  useSSL: process.env.MINIO_USE_SSL === 'true',
  accessKey: process.env.MINIO_ACCESS_KEY || 'minioadmin',
  secretKey: process.env.MINIO_SECRET_KEY || 'minioadmin',
};

const bucketName = process.env.MINIO_BUCKET_NAME || 'uploads';

// Initialize MinIO Client
const minioClient = new Minio.Client(minioConfig);

/**
 * Interface for upload result
 */
export interface UploadResult {
  success: boolean;
  fileName: string;
  originalName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  bucket: string;
  etag?: string;
  uploadedAt: string;
}

/**
 * Interface for file metadata
 */
export interface FileMetadata {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  size: number;
}

/**
 * MinIO Service Class
 */
export class MinIOService {
  /**
   * Initialize bucket if it doesn't exist
   */
  async initializeBucket(): Promise<void> {
    try {
      const exists = await minioClient.bucketExists(bucketName);
      
      if (!exists) {
        await minioClient.makeBucket(bucketName, 'us-east-1');
        logger.info('MinIO bucket created', { bucket: bucketName });

        // Set public read policy for the bucket
        const policy = {
          Version: '2012-10-17',
          Statement: [
            {
              Effect: 'Allow',
              Principal: { AWS: ['*'] },
              Action: ['s3:GetObject'],
              Resource: [`arn:aws:s3:::${bucketName}/*`],
            },
          ],
        };

        await minioClient.setBucketPolicy(bucketName, JSON.stringify(policy));
        logger.info('Bucket policy set to public read', { bucket: bucketName });
      } else {
        logger.info('MinIO bucket already exists', { bucket: bucketName });
      }
    } catch (error) {
      logger.error('Error initializing MinIO bucket', { error });
      throw new Error('Failed to initialize MinIO bucket');
    }
  }

  /**
   * Generate unique filename
   */
  private generateUniqueFileName(originalName: string): string {
    const timestamp = Date.now();
    const randomString = crypto.randomBytes(8).toString('hex');
    const ext = path.extname(originalName);
    const nameWithoutExt = path.basename(originalName, ext);
    const sanitizedName = nameWithoutExt.replace(/[^a-zA-Z0-9]/g, '_');
    
    return `${sanitizedName}_${timestamp}_${randomString}${ext}`;
  }

  /**
   * Generate file URL
   */
  private generateFileUrl(fileName: string): string {
    const protocol = minioConfig.useSSL ? 'https' : 'http';
    const host = minioConfig.endPoint;
    const port = minioConfig.port !== 443 && minioConfig.port !== 80 
      ? `:${minioConfig.port}` 
      : '';
    
    return `${process.env.MINIO_PUBLIC_ENDPOINT}/${bucketName}/${fileName}`;
  }

  /**
   * Upload single file
   */
  async uploadFile(fileData: FileMetadata): Promise<UploadResult> {
    try {
      const fileName = this.generateUniqueFileName(fileData.originalName);
      
      // Upload to MinIO
      const uploadInfo = await minioClient.putObject(
        bucketName,
        fileName,
        fileData.buffer,
        fileData.size,
        {
          'Content-Type': fileData.mimeType,
          'x-amz-meta-original-name': fileData.originalName,
        }
      );

      const fileUrl = this.generateFileUrl(fileName);

      logger.info('File uploaded successfully', {
        fileName,
        originalName: fileData.originalName,
        size: fileData.size,
        etag: uploadInfo.etag,
      });

      return {
        success: true,
        fileName,
        originalName: fileData.originalName,
        fileUrl,
        fileSize: fileData.size,
        mimeType: fileData.mimeType,
        bucket: bucketName,
        etag: uploadInfo.etag,
        uploadedAt: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('Error uploading file to MinIO', { 
        error,
        originalName: fileData.originalName,
      });
      throw new Error(`Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Upload multiple files
   */
  async uploadMultipleFiles(filesData: FileMetadata[]): Promise<UploadResult[]> {
    try {
      const uploadPromises = filesData.map(fileData => this.uploadFile(fileData));
      const results = await Promise.all(uploadPromises);
      
      logger.info('Multiple files uploaded successfully', {
        count: results.length,
        totalSize: results.reduce((sum, r) => sum + r.fileSize, 0),
      });

      return results;
    } catch (error) {
      logger.error('Error uploading multiple files', { error });
      throw new Error('Failed to upload one or more files');
    }
  }

  /**
   * Delete file
   */
  async deleteFile(fileName: string): Promise<boolean> {
    try {
      await minioClient.removeObject(bucketName, fileName);
      
      logger.info('File deleted successfully', { fileName });
      return true;
    } catch (error) {
      logger.error('Error deleting file', { error, fileName });
      throw new Error('Failed to delete file');
    }
  }

  /**
   * Get file info
   */
  async getFileInfo(fileName: string): Promise<any> {
    try {
      const stat = await minioClient.statObject(bucketName, fileName);
      return {
        fileName,
        size: stat.size,
        etag: stat.etag,
        lastModified: stat.lastModified,
        metaData: stat.metaData,
      };
    } catch (error) {
      logger.error('Error getting file info', { error, fileName });
      throw new Error('File not found');
    }
  }

  /**
   * List all files in bucket
   */
  async listFiles(prefix?: string): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const files: any[] = [];
      const stream = minioClient.listObjects(bucketName, prefix, true);

      stream.on('data', (obj) => {
        files.push({
          fileName: obj.name,
          size: obj.size,
          lastModified: obj.lastModified,
          etag: obj.etag,
        });
      });

      stream.on('error', (err) => {
        logger.error('Error listing files', { error: err });
        reject(new Error('Failed to list files'));
      });

      stream.on('end', () => {
        resolve(files);
      });
    });
  }

  /**
   * Check MinIO connection
   */
  async checkConnection(): Promise<boolean> {
    try {
      await minioClient.bucketExists(bucketName);
      return true;
    } catch (error) {
      logger.error('MinIO connection check failed', { error });
      return false;
    }
  }
}

// Export singleton instance
export const minioService = new MinIOService();

// Initialize bucket on module load
minioService.initializeBucket().catch(err => {
  logger.error('Failed to initialize MinIO on startup', { error: err });
});
