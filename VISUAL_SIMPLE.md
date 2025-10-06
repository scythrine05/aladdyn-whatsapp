# Visual Guide - Simplified Architecture

## 🏗️ System Overview

```
┌─────────────────────────────────────────────────────────────┐
│                         CLIENT                              │
│              (Web App / Mobile / API Consumer)              │
└────────────────────────┬────────────────────────────────────┘
                         │
                         │ HTTP/HTTPS
                         │
                         ▼
┌─────────────────────────────────────────────────────────────┐
│           EXPRESS.JS SERVER (Port 3050)                     │
│                 Lightweight Proxy                           │
│                                                             │
│  ┌───────────────────────────────────────────────────────┐ │
│  │              MIDDLEWARE                               │ │
│  │  • Rate Limiting  • CORS  • Logging  • Auth          │ │
│  └───────────────────────────────────────────────────────┘ │
│                         │                                   │
│  ┌───────────────────────────────────────────────────────┐ │
│  │              ROUTES (3 endpoints)                     │ │
│  │  POST   /api/agent/store                             │ │
│  │  POST   /api/agent/chat                              │ │
│  │  DELETE /api/agent/documents/:userId                 │ │
│  └───────────────────────────────────────────────────────┘ │
│                         │                                   │
│  ┌───────────────────────────────────────────────────────┐ │
│  │         simpleAgentController                         │ │
│  │  • Validate requests                                  │ │
│  │  • Proxy to vector service                           │ │
│  │  • Stream AI responses                               │ │
│  └───────────────────────────────────────────────────────┘ │
│                         │                                   │
│  ┌───────────────────────────────────────────────────────┐ │
│  │         vectorServiceClient                           │ │
│  │  • HTTP client (axios)                               │ │
│  │  • Simple request/response                           │ │
│  └───────────────────────────────────────────────────────┘ │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          │ HTTP Requests
                          │
        ┌─────────────────┼─────────────────┐
        │                 │                 │
        ▼                 ▼                 ▼
┌──────────────┐  ┌──────────────┐  ┌──────────────┐
│Vector Service│  │Vector Service│  │   OpenAI     │
│   (Store)    │  │  (Search)    │  │ (Streaming)  │
│              │  │              │  │              │
│ POST /docs   │  │ POST /search │  │  Chat API    │
└──────────────┘  └──────────────┘  └──────────────┘
```

## 🔄 Request Flows

### 1. Store Documents Flow

```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     │ POST /api/agent/store
     │ { userId, urls }
     ▼
┌────────────────────┐
│  Rate Limiter      │ ← Check limits
└────────┬───────────┘
         │
         ▼
┌────────────────────┐
│  Request Logger    │ ← Log request
└────────┬───────────┘
         │
         ▼
┌─────────────────────────────┐
│ simpleAgentController       │
│ .storeWebsiteData()         │
│                             │
│ 1. Validate: userId, urls   │
│ 2. Check types              │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│ vectorServiceClient         │
│ .storeDocuments()           │
│                             │
│ HTTP POST to:               │
│ http://localhost:3000       │
│ /api/documents              │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│    Vector Service           │
│                             │
│ • Scrape URLs               │
│ • Generate embeddings       │
│ • Store in vector DB        │
└────────┬────────────────────┘
         │
         │ Response
         ▼
┌─────────────────────────────┐
│ { success, documentsStored }│
└────────┬────────────────────┘
         │
         ▼
    ┌─────────┐
    │ Client  │ ← Return result
    └─────────┘
```

### 2. Chat Flow (RAG with Streaming)

