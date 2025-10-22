# Deployment & Operations Guide 🚀

Complete guide for deploying the Admin Panel system to production and maintaining it.

---

## 📋 Pre-Deployment Checklist

### Code Quality
- [ ] All TypeScript errors resolved
- [ ] ESLint passes (`npm run lint`)
- [ ] Tests pass with >80% coverage (`npm test`)
- [ ] No console.log() statements (use logger)
- [ ] Error handling on all endpoints
- [ ] No sensitive data in code

### Database
- [ ] All migrations applied
- [ ] Backup of production database created
- [ ] Connection pooling configured
- [ ] Database indexes verified
- [ ] Data validation rules in place

### Security
- [ ] Authentication/Authorization implemented
- [ ] CORS configured properly
- [ ] Rate limiting enabled
- [ ] Input validation on all endpoints
- [ ] SQL injection prevention verified
- [ ] XSS protection enabled

### Performance
- [ ] Database queries optimized
- [ ] Pagination tested with large datasets
- [ ] Caching strategy implemented
- [ ] CDN configured (if applicable)
- [ ] Load testing completed

### Monitoring
- [ ] Error tracking setup (Sentry)
- [ ] Performance monitoring setup (DataDog/New Relic)
- [ ] Log aggregation configured (ELK/CloudWatch)
- [ ] Alerting rules configured
- [ ] Health check endpoint working

---

## 🐳 Docker Deployment

### Dockerfile

```dockerfile
# Build stage
FROM node:18-alpine AS builder

WORKDIR /app

# Copy dependencies
COPY package*.json ./
RUN npm ci

# Copy source
COPY . .

# Build TypeScript
RUN npm run build

# Production stage
FROM node:18-alpine

WORKDIR /app

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Copy from builder
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/logs ./logs

# Set environment
ENV NODE_ENV=production
ENV PORT=3050

# Non-root user
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001
USER nodejs

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3050/api/health', (r) => {if (r.statusCode !== 200) throw new Error(r.statusCode)})"

EXPOSE 3050

# Use dumb-init to handle signals
ENTRYPOINT ["dumb-init", "--"]

# Start application
CMD ["node", "dist/server.js"]
```

### Docker Compose

```yaml
# docker-compose.yml
version: '3.8'

services:
  postgres:
    image: postgres:15-alpine
    container_name: chatbot-db
    environment:
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
      POSTGRES_DB: ${DB_NAME}
    volumes:
      - postgres_data:/var/lib/postgresql/data
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER}"]
      interval: 10s
      timeout: 5s
      retries: 5

  api:
    build: .
    container_name: chatbot-api
    environment:
      DATABASE_URL: postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}
      NODE_ENV: production
      PORT: 3050
      OPENAI_API_KEY: ${OPENAI_API_KEY}
      LOG_LEVEL: info
    ports:
      - "3050:3050"
    depends_on:
      postgres:
        condition: service_healthy
    restart: unless-stopped
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

  # Optional: nginx reverse proxy
  nginx:
    image: nginx:alpine
    container_name: chatbot-nginx
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf:ro
      - ./ssl:/etc/nginx/ssl:ro
    depends_on:
      - api
    restart: unless-stopped

volumes:
  postgres_data:
```

### nginx Configuration

```nginx
# nginx.conf
upstream api {
  server api:3050;
}

server {
  listen 80;
  server_name example.com;

  # Redirect to HTTPS
  return 301 https://$server_name$request_uri;
}

server {
  listen 443 ssl http2;
  server_name example.com;

  ssl_certificate /etc/nginx/ssl/cert.pem;
  ssl_certificate_key /etc/nginx/ssl/key.pem;

  # Security headers
  add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;
  add_header X-Content-Type-Options "nosniff" always;
  add_header X-Frame-Options "SAMEORIGIN" always;
  add_header X-XSS-Protection "1; mode=block" always;

  # Rate limiting
  limit_req_zone $binary_remote_addr zone=api_limit:10m rate=100r/s;
  limit_req zone=api_limit burst=200 nodelay;

  # API proxy
  location /api/ {
    proxy_pass http://api;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    
    # SSE support
    proxy_buffering off;
    proxy_cache off;
    proxy_http_version 1.1;
    
    # Timeouts
    proxy_connect_timeout 60s;
    proxy_send_timeout 60s;
    proxy_read_timeout 60s;
  }

  # Static files
  location / {
    root /usr/share/nginx/html;
    try_files $uri $uri/ /index.html;
  }
}
```

