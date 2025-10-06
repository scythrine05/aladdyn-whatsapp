import swaggerJsdoc from 'swagger-jsdoc';
import { Request, Response } from 'express';

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'Express API',
      version: '1.0.0',
      description: 'A comprehensive Express.js API with Prisma and PostgreSQL',
      contact: {
        name: 'API Support',
        email: 'support@example.com',
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT',
      },
    },
    servers: [
      {
        url: 'http://localhost:3000',
        description: 'Development server',
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
        sessionAuth: {
          type: 'apiKey',
          in: 'cookie',
          name: 'session_token',
        },
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: {
              type: 'string',
              description: 'User ID',
              example: 'clx1234567890',
            },
            email: {
              type: 'string',
              format: 'email',
              description: 'User email address',
              example: 'user@example.com',
            },
            name: {
              type: 'string',
              description: 'User display name',
              example: 'John Doe',
            },
            image: {
              type: 'string',
              format: 'uri',
              description: 'User profile image URL',
              example: 'https://example.com/avatar.jpg',
            },
            emailVerified: {
              type: 'boolean',
              description: 'Whether the user email is verified',
              example: true,
            },
            twoFactorEnabled: {
              type: 'boolean',
              description: 'Whether two-factor authentication is enabled',
              example: false,
            },
            role: {
              type: 'string',
              description: 'User role',
              example: 'user',
            },
            createdAt: {
              type: 'string',
              format: 'date-time',
              description: 'User creation timestamp',
            },
            updatedAt: {
              type: 'string',
              format: 'date-time',
              description: 'User last update timestamp',
            },
          },
        },
        ApiResponse: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              description: 'Whether the request was successful',
              example: true,
            },
            data: {
              type: 'object',
              description: 'Response data',
            },
            error: {
              type: 'string',
              description: 'Error message if request failed',
              example: 'Authentication required',
            },
            message: {
              type: 'string',
              description: 'Success message',
              example: 'Operation completed successfully',
            },
          },
        },
        PaginatedResponse: {
          allOf: [
            { $ref: '#/components/schemas/ApiResponse' },
            {
              type: 'object',
              properties: {
                pagination: {
                  type: 'object',
                  properties: {
                    page: {
                      type: 'integer',
                      description: 'Current page number',
                      example: 1,
                    },
                    limit: {
                      type: 'integer',
                      description: 'Number of items per page',
                      example: 10,
                    },
                    total: {
                      type: 'integer',
                      description: 'Total number of items',
                      example: 100,
                    },
                    totalPages: {
                      type: 'integer',
                      description: 'Total number of pages',
                      example: 10,
                    },
                  },
                },
              },
            },
          ],
        },
        TwoFactorSecret: {
          type: 'object',
          properties: {
            secret: {
              type: 'string',
              description: 'Base32 encoded secret for TOTP',
              example: 'JBSWY3DPEHPK3PXP',
            },
            qrCodeUrl: {
              type: 'string',
              format: 'uri',
              description: 'Data URL for QR code image',
              example: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...',
            },
            backupCodes: {
              type: 'array',
              items: {
                type: 'string',
              },
              description: 'Backup codes for 2FA',
              example: ['ABC12345', 'DEF67890', 'GHI13579'],
            },
          },
        },
        HealthCheck: {
          type: 'object',
          properties: {
            status: {
              type: 'string',
              enum: ['healthy', 'unhealthy'],
              description: 'Overall health status',
              example: 'healthy',
            },
            timestamp: {
              type: 'string',
              format: 'date-time',
              description: 'Health check timestamp',
            },
            uptime: {
              type: 'number',
              description: 'Server uptime in seconds',
              example: 3600,
            },
            services: {
              type: 'object',
              properties: {
                database: {
                  type: 'string',
                  enum: ['up', 'down'],
                  description: 'Database service status',
                  example: 'up',
                },
                redis: {
                  type: 'string',
                  enum: ['up', 'down'],
                  description: 'Redis service status',
                  example: 'up',
                },
                auth: {
                  type: 'string',
                  enum: ['up', 'down'],
                  description: 'Authentication service status',
                  example: 'up',
                },
              },
            },
          },
        },
        Error: {
          type: 'object',
          properties: {
            success: {
              type: 'boolean',
              example: false,
            },
            error: {
              type: 'string',
              description: 'Error message',
              example: 'Validation failed',
            },
            details: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  field: {
                    type: 'string',
                    example: 'email',
                  },
                  message: {
                    type: 'string',
                    example: 'Invalid email format',
                  },
                },
              },
            },
          },
        },
      },
    },
    security: [
      {
        sessionAuth: [],
      },
    ],
  },
  apis: ['./src/routes/*.ts', './src/controllers/*.ts'],
};

export const swaggerSpec = swaggerJsdoc(options);

export const swaggerUiOptions = {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'Express API Documentation',
};
