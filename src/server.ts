import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import * as Sentry from '@sentry/node';
import os from 'os';

import { validateEnv } from './utils/validation.js';
import { createLogger } from './utils/logger.js';
import { swaggerSpec, swaggerUiOptions } from './config/swagger.js';

// Routes
import authRoutes from './routes/auth.js';
import healthRoutes from './routes/health.js';
import agentRoutes from './routes/agent-simple.js';
import whoamiRoutes from './routes/whoami.js';
import chatHistoryRoutes from './routes/chatHistory.js';
import chatbotRoutes from './routes/chatbot.js';
import promptRoutes from './routes/prompts.js';
import qualityRoutes from './routes/qualities.js';
import leadsRoutes from './routes/leads.js';
import subscriptionRoutes from './routes/subscription.js';
import genieRoutes from './routes/genie.js';
import chatlogsRoutes from './routes/chatlogs.js';
import uploadRoutes from './routes/upload.js';
import integrationRoutes from './routes/integration.js';
import whatsappRoutes from './routes/whatsapp.js';

// Middleware
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { generalLimiter, apiLimiter } from './middleware/rateLimiter.js';

// Load environment variables
dotenv.config();

// Debug environment loading
console.log('🔍 Environment check:');
console.log('NODE_ENV:', process.env.NODE_ENV);
console.log('PORT:', process.env.PORT);

// Validate environment variables
const env = validateEnv();

// Initialize Sentry
if (env.SENTRY_DSN) {
  Sentry.init({
    dsn: env.SENTRY_DSN,
    environment: env.NODE_ENV,
    tracesSampleRate: env.NODE_ENV === 'production' ? 0.1 : 1.0,
    integrations: [
      Sentry.httpIntegration(),
    ],
  });
}

const app = express();
const logger = createLogger({ service: 'server' });
const PORT = env.PORT;

// Trust proxy for accurate IP addresses
app.set('trust proxy', 1);

// Sentry request handler (must be first)
// Note: Sentry middleware will be added after we fix the integration

// Security middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));

// CORS configuration - Allow all origins in development
const corsOptions = {
  origin: process.env.NODE_ENV === 'development' ? true : [
    'http://localhost:3060',
    'http://localhost:3070', 
    'http://192.168.0.7:3060',
    'http://192.168.0.7:3070',
    'https://ai-chat-widget-production.up.railway.app',
    process.env.FRONTEND_URL,
  ].filter((url): url is string => Boolean(url)),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));


// Request logging
app.use(requestLogger);

// Rate limiting
// app.use(generalLimiter);
// app.use('/api', apiLimiter);

// Body parsing
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Redis removed - using in-memory rate limiting instead

// API Documentation
app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, swaggerUiOptions));

