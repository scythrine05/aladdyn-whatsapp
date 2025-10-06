import client from 'prom-client';
import { createLogger } from './logger';

const logger = createLogger({ service: 'metrics' });

// Create a Registry
const register = new client.Registry();

// Add default metrics
client.collectDefaultMetrics({ register });

// Custom metrics
export const httpRequestDuration = new client.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.1, 0.3, 0.5, 0.7, 1, 3, 5, 7, 10],
});

export const httpRequestTotal = new client.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
});

export const activeConnections = new client.Gauge({
  name: 'active_connections',
  help: 'Number of active connections',
});

export const databaseConnections = new client.Gauge({
  name: 'database_connections',
  help: 'Number of database connections',
  labelNames: ['state'],
});

export const redisConnections = new client.Gauge({
  name: 'redis_connections',
  help: 'Number of Redis connections',
  labelNames: ['state'],
});

export const authAttempts = new client.Counter({
  name: 'auth_attempts_total',
  help: 'Total number of authentication attempts',
  labelNames: ['provider', 'success'],
});

export const userRegistrations = new client.Counter({
  name: 'user_registrations_total',
  help: 'Total number of user registrations',
  labelNames: ['provider'],
});

export const errorsTotal = new client.Counter({
  name: 'errors_total',
  help: 'Total number of errors',
  labelNames: ['type', 'severity'],
});

export const cacheHits = new client.Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['cache_type'],
});

export const cacheMisses = new client.Counter({
  name: 'cache_misses_total',
  help: 'Total number of cache misses',
  labelNames: ['cache_type'],
});

// Register all metrics
register.registerMetric(httpRequestDuration);
register.registerMetric(httpRequestTotal);
register.registerMetric(activeConnections);
register.registerMetric(databaseConnections);
register.registerMetric(redisConnections);
register.registerMetric(authAttempts);
register.registerMetric(userRegistrations);
register.registerMetric(errorsTotal);
register.registerMetric(cacheHits);
register.registerMetric(cacheMisses);

// Helper functions
export const recordHttpRequest = (
  method: string,
  route: string,
  statusCode: number,
  duration: number
) => {
  httpRequestDuration
    .labels(method, route, statusCode.toString())
    .observe(duration);
  
  httpRequestTotal
    .labels(method, route, statusCode.toString())
    .inc();
};

export const recordAuthAttempt = (provider: string, success: boolean) => {
  authAttempts.labels(provider, success.toString()).inc();
};

export const recordUserRegistration = (provider: string) => {
  userRegistrations.labels(provider).inc();
};

export const recordError = (type: string, severity: 'low' | 'medium' | 'high' | 'critical') => {
  errorsTotal.labels(type, severity).inc();
};

export const recordCacheHit = (cacheType: string) => {
  cacheHits.labels(cacheType).inc();
};

export const recordCacheMiss = (cacheType: string) => {
  cacheMisses.labels(cacheType).inc();
};

export const updateActiveConnections = (count: number) => {
  activeConnections.set(count);
};

export const updateDatabaseConnections = (state: 'active' | 'idle' | 'error', count: number) => {
  databaseConnections.labels(state).set(count);
};

export const updateRedisConnections = (state: 'connected' | 'disconnected' | 'error', count: number) => {
  redisConnections.labels(state).set(count);
};

// Get metrics as text
export const getMetrics = async (): Promise<string> => {
  try {
    return await register.metrics();
  } catch (error) {
    logger.error('Failed to get metrics', { error });
    throw error;
  }
};

export default register;