```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     │ POST /api/agent/chat
     │ { userId, query, limit }
     ▼
┌────────────────────┐
│  Middleware        │
└────────┬───────────┘
         │
         ▼
┌─────────────────────────────────────┐
│ simpleAgentController.chat()        │
│                                     │
│ Step 1: Validate input              │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│ vectorServiceClient.search()        │
│                                     │
│ POST /api/search                    │
│ { userId, query, limit: 3 }         │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│ Vector Service Returns:             │
│ {                                   │
│   results: [                        │
│     { text, score, chunkIndex },    │
│     { text, score, chunkIndex },    │
│     { text, score, chunkIndex }     │
│   ]                                 │
│ }                                   │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│ Step 2: Combine context             │
│                                     │
│ context = results                   │
│   .map(r => r.text)                 │
│   .join('\n\n')                     │
└────────┬────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────┐
│ Step 3: OpenAI Streaming            │
│                                     │
│ openai.chat.completions.create({    │
│   model: 'gpt-4o-mini',             │
│   messages: [                       │
│     { system: context },            │
│     { user: query }                 │
│   ],                                │
│   stream: true                      │
│ })                                  │
└────────┬────────────────────────────┘
         │
         │ Stream chunks
         ▼
┌─────────────────────────────────────┐
│ Step 4: Stream to Client (SSE)      │
│                                     │
│ data: {"type":"metadata",sources}   │
│                                     │
│ data: {"type":"content","Machine    │
│ data: {"type":"content"," learning  │
│ data: {"type":"content"," is..."}   │
│ ...                                 │
│ data: {"type":"done"}               │
└────────┬────────────────────────────┘
         │
         ▼
    ┌─────────┐
    │ Client  │ ← Receives stream
    └─────────┘
```

### 3. Delete Flow

```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     │ DELETE /api/agent/documents/user123
     ▼
┌────────────────────┐
│  Middleware        │
└────────┬───────────┘
         │
         ▼
┌─────────────────────────────┐
│ simpleAgentController       │
│ .deleteDocuments()          │
│                             │
│ 1. Extract userId from path │
│ 2. Validate userId          │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│ vectorServiceClient         │
│ .deleteDocuments(userId)    │
│                             │
│ HTTP DELETE to:             │
│ http://localhost:3000       │
│ /api/documents/user123      │
└────────┬────────────────────┘
         │
         ▼
┌─────────────────────────────┐
│    Vector Service           │
│                             │
│ • Delete all user docs      │
│ • Clean up vectors          │
└────────┬────────────────────┘
         │
         │ Response
         ▼
┌─────────────────────────────┐
│ { success, message, userId }│
└────────┬────────────────────┘
         │
         ▼
    ┌─────────┐
    │ Client  │ ← Return result
    └─────────┘
```

## 📦 Component Breakdown

### Express Server (Main)
```
┌─────────────────────────────────────┐
│         server.ts                   │
│                                     │
│  • Initialize Express               │
│  • Setup middleware                 │
│  • Mount routes                     │
│  • Error handling                   │
│  • Start server                     │
└─────────────────────────────────────┘
```

### Routes Layer
```
┌─────────────────────────────────────┐
│      agent-simple.ts                │
│                                     │
│  router.post('/store', ...)         │
│  router.post('/chat', ...)          │
│  router.delete('/documents/:id')    │
│                                     │
│  ← Just routing, no logic           │
└─────────────────────────────────────┘
```

### Controller Layer
```
┌─────────────────────────────────────┐
│   simpleAgentController.ts          │
│                                     │
│  storeWebsiteData()                 │
│    • Validate                       │
│    • Call vectorServiceClient       │
│    • Return response                │
│                                     │
│  chat()                             │
│    • Validate                       │
│    • Search vectors                 │
│    • Stream OpenAI response         │
│                                     │
│  deleteDocuments()                  │
│    • Validate                       │
│    • Call vectorServiceClient       │
│    • Return response                │
└─────────────────────────────────────┘
```

### Service Layer
```
┌─────────────────────────────────────┐
│    vectorServiceClient.ts           │
│                                     │
│  HTTP Client (axios)                │
│                                     │
│  storeDocuments(userId, urls)       │
│    POST /api/documents              │
│                                     │
│  search(userId, query, limit)       │
│    POST /api/search                 │
│                                     │
│  deleteDocuments(userId)            │
│    DELETE /api/documents/:id        │
│                                     │
│  healthCheck()                      │
│    GET /health                      │
└─────────────────────────────────────┘
```