---

## ☁️ Cloud Deployment

### AWS Deployment

#### ECS Fargate Configuration

```json
{
  "family": "chatbot-api",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "512",
  "memory": "1024",
  "containerDefinitions": [
    {
      "name": "api",
      "image": "MY_REGISTRY/chatbot-api:latest",
      "portMappings": [
        {
          "containerPort": 3050,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "LOG_LEVEL",
          "value": "info"
        }
      ],
      "secrets": [
        {
          "name": "DATABASE_URL",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:db-url"
        },
        {
          "name": "OPENAI_API_KEY",
          "valueFrom": "arn:aws:secretsmanager:region:account:secret:openai-key"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/chatbot-api",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      },
      "healthCheck": {
        "command": ["CMD-SHELL", "curl -f http://localhost:3050/api/health || exit 1"],
        "interval": 30,
        "timeout": 5,
        "retries": 3
      }
    }
  ]
}
```

#### RDS Database Setup

```bash
# Create RDS PostgreSQL instance
aws rds create-db-instance \
  --db-instance-identifier chatbot-db \
  --db-instance-class db.t3.medium \
  --engine postgres \
  --master-username postgres \
  --master-user-password $DB_PASSWORD \
  --allocated-storage 20 \
  --storage-type gp3 \
  --enable-cloudwatch-logs-exports postgresql \
  --backup-retention-period 7 \
  --multi-az
```

#### Load Balancer Configuration

```bash
# Create ALB
aws elbv2 create-load-balancer \
  --name chatbot-alb \
  --subnets subnet-1 subnet-2 \
  --security-groups sg-1

# Create target group
aws elbv2 create-target-group \
  --name chatbot-api \
  --protocol HTTP \
  --port 3050 \
  --target-type ip

# Create listener
aws elbv2 create-listener \
  --load-balancer-arn arn:aws:elasticloadbalancing:... \
  --protocol HTTP \
  --port 80 \
  --default-actions Type=forward,TargetGroupArn=arn:aws:elasticloadbalancing:...
```

### Heroku Deployment

```bash
# Login
heroku login

# Create app
heroku create chatbot-api

# Add PostgreSQL
heroku addons:create heroku-postgresql:standard-0

# Set environment variables
heroku config:set OPENAI_API_KEY=sk-...
heroku config:set LOG_LEVEL=info

# Deploy
git push heroku main

# View logs
heroku logs --tail

# Run migrations
heroku run npm run migrate
```

### Vercel (Next.js Frontend Only)

```bash
# Deploy
vercel deploy

# Production
vercel deploy --prod

# Environment variables
vercel env add NEXT_PUBLIC_API_URL
```

---

## 🔐 Environment Configuration

### .env.production

```bash
# Database
DATABASE_URL=postgresql://user:pass@host:5432/dbname
DB_POOL_SIZE=20

# API
NODE_ENV=production
PORT=3050
LOG_LEVEL=info
API_BASE_URL=https://api.example.com

# Security
JWT_SECRET=your-secret-key
CORS_ORIGIN=https://admin.example.com

# OpenAI
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-4o-mini

# Monitoring
SENTRY_DSN=https://...
DATADOG_API_KEY=...

# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...

# Redis (optional)
REDIS_URL=redis://localhost:6379
```

---

## 📊 Database Migrations

### Creating New Migrations

```bash
# Generate migration
npx prisma migrate dev --name add_new_field

# Preview
npx prisma migrate diff --from-schema-datasource prisma/schema.prisma

# Deploy to production
npx prisma migrate deploy
```

### Migration Strategy

```bash
# 1. Backup production database
pg_dump $DATABASE_URL > backup-$(date +%Y%m%d).sql

# 2. Apply migrations locally
npm run migrate:dev

# 3. Test thoroughly
npm run test

# 4. Deploy code
npm run build

# 5. Run migrations in production
npx prisma migrate deploy

# 6. Verify
SELECT * FROM "_prisma_migrations";
```

---

## 🎯 Monitoring & Observability

