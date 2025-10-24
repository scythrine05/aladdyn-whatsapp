# Chat API with Authentication & Rate Limiting 🔐

## Overview

The updated chat API now includes:
- **Genie Details Retrieval** - Get genie info with user details
- **Authentication Check** - Verify if user is authenticated
- **Rate Limiting** - Enforce 10 message limit for unauthenticated users
- **Professional Response Handling** - Clear login prompts when limit exceeded

---

## Architecture

```
Chat Request
    ↓
Validate Input (geniId, query)
    ↓
Fetch Genie Details (with User Info)
    ↓
Check isAuthenticated Status
    ↓
If NOT Authenticated:
    ├─ Count total messages
    ├─ Check if >= 10 messages
    ├─ If yes → Return login prompt
    └─ If no → Continue
    ↓
Find/Create Conversation
    ↓
Vector Search
    ↓
Stream Response (SSE)
    ↓
Extract Lead Data
    ↓
Save to Database (Background)
```

---

## API Endpoint

### POST /api/agent/chat

**Purpose:** Chat with AI using RAG with authentication and rate limiting

---

## Request Body

```json
{
  "geniId": "geni-abc123xyz",
  "query": "Tell me about your services",
  "limit": 3,
  "conversationId": "conv-optional-id",
  "userId": "user-optional-id"
}
```

**Parameters:**
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| `geniId` | string | ✅ Yes | Unique genie/bot identifier |
| `query` | string | ✅ Yes | User's question/message |
| `limit` | number | ❌ No | Search result limit (default: 3) |
| `conversationId` | string | ❌ No | Existing conversation ID for context |
| `userId` | string | ❌ No | User identifier |

---

## Step-by-Step Flow

### Step 1: Genie Details Retrieval

**What Happens:**
- Fetch genie by `geniId`
- If genie has `userId`, fetch user details
- Extract authentication status from `emailVerified` field

**Database Queries:**
```typescript
// Query 1: Get Genie
const genie = await prisma.genie.findUnique({
  where: { id: geniId }
});

// Query 2: Get User (if genie.userId exists)
const user = await prisma.user.findUnique({
  where: { id: genie.userId },
  select: {
    id: true,
    email: true,
    name: true,
    emailVerified: true  // Use this for isAuthenticated
  }
});
```

**Response in Metadata:**
```json
{
  "genie": {
    "id": "geni-abc123xyz",
    "name": "Customer Support Bot",
    "type": "normal",
    "status": "active"
  },
  "user": {
    "id": "user-123",
    "email": "owner@company.com",
    "name": "John Doe"
  },
  "isAuthenticated": true
}
```

---

### Step 2: Authentication & Rate Limiting Check

**For Unauthenticated Users (emailVerified = false):**

```typescript
// Count messages in all conversations for this genie
const messageCount = await prisma.message.count({
  where: {
    conversation: {
      geniId: geniId
    }
  }
});

// Check if exceeded limit
if (messageCount >= 10) {
  // Send login prompt instead of processing
  return {
    success: true,
    response: "🔐 Please login to continue using this chatbot. You have reached the maximum limit of 10 messages for anonymous users. Sign up now to unlock unlimited conversations!",
    requiresLogin: true
  };
}
```

**Response When Limit Exceeded:**
```json
{
  "success": true,
  "response": "🔐 Please login to continue using this chatbot. You have reached the maximum limit of 10 messages for anonymous users. Sign up now to unlock unlimited conversations!",
  "sources": [],
  "visitorId": "visitor-hash",
  "sessionId": "session-hash",
  "conversationId": null,
  "requiresLogin": true
}
```

**For Authenticated Users (emailVerified = true):**
- ✅ No message limit
- ✅ Proceed with normal chat

---

### Step 3: Conversation Management

**If New Chat:**
```typescript
const conversationId = await findOrCreateConversation(
  userId,
  visitorId,
  sessionId,
  geniId,
  query  // First message
);
```

**If Continuing Chat:**
```typescript
const history = await getConversationHistory(conversationId, 5);
// Use last 5 messages for context
```

---

### Step 4: Response Streaming

**Metadata Event (sent first):**
```json
{
  "type": "metadata",
  "userId": "visit-hash",
  "sessionId": "session-hash",
  "conversationId": "conv-123",
  "isAuthenticated": true,
  "sources": [
    {
      "text": "We specialize in e-commerce solutions...",
      "score": 0.95,
      "chunkIndex": 0
    }
  ],
  "genie": {
    "id": "geni-abc123xyz",
    "name": "Support Bot",
    "type": "normal",
    "status": "active"
  },
  "user": {
    "id": "user-123",
    "email": "owner@company.com",
    "name": "John Doe"
  }
}
```

**Content Events (streamed):**
```json
{
  "type": "content",
  "content": "Hello! We provide..."
}
```

**Lead Data Event:**
```json
{
  "type": "lead",
  "lead": {
    "name": "Jane Smith",
    "email": "jane@example.com",
    "phone": "+919876543210",
    "requirement": "E-commerce website",
    "purpose": null,
    "company": null,
    "budget": null
  }
}
```

**Completion Event:**
```json
{
  "type": "done",
  "isAuthenticated": true,
  "messageCountRemaining": null
}
```

---

## Response Examples

### Example 1: Authenticated User - Successful Response

**Request:**
```bash
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-abc123",
    "query": "What services do you offer?",
    "limit": 5
  }'
```