## 📊 Data Flow Diagram

### Store Documents Data
```
Client Input:
{
  "userId": "user123",
  "urls": ["https://example.com"]
}
        ↓
Express validates
        ↓
Proxy to Vector Service:
{
  "userId": "user123",
  "urls": ["https://example.com"]
}
        ↓
Vector Service processes
        ↓
Response:
{
  "success": true,
  "userId": "user123",
  "documentsStored": 1
}
        ↓
Return to Client
```

### Chat Data Flow
```
Client Input:
{
  "userId": "user123",
  "query": "What is ML?",
  "limit": 3
}
        ↓
Express validates
        ↓
Search Vector Service:
{
  "userId": "user123",
  "query": "What is ML?",
  "limit": 3
}
        ↓
Get Results:
[
  { text: "ML is...", score: 0.9 },
  { text: "Uses algorithms...", score: 0.8 },
  { text: "Learns from data...", score: 0.7 }
]
        ↓
Combine as context:
"ML is... Uses algorithms... Learns from data..."
        ↓
OpenAI Streaming:
System: "Answer based on: [context]"
User: "What is ML?"
        ↓
Stream Response:
"Machine" → " learning" → " is" → "..."
        ↓
Client receives stream in real-time
```

## 🔀 Comparison: Before vs After

### Before (Complex)
```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     ▼
┌─────────────────┐
│  Express        │
│  ├─ Scraper     │ ← Complex
│  ├─ Embeddings  │ ← Heavy
│  ├─ Vector DB   │ ← Internal
│  ├─ Chunking    │ ← Complex
│  └─ AI Chat     │
└────┬────────────┘
     │
     ▼
┌──────────────────┐
│  AstraDB         │
│  OpenAI          │
│  Puppeteer       │
└──────────────────┘
```

### After (Simple)
```
┌──────────┐
│  Client  │
└────┬─────┘
     │
     ▼
┌─────────────────┐
│  Express        │
│  └─ Proxy       │ ← Simple!
└────┬────────────┘
     │
     ├──→ Vector Service (Store/Search)
     └──→ OpenAI (Streaming only)
```

## 📈 Performance & Scale

### Load Distribution
```
┌──────────────────────────┐
│   Express (Lightweight)  │
│   • Proxying: Fast       │
│   • Streaming: Efficient │
│   CPU: Low ░░░░░         │
│   Memory: Low ░░░░       │
└──────────────────────────┘
            │
            ↓
┌──────────────────────────┐
│  Vector Service (Heavy)  │
│   • Scraping             │
│   • Embeddings           │
│   • Vector DB            │
│   CPU: High ████████     │
│   Memory: High ████████  │
└──────────────────────────┘
```

### Scalability
```
Multiple Express Instances (Easy to scale)
    ↓       ↓       ↓
    └───────┼───────┘
            │
    Single Vector Service
    (Handles heavy work)
```

## 🎯 Key Advantages

```
┌────────────────────────────────────┐
│         SIMPLICITY                 │
│  • 3 endpoints only                │
│  • ~200 lines of code              │
│  • No complex services             │
└────────────────────────────────────┘

┌────────────────────────────────────┐
│          SPEED                     │
│  • Just HTTP proxying              │
│  • No heavy processing            │
│  • Fast response times            │
└────────────────────────────────────┘

┌────────────────────────────────────┐
│       MAINTAINABILITY              │
│  • Clear responsibilities          │
│  • Easy to debug                   │
│  • Simple to update                │
└────────────────────────────────────┘

┌────────────────────────────────────┐
│        SCALABILITY                 │
│  • Stateless proxy                 │
│  • Easy horizontal scaling         │
│  • Load balancing ready            │
└────────────────────────────────────┘
```

This visual guide shows the complete simplified architecture! 🚀