### Error Tracking (Sentry)

```typescript
// src/config/sentry.ts
import * as Sentry from "@sentry/node";

export function initSentry(app: Express) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.NODE_ENV,
    tracesSampleRate: 0.1,
    integrations: [
      new Sentry.Integrations.Http({ tracing: true }),
      new Sentry.Integrations.Express({ request: true, serverName: true }),
      new Sentry.Integrations.OnUncaughtException(),
      new Sentry.Integrations.OnUnhandledRejection()
    ]
  });

  app.use(Sentry.Handlers.requestHandler());
  app.use(Sentry.Handlers.errorHandler());
}
```

### Application Metrics

```typescript
// src/utils/metrics.ts
import { StatsD } from 'node-dogstatsd';

const statsd = new StatsD();

export const metrics = {
  apiRequest: (endpoint: string, statusCode: number, duration: number) => {
    statsd.increment('api.requests', 1, [`endpoint:${endpoint}`, `status:${statusCode}`]);
    statsd.histogram('api.duration', duration, [`endpoint:${endpoint}`]);
  },

  databaseQuery: (query: string, duration: number) => {
    statsd.histogram('db.query.duration', duration, [`query:${query}`]);
  },

  leadExtracted: () => {
    statsd.increment('leads.extracted', 1);
  }
};
```

### Log Aggregation

```typescript
// src/utils/logger.ts
import { createLogger, format, transports } from 'winston';
import WinstonCloudWatch from 'winston-cloudwatch';

const logger = createLogger({
  format: format.combine(
    format.timestamp(),
    format.errors({ stack: true }),
    format.json()
  ),
  transports: [
    new transports.Console({
      format: format.simple()
    }),
    new WinstonCloudWatch({
      logGroupName: '/chatbot/api',
      logStreamName: `${new Date().toISOString().split('T')[0]}`,
      awsAccessKeyId: process.env.AWS_ACCESS_KEY_ID,
      awsSecretKey: process.env.AWS_SECRET_ACCESS_KEY,
      awsRegion: process.env.AWS_REGION
    })
  ]
});

export default logger;
```

### Health Checks

```typescript
// src/routes/health.ts
app.get('/api/health', async (req, res) => {
  const health = {
    status: 'UP',
    timestamp: new Date(),
    checks: {
      database: 'UP',
      redis: 'UP',
      openai: 'UP'
    }
  };

  try {
    // Check database
    await prisma.$queryRaw`SELECT 1`;
    
    // Check external services
    const openaiCheck = await fetch('https://api.openai.com/v1/models', {
      headers: { 'Authorization': `Bearer ${process.env.OPENAI_API_KEY}` }
    });
    
    if (!openaiCheck.ok) health.checks.openai = 'DOWN';
    
    health.status = Object.values(health.checks).every(s => s === 'UP') 
      ? 'UP' 
      : 'DEGRADED';
      
    res.status(health.status === 'UP' ? 200 : 503).json(health);
  } catch (error) {
    res.status(503).json({
      status: 'DOWN',
      error: error.message
    });
  }
});
```

---

## 🔄 CI/CD Pipeline

### GitHub Actions

```yaml
# .github/workflows/deploy.yml
name: Deploy

on:
  push:
    branches: [main]

jobs:
  build-and-deploy:
    runs-on: ubuntu-latest
    
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v3
      
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
          cache: 'npm'

      - run: npm ci
      
      - run: npm run lint
      
      - run: npm run build
      
      - run: npm test
      
      - name: Build Docker image
        run: |
          docker build -t my-registry/chatbot-api:${{ github.sha }} .
          docker tag my-registry/chatbot-api:${{ github.sha }} my-registry/chatbot-api:latest

      - name: Push to registry
        run: |
          docker login -u ${{ secrets.DOCKER_USERNAME }} -p ${{ secrets.DOCKER_PASSWORD }}
          docker push my-registry/chatbot-api:${{ github.sha }}
          docker push my-registry/chatbot-api:latest

      - name: Deploy to AWS
        env:
          AWS_ACCESS_KEY_ID: ${{ secrets.AWS_ACCESS_KEY_ID }}
          AWS_SECRET_ACCESS_KEY: ${{ secrets.AWS_SECRET_ACCESS_KEY }}
        run: |
          aws ecs update-service \
            --cluster chatbot-cluster \
            --service chatbot-api \
            --force-new-deployment
```

