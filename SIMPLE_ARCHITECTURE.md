# Simple AI Agent API - Architecture

## 🚀 Overview

This is a **simplified proxy-based architecture** where the Express server acts as a lightweight gateway to an external vector database microservice. No internal vector database or scraping - just clean proxy endpoints with AI chat streaming.

## 🏗️ Architecture

```
┌─────────────┐
│   Client    │
└──────┬──────┘
       │
       │ HTTP Requests
       ▼
┌─────────────────────────┐
│  Express Server (3050)  │
│                         │
│  • Rate Limiting        │
│  • Auth (optional)      │
│  • Request Logging      │
│  • Proxy Routes         │
└──────────┬──────────────┘
           │
           │ Proxies to
           ▼
┌─────────────────────────┐         ┌──────────────┐
│ Vector Service (3000)   │────────▶│   OpenAI     │
│                         │         │   API        │
│  • Store documents      │         └──────────────┘
│  • Search vectors       │
│  • RAG pipeline         │
└─────────────────────────┘
```

## 📁 File Structure

```
src/
├── controllers/
│   └── simpleAgentController.ts   # Proxy + AI streaming
├── services/
│   └── vectorServiceClient.ts     # HTTP client for vector service
├── routes/
│   └── agent-simple.ts            # Clean proxy routes
└── server.ts                      # Main server (simplified)

api.rest                           # API examples
```

## 🎯 API Endpoints

### 1. Store Documents
**Proxy to:** `POST http://localhost:3000/api/documents`

```http
POST /api/agent/store
Content-Type: application/json

{
  "userId": "user123",
  "urls": [
    "https://example.com",
    "https://example.com/about"
  ]
}
```

**Response:**
```json
{
  "success": true,
  "userId": "user123",
  "documentsStored": 2
}
```

### 2. Chat with AI (Streaming)
**Uses:** Vector service search + OpenAI streaming

```http
POST /api/agent/chat
Content-Type: application/json

{
  "userId": "user123",
  "query": "What is machine learning?",
  "limit": 3
}
```

**Response:** Server-Sent Events (SSE)
```
data: {"type":"metadata","sources":[...]}

data: {"type":"content","content":"Machine learning is..."}
data: {"type":"content","content":" a branch of..."}
...
data: {"type":"done"}
```

### 3. Delete Documents
**Proxy to:** `DELETE http://localhost:3000/api/documents/:userId`

```http
DELETE /api/agent/documents/user123
```

**Response:**
```json
{
  "success": true,
  "message": "All documents deleted for user",
  "userId": "user123"
}
```

## 🔄 Request Flow

### Store Documents Flow
```
Client
  ↓
POST /api/agent/store
  ↓
simpleAgentController.storeWebsiteData()
  ↓
vectorServiceClient.storeDocuments()
  ↓
HTTP POST to Vector Service
  ↓
Return response to client
```

### Chat Flow (RAG)
```
Client
  ↓
POST /api/agent/chat
  ↓
simpleAgentController.chat()
  ↓
1. vectorServiceClient.search() → Get relevant chunks
  ↓
2. Combine chunks as context
  ↓
3. OpenAI streaming with context
  ↓
4. Stream response to client (SSE)
```

## ⚙️ Configuration

Add to `.env`:

```env
# Server
PORT=3050
NODE_ENV=development

# Vector Service
VECTOR_SERVICE_URL=http://localhost:3000

# OpenAI (for chat streaming)
OPENAI_API_KEY=your-openai-api-key

# Database (for auth, etc.)
DATABASE_URL=postgresql://user:pass@localhost:5432/db
```

## 🚀 Getting Started

### 1. Install Dependencies
```bash
bun install
```

### 2. Setup Environment
```bash
cp .env.example .env
# Edit .env with your values
```

### 3. Start Vector Service
Make sure your vector service is running on `http://localhost:3000`

### 4. Start Server
```bash
bun run dev
```

### 5. Test Endpoints
Use the `api.rest` file with REST Client extension or:

```bash
# Store documents
curl -X POST http://localhost:3050/api/agent/store \
  -H "Content-Type: application/json" \
  -d '{"userId":"user123","urls":["https://example.com"]}'

# Chat
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{"userId":"user123","query":"What is AI?","limit":3}'
```

## 📊 Key Features

### ✅ What This Service Does
- **Proxies** document storage to vector service
- **Searches** vector database via vector service
- **Streams** AI responses with RAG context
- **Rate limits** requests
- **Logs** all operations
- **Handles** errors gracefully

### ❌ What This Service Doesn't Do
- ~~Internal vector database~~ → External service
- ~~Web scraping~~ → Handled by vector service
- ~~Embeddings generation~~ → Handled by vector service
- ~~Chunk management~~ → Handled by vector service

## 🧪 Testing

```bash
# Run tests
bun test

# Watch mode
bun test:watch

# Coverage
bun test:coverage
```

## 📈 Benefits of This Architecture

1. **Simple** - Single responsibility: proxy + streaming
2. **Fast** - No heavy operations, just HTTP calls
3. **Scalable** - Vector service handles heavy lifting
4. **Maintainable** - Clean, focused codebase
5. **Testable** - Easy to mock external service

## 🔍 Code Overview

### vectorServiceClient.ts
Simple HTTP client for vector service:
- `storeDocuments()` - POST to /api/documents
- `search()` - POST to /api/search
- `deleteDocuments()` - DELETE to /api/documents/:userId

### simpleAgentController.ts
Request handlers with AI streaming:
- `storeWebsiteData()` - Proxy to vector service
- `chat()` - Search + OpenAI streaming
- `deleteDocuments()` - Proxy delete request

### agent-simple.ts
Clean routes:
- POST /store
- POST /chat
- DELETE /documents/:userId

## 🐛 Troubleshooting

### Vector service not responding
```bash
# Check if service is running
curl http://localhost:3000/health
```

### Streaming not working
- Check OPENAI_API_KEY is set
- Verify response headers: `Content-Type: text/event-stream`

### Rate limiting issues
- Adjust rate limits in `middleware/rateLimiter.ts`

## 📝 API Examples

See `api.rest` file for complete examples including:
- Store documents
- Chat queries (various)
- Delete operations
- Error cases
- Direct vector service calls (for testing)

## 🎯 Next Steps

1. **Review** the `api.rest` file
2. **Test** all endpoints
3. **Monitor** logs for issues
4. **Customize** rate limits if needed
5. **Add** authentication if required

## 📚 Related Documentation

- Vector Service API docs (on vector service)
- OpenAI Streaming docs
- Server-Sent Events (SSE) guide

---

**Simple, fast, and focused!** 🚀