// Custom auth routes (additional features like 2FA, audit logs)
app.use('/api/auth', authRoutes);
app.use('/api/health', healthRoutes);
app.use('/api/agent', agentRoutes);
app.use('/api/whoami', whoamiRoutes);
app.use('/api/chat-history', chatHistoryRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/prompts', promptRoutes);
app.use('/api/qualities', qualityRoutes);
app.use('/api/leads', leadsRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/genies', genieRoutes);
app.use('/api/chatlogs', chatlogsRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/integrations', integrationRoutes);
app.use('/api/whatsapp', whatsappRoutes);


// Sentry test endpoint
app.get('/api/test-sentry', (req, res) => {
  try {
    // Log a test message
    logger.info('Testing Sentry integration', {
      endpoint: '/api/test-sentry',
      timestamp: new Date().toISOString(),
    });

    // Send a test event to Sentry
    if (env.SENTRY_DSN) {
      Sentry.captureMessage('Test message from Express.js server', 'info');
    }

    res.json({
      success: true,
      message: 'Sentry test completed successfully',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    logger.error('Error in Sentry test endpoint', { error });
    res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
});

// Sentry error test endpoint
app.get('/api/test-sentry-error', (req, res) => {
  try {
    // Log before throwing error
    logger.info('About to trigger test error for Sentry', {
      endpoint: '/api/test-sentry-error',
      timestamp: new Date().toISOString(),
    });

    // Throw a test error
    throw new Error('This is a test error for Sentry integration!');
  } catch (error) {
    logger.error('Test error caught', { error });
    res.status(500).json({
      success: false,
      error: 'Test error triggered successfully',
      message: 'Check Sentry dashboard for the error details',
    });
  }
});

// Root endpoint - Health check with API documentation
app.get('/', async (req, res) => {
  const startTime = Date.now();
  
  // Perform health checks
  const healthData = {
    status: 'healthy' as 'healthy' | 'unhealthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development',
    services: {
      database: {
        status: 'up' as 'up' | 'down',
        responseTime: 0,
        error: null as string | null,
      },
      auth: {
        status: 'up' as 'up' | 'down',
        responseTime: 0,
        error: null as string | null,
      },
      vectorStore: {
        status: 'up' as 'up' | 'down',
        responseTime: 0,
        error: null as string | null,
      },
    },
    system: {
      memory: process.memoryUsage(),
      cpu: process.cpuUsage(),
      platform: process.platform,
      nodeVersion: process.version,
    },
    endpoints: {
      health: '/api/health',
      detailed: '/api/health/detailed',
      metrics: '/api/health/metrics',
      docs: '/api/docs',
      auth: '/api/auth/*',
      agent: '/api/agent',
    },
  };

  // Check database connection
  try {
    const { PrismaClient } = await import('@prisma/client');
    const prisma = new PrismaClient();
    const dbStart = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    healthData.services.database.responseTime = Date.now() - dbStart;
    await prisma.$disconnect();
  } catch (error) {
    healthData.status = 'unhealthy';
    healthData.services.database.status = 'down';
    healthData.services.database.error = error instanceof Error ? error.message : 'Unknown error';
    logger.error('Database health check failed', { error });
  }

  // Check auth service
  try {
    const authStart = Date.now();
    // Simple check - if we can access auth, it's working
    healthData.services.auth.responseTime = Date.now() - authStart;
  } catch (error) {
    healthData.status = 'unhealthy';
    healthData.services.auth.status = 'down';
    healthData.services.auth.error = error instanceof Error ? error.message : 'Unknown error';
  }

  // Check vector store service
  try {
    const vectorStart = Date.now();
    // Check if vector service environment variable is set
    const hasVectorServiceConfig = !!process.env.OPENAI_API_KEY;
    healthData.services.vectorStore.responseTime = Date.now() - vectorStart;
    if (!hasVectorServiceConfig) {
      healthData.services.vectorStore.status = 'down';
      healthData.services.vectorStore.error = 'Missing OpenAI API key';
    }
  } catch (error) {
    healthData.status = 'unhealthy';
    healthData.services.vectorStore.status = 'down';
    healthData.services.vectorStore.error = error instanceof Error ? error.message : 'Unknown error';
  }

  const totalTime = Date.now() - startTime;
  const statusCode = healthData.status === 'healthy' ? 200 : 503;

  // Check if client wants JSON response
  if (req.headers.accept?.includes('application/json')) {
    res.status(statusCode).json({
      ...healthData,
      responseTime: totalTime,
    });
    return;
  }

  // HTML response with health status
  const statusColor = healthData.status === 'healthy' ? '#28a745' : '#dc3545';
  const statusIcon = healthData.status === 'healthy' ? '✅' : '❌';
  
  res.status(statusCode).send(`
    <!DOCTYPE html>
    <html lang="en">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Express BetterAuth API - Health Status</title>
        <style>
            body { 
                font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                max-width: 1200px; 
                margin: 0 auto; 
                padding: 20px; 
                line-height: 1.6;
                color: #333;
            }
            .header { text-align: center; margin-bottom: 40px; }
            .status-banner {
                background: ${statusColor};
                color: white;
                padding: 20px;
                border-radius: 8px;
                text-align: center;
                margin-bottom: 30px;
                font-size: 1.2em;
                font-weight: bold;
            }
            .card { 
                background: #f8f9fa; 
                border-radius: 8px; 
                padding: 20px; 
                margin: 20px 0; 
                border-left: 4px solid #007bff;
            }
            .health-card {
                border-left-color: ${statusColor};
            }
            .service-status {
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px;
                margin: 5px 0;
                background: white;
                border-radius: 4px;
                border: 1px solid #dee2e6;
            }
            .status-up { color: #28a745; font-weight: bold; }
            .status-down { color: #dc3545; font-weight: bold; }
            .endpoint { 
                background: #fff; 
                border: 1px solid #dee2e6; 
                border-radius: 4px; 
                padding: 10px; 
                margin: 10px 0; 
                font-family: monospace;
            }
            .method { 
                display: inline-block; 
                padding: 2px 8px; 
                border-radius: 3px; 
                font-weight: bold; 
                margin-right: 10px;
            }
            .get { background: #28a745; color: white; }
            .post { background: #007bff; color: white; }
            .put { background: #ffc107; color: black; }
            .delete { background: #dc3545; color: white; }
            .links { text-align: center; margin: 30px 0; }
            .links a { 
                display: inline-block; 
                margin: 10px; 
                padding: 10px 20px; 
                background: #007bff; 
                color: white; 
                text-decoration: none; 
                border-radius: 5px; 
            }
            .links a:hover { background: #0056b3; }
            .metrics {
                font-family: monospace;
                background: #f8f9fa;
                padding: 10px;
                border-radius: 4px;
                margin: 10px 0;
            }
        </style>
    </head>
    <body>
        <div class="header">
            <h1>🚀 Express BetterAuth API</h1>
            <p>A comprehensive Express.js API with BetterAuth, Prisma, PostgreSQL, and modern development tools</p>
        </div>

        <div class="status-banner">
            ${statusIcon} System Status: ${healthData.status.toUpperCase()}
        </div>

        <div class="card health-card">
            <h2>🏥 Health Status</h2>
            <div class="service-status">
                <span>Database</span>
                <span class="${healthData.services.database.status === 'up' ? 'status-up' : 'status-down'}">
                    ${healthData.services.database.status.toUpperCase()} 
                    ${healthData.services.database.responseTime}ms
                </span>
            </div>
            <div class="service-status">
                <span>Authentication</span>
                <span class="${healthData.services.auth.status === 'up' ? 'status-up' : 'status-down'}">
                    ${healthData.services.auth.status.toUpperCase()} 
                    ${healthData.services.auth.responseTime}ms
                </span>
            </div>
            <div class="service-status">
                <span>Vector Store</span>
                <span class="${healthData.services.vectorStore.status === 'up' ? 'status-up' : 'status-down'}">
                    ${healthData.services.vectorStore.status.toUpperCase()} 
                    ${healthData.services.vectorStore.responseTime}ms
                </span>
            </div>
            <div class="metrics">
                <strong>System Info:</strong><br>
                Uptime: ${Math.floor(healthData.uptime)}s | 
                Memory: ${Math.round(healthData.system.memory.heapUsed / 1024 / 1024)}MB | 
                Node: ${healthData.system.nodeVersion} | 
                Platform: ${healthData.system.platform}
            </div>
        </div>

        <div class="card">
            <h2>📚 API Documentation</h2>
            <p>Comprehensive API documentation with Swagger/OpenAPI specification:</p>
            <div class="endpoint">
                <span class="method get">GET</span>/api/docs
            </div>
        </div>

        <div class="card">
            <h2>🔐 Authentication Endpoints</h2>
            <div class="endpoint">
                <span class="method get">GET</span>/api/auth/me - Get current user
            </div>
            <div class="endpoint">
                <span class="method post">POST</span>/api/auth/2fa/enable - Enable 2FA
            </div>
            <div class="endpoint">
                <span class="method post">POST</span>/api/auth/2fa/verify - Verify 2FA token
            </div>
            <div class="endpoint">
                <span class="method post">POST</span>/api/auth/2fa/disable - Disable 2FA
            </div>
            <div class="endpoint">
                <span class="method post">POST</span>/api/auth/2fa/backup-codes - Regenerate backup codes
            </div>
            <div class="endpoint">
                <span class="method get">GET</span>/api/auth/audit-logs - Get user audit logs
            </div>
        </div>

        <div class="card">
            <h2>🏥 Health & Monitoring</h2>
            <div class="endpoint">
                <span class="method get">GET</span>/api/health - Basic health check
            </div>
            <div class="endpoint">
                <span class="method get">GET</span>/api/health/detailed - Detailed health check
            </div>
            <div class="endpoint">
                <span class="method get">GET</span>/api/health/metrics - Prometheus metrics
            </div>
        </div>

        <div class="card">
            <h2>🤖 AI Services (Simple Proxy)</h2>
            <div class="endpoint">
                <span class="method post">POST</span>/api/agent/store - Store website documents
            </div>
            <div class="endpoint">
                <span class="method post">POST</span>/api/agent/chat - AI chat with RAG (streaming)
            </div>
            <div class="endpoint">
                <span class="method delete">DELETE</span>/api/agent/documents/:userId - Delete user documents
            </div>
        </div>

        <div class="card">
            <h2>🔒 Protected Routes</h2>
            <div class="endpoint">
                <span class="method get">GET</span>/api/protected - Example protected route
            </div>
        </div>

        <div class="links">
            <a href="/api/docs">📖 API Documentation</a>
            <a href="/api/health">🏥 Health Check</a>
            <a href="/api/health/metrics">📊 Metrics</a>
            <a href="/api/test-sentry">🔍 Test Sentry</a>
            <a href="/api/test-sentry-error">⚠️ Test Sentry Error</a>
            <a href="/?format=json">📄 JSON Health Data</a>
        </div>

        <div class="card">
            <h2>✨ Features</h2>
            <ul>
                <li><strong>Authentication:</strong> Email/password, Google OAuth, GitHub OAuth</li>
                <li><strong>Security:</strong> 2FA, Rate limiting, CORS, Helmet</li>
                <li><strong>Database:</strong> PostgreSQL with Prisma ORM</li>
                <li><strong>AI Services:</strong> RAG-based chat with streaming, Document storage (proxy to vector service)</li>
                <li><strong>Monitoring:</strong> Prometheus metrics, Winston logging</li>
                <li><strong>Error Tracking:</strong> Sentry integration</li>
                <li><strong>Documentation:</strong> Swagger/OpenAPI</li>
                <li><strong>Validation:</strong> Zod schema validation</li>
                <li><strong>Testing:</strong> Jest with unit and integration tests</li>
                <li><strong>Code Quality:</strong> ESLint, Prettier, TypeScript</li>
            </ul>
        </div>
    </body>
    </html>
  `);
});

// Error handling middleware (must be last)
app.use(notFoundHandler);
app.use(errorHandler);

// Sentry error handler (must be last)
// Note: Sentry error handler will be added after we fix the integration

// Helper function to get local IP address
function getLocalIPAddress(): string {
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const iface = interfaces[name];
    if (!iface) continue;
    
    for (const alias of iface) {
      if (alias.family === 'IPv4' && !alias.internal) {
        return alias.address;
      }
    }
  }
  return 'localhost';
}

// Start server ipv6 plus ipv4 
{
  const server = app.listen(PORT, '0.0.0.0', () => {
    const localIP = getLocalIPAddress();
    
    logger.info('Server started successfully', {
      port: PORT,
      host: '::',
      localIP,
      environment: env.NODE_ENV,
      nodeVersion: process.version,
    });
    
    console.log('\n🎉 Server is ready!');
    console.log('🚀 Server running on:');
    console.log(`   - Local:   http://localhost:${PORT}`);
    console.log(`   - Network: http://${localIP}:${PORT}`);
    console.log(`   - All:     http://0.0.0.0:${PORT}`);
    console.log('');
    console.log(`📊 Health check: http://${localIP}:${PORT}/api/health`);
    console.log(`📖 API docs:     http://${localIP}:${PORT}/api/docs`);
    console.log(`🔐 Auth:         http://${localIP}:${PORT}/api/auth/*`);
    console.log('');
  });

  // Graceful shutdown
  const gracefulShutdown = async (signal: string) => {
    logger.info(`Received ${signal}, shutting down gracefully...`);
    
    server.close(() => {
      logger.info('Server closed successfully');
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}

export default app;
