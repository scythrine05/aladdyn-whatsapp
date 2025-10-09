# Express.js + Prisma + PostgreSQL

A comprehensive, production-ready Express.js application with database management, monitoring, and development tools.

## ✨ Features

### 🔐 Security
- **Rate Limiting**: In-memory rate limiting with multiple tiers
- **Security Headers**: Helmet, CORS, and comprehensive security middleware
- **Input Validation**: Zod-based validation for all inputs

### 🗄️ Database
- **PostgreSQL**: Robust relational database with Prisma ORM
- **Database Migrations**: Automated schema management
- **Connection Pooling**: Optimized database connections

### 📊 Monitoring & Observability
- **Structured Logging**: Winston with multiple transports and log levels
- **Metrics**: Prometheus metrics for monitoring and alerting
- **Error Tracking**: Sentry integration for production error monitoring
- **Health Checks**: Comprehensive health monitoring endpoints
- **Audit Logging**: Complete audit trail for user actions

### 🛠️ Development & Quality
- **TypeScript**: Full type safety and better developer experience
- **Code Quality**: ESLint + Prettier for consistent code style
- **Testing**: Jest with unit and integration tests
- **Pre-commit Hooks**: Husky + lint-staged for quality gates
- **API Documentation**: Swagger/OpenAPI with interactive docs

### 🚀 Production Ready
- **Docker Support**: Complete containerization with docker-compose
- **Environment Validation**: Zod-based environment variable validation
- **Graceful Shutdown**: Proper cleanup and resource management
- **Modular Architecture**: Clean separation of concerns
- **Comprehensive Error Handling**: Consistent error responses

## Prerequisites

- Bun (latest version)
- PostgreSQL database

## Setup

1. **Clone and install dependencies:**
   ```bash
   bun install
   ```

2. **Set up environment variables:**
   ```bash
   cp env.example .env
   ```
   
   Update the `.env` file with your actual values:
   - `DATABASE_URL`: Your PostgreSQL connection string
   - `SENTRY_DSN`: For error tracking (optional)

3. **Set up the database:**
   ```bash
   # Generate Prisma client
   bun run db:generate
   
   # Push schema to database
   bun run db:push
   
   # Seed the database with initial data
   bun run db:seed
   ```

4. **Start the development server:**
   ```bash
   bun run dev
   ```

## API Endpoints

### Application
- `GET /` - Home page with health status
- `GET /api/health` - Health check
- `GET /api/docs` - API documentation
- `GET /api/scrape` - Web scraping service
- `GET /api/agent` - AI agent service

## Project Structure

```
├── src/
│   ├── server.ts          # Express server
│   ├── routes/            # API routes
│   ├── controllers/       # Route controllers
│   ├── services/          # Business logic services
│   ├── middleware/        # Express middleware
│   └── utils/             # Utility functions
├── prisma/
│   └── schema.prisma      # Database schema
├── package.json
└── README.md
```

## Development

- **Start dev server**: `npm run dev`
- **Generate Prisma client**: `npm run db:generate`
- **Push schema changes**: `npm run db:push`
- **Create migration**: `npm run db:migrate`
- **Seed database**: `npm run db:seed`

## Security Features

- CORS configuration
- Helmet security headers
- Input validation with Zod
- Rate limiting
- Request logging

## Licensess

MIT