**Response (SSE Stream):**
```
data: {"type":"metadata","userId":"visit-123","sessionId":"sess-456","conversationId":"conv-789","isAuthenticated":true,"genie":{"id":"geni-abc123","name":"Support Bot","type":"normal","status":"active"},"user":{"id":"user-123","email":"support@company.com","name":"Support Team"}}

data: {"type":"content","content":"We offer comprehensive"}

data: {"type":"content","content":" web development services"}

data: {"type":"lead","lead":{"name":"John Doe","email":"john@example.com","phone":"+919876543210"}}

data: {"type":"done","isAuthenticated":true,"messageCountRemaining":null}
```

---

### Example 2: Unauthenticated User - Limit Exceeded

**Request:**
```bash
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-xyz789",
    "query": "Another question?",
    "limit": 3
  }'
```

**Response (Limit Exceeded):**
```json
{
  "success": true,
  "response": "🔐 Please login to continue using this chatbot. You have reached the maximum limit of 10 messages for anonymous users. Sign up now to unlock unlimited conversations!",
  "sources": [],
  "visitorId": "visitor-abc",
  "sessionId": "session-def",
  "conversationId": null,
  "requiresLogin": true
}
```

---

### Example 3: Unauthenticated User - Under Limit

**Request:**
```bash
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-xyz789",
    "query": "Tell me more",
    "limit": 3
  }'
```

**Response:**
```
data: {"type":"metadata","userId":"visit-789","sessionId":"sess-012","conversationId":"conv-345","isAuthenticated":false,"genie":{"id":"geni-xyz789","name":"Public Bot","type":"normal","status":"active"},"user":null,"messageCountRemaining":9}

data: {"type":"content","content":"Here's the information..."}

data: {"type":"done","isAuthenticated":false,"messageCountRemaining":8}
```

---

## Error Responses

### Genie Not Found
```json
{
  "success": false,
  "error": "Genie not found",
  "status": 404
}
```

### Missing Required Fields
```json
{
  "success": false,
  "error": "geniId and query are required"
}
```

### Server Error
```json
{
  "success": false,
  "error": "Failed to generate response",
  "message": "Connection error"
}
```

---

## Database Schema Relationships

### User Table
```prisma
model User {
  id                String    @id @default(uuid())
  email             String    @unique
  name              String
  emailVerified     Boolean   @default(false)  // Used for isAuthenticated
  isAuthenticated   Boolean   @default(false)  // Legacy field
  
  // Relations
  genies            Genie[]
  
  @@map("users")
}
```

### Genie Table
```prisma
model Genie {
  id                String    @id @default(uuid())
  name              String?
  type              String    @default("onboarding")
  status            String    @default("inactive")
  userId            String?   // Owner
  user              User?     @relation(fields: [userId], references: [id])
  
  @@map("genies")
}
```

### Conversation Table
```prisma
model Conversation {
  id                String    @id @default(cuid())
  geniId            String    // Chat bot ID
  userId            String    // Visitor ID
  messages          Message[]
  
  @@map("conversations")
}
```

### Message Table
```prisma
model Message {
  id                String    @id @default(cuid())
  conversationId    String
  role              String    // 'user' or 'assistant'
  content           String    @db.Text
  conversation      Conversation @relation(...)
  
  @@map("messages")
}
```

---

## Rate Limiting Logic

```typescript
// Unauthenticated User Flow:
if (!isAuthenticated) {
  // Count messages
  const messageCount = await prisma.message.count({
    where: { conversation: { geniId } }
  });
  
  // Check limit
  if (messageCount >= 10) {
    // Send login prompt
    res.json({
      response: "🔐 Please login...",
      requiresLogin: true
    });
    return;
  }
  
  // Allow message
  messageCountRemaining = 10 - messageCount - 1;
}

// Authenticated User Flow:
if (isAuthenticated) {
  // No limit
  // Process normally
  messageCountRemaining = null;
}
```

---

## Best Practices

### For Frontend Integration

1. **Check Authentication Status:**
```javascript
if (response.isAuthenticated === false && response.messageCountRemaining !== null) {
  console.log(`Messages remaining: ${response.messageCountRemaining}`);
}
```

2. **Handle Login Requirement:**
```javascript
if (response.requiresLogin) {
  // Redirect to login/signup
  window.location.href = '/login';
}
```

3. **Display Genie & User Info:**
```javascript
if (response.genie) {
  console.log(`Chat with: ${response.genie.name}`);
}
if (response.user) {
  console.log(`Owner: ${response.user.name}`);
}
```

4. **Track Message Count:**
```javascript
let remainingMessages = response.metadata.messageCountRemaining;
// Update UI with remaining messages
```

---

## Testing

### Test 1: Authenticated User
```bash
# User with emailVerified = true
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-test-001",
    "query": "Tell me about your services"
  }'

# Expected: Normal response with no message limit
```

### Test 2: Unauthenticated - Under Limit
```bash
# User with emailVerified = false, < 10 messages
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-test-002",
    "query": "First question"
  }'

# Expected: Response with messageCountRemaining shown
```

### Test 3: Unauthenticated - Limit Exceeded
```bash
# User with emailVerified = false, >= 10 messages
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "geniId": "geni-test-003",
    "query": "Another question"
  }'

# Expected: Login prompt instead of answer
```

---

## Summary

✅ **Authentication Check** - Verifies user via `emailVerified` field  
✅ **Rate Limiting** - Enforces 10-message limit for unauthenticated users  
✅ **Genie Details** - Includes bot info in response  
✅ **User Info** - Shows owner details for authenticated genies  
✅ **Professional Response** - Clear login prompts when limit exceeded  
✅ **Message Tracking** - Shows remaining messages for unauthenticated users  

🚀 **Production Ready!**