---

## 📈 Scaling Strategy

### Horizontal Scaling

```yaml
# docker-compose.scale.yml
version: '3.8'

services:
  api:
    build: .
    deploy:
      replicas: 3
    ports:
      - "3050-3052:3050"
    environment:
      NODE_ENV: production
```

### Auto-scaling on AWS ECS

```bash
# Create scaling target
aws application-autoscaling register-scalable-target \
  --service-namespace ecs \
  --resource-id service/chatbot-cluster/chatbot-api \
  --scalable-dimension ecs:service:DesiredCount \
  --min-capacity 2 \
  --max-capacity 10

# CPU-based scaling
aws application-autoscaling put-scaling-policy \
  --policy-name chatbot-cpu-scaling \
  --service-namespace ecs \
  --resource-id service/chatbot-cluster/chatbot-api \
  --scalable-dimension ecs:service:DesiredCount \
  --policy-type TargetTrackingScaling \
  --target-tracking-scaling-policy-configuration \
    TargetValue=70.0,PredefinedMetricSpecification='{PredefinedMetricType=ECSServiceAverageCPUUtilization}'
```

---

## 🔄 Backup & Disaster Recovery

### Database Backup

```bash
# Daily backup
0 2 * * * pg_dump $DATABASE_URL | gzip > /backups/db-$(date +\%Y\%m\%d).sql.gz

# Store in S3
aws s3 cp /backups/db-$(date +%Y%m%d).sql.gz s3://chatbot-backups/

# Point-in-time recovery
pg_restore -d recovery_db /backups/db-20231015.sql.gz
```

### Disaster Recovery Plan

```markdown
## Recovery Procedure

### Database Loss
1. Stop all services
2. Get latest backup from S3
3. Restore to new database
4. Update connection string
5. Restart services
6. Verify data integrity

### Service Failure
1. Check logs for errors
2. Restart container
3. If persistent, rollback to previous version
4. Investigate root cause

### Data Corruption
1. Stop writes to database
2. Restore from backup before corruption
3. Replay logs if available
4. Verify data integrity
5. Resume operations
```

---

## 🚀 Deployment Checklist

**Pre-Deployment:**
- [ ] All tests passing
- [ ] Code reviewed
- [ ] Migrations tested
- [ ] Backup created
- [ ] Deployment plan documented

**During Deployment:**
- [ ] Monitor logs
- [ ] Check error rates
- [ ] Monitor response times
- [ ] Verify data integrity
- [ ] Test key workflows

**Post-Deployment:**
- [ ] Smoke tests pass
- [ ] Monitor for 1 hour
- [ ] Verify metrics
- [ ] User acceptance testing
- [ ] Document lessons learned

---

## 📞 Runbooks

### Service Not Responding

```bash
# 1. Check status
curl http://localhost:3050/api/health

# 2. Check logs
docker logs chatbot-api

# 3. Check database connection
psql $DATABASE_URL -c "SELECT 1"

# 4. Restart service
docker restart chatbot-api

# 5. Check memory usage
docker stats chatbot-api
```

### High Database Load

```bash
# 1. Check slow queries
SELECT * FROM pg_stat_statements ORDER BY mean_time DESC LIMIT 10;

# 2. Analyze query plans
EXPLAIN ANALYZE SELECT ...;

# 3. Check index usage
SELECT * FROM pg_stat_user_indexes;

# 4. Increase connection pool
# Update DB_POOL_SIZE environment variable

# 5. Scale database if needed
```

### Memory Leak

```bash
# 1. Check heap usage
curl http://localhost:3050/api/debug/heap

# 2. Generate heap dump
node --inspect server.js

# 3. Analyze with Chrome DevTools

# 4. Check for circular references

# 5. Restart service if necessary
```

---

## 📚 Related Documentation

- [Chatlogs API Docs](./CHATLOGS-API.md)
- [Admin Panel Guide](./ADMIN-PANEL-GUIDE.md)
- [Database Queries](./DATABASE-QUERIES.md)
- [Testing Guide](./ADMIN-TESTING-GUIDE.md)

