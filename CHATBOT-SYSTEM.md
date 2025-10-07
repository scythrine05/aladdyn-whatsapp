# Complete Chatbot System Documentation

## Overview
A production-ready chatbot system with visitor tracking, conversation management, chat history, and customizable UI styling per bot.

## Features
✅ **Visitor Tracking** - Fingerprint-based visitor identification (visitorId, sessionId, visitId)
✅ **Conversation Management** - Automatic conversation creation and retrieval
✅ **Chat History** - Background storage with pagination support
✅ **Context Awareness** - Last 5 messages included in chat context
✅ **UI Customization** - Per-bot styling (25+ customization parameters)
✅ **Bot Detection** - Automatic detection and filtering of bots
✅ **Geolocation** - MaxMind GeoLite2 for IP-based location
✅ **Streaming Responses** - Server-Sent Events (SSE) for real-time chat
✅ **Background Processing** - Non-blocking message storage

---

## Architecture

### Database Models

#### 1. Conversation
```prisma
model Conversation {
  id            String    @id @default(cuid())
  userId        String
  visitorId     String
  sessionId     String
  geniId        String    // Bot identifier
  title         String?
  createdAt     DateTime  @default(now())
  lastMessageAt DateTime  @default(now())
  messages      Message[]
  
  @@index([userId, visitorId])
  @@index([geniId, visitorId])
  @@index([sessionId])
  @@index([lastMessageAt])
}
```

#### 2. Message
```prisma
model Message {
  id             String       @id @default(cuid())
  conversationId String
  conversation   Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  role           String       // "user" or "assistant"
  content        String       @db.Text
  sources        Json?        // RAG sources
  metadata       Json?        // Model, timestamp, etc.
  createdAt      DateTime     @default(now())
  
  @@index([conversationId, createdAt])
}
```

#### 3. ChatbotCustomization
```prisma
model ChatbotCustomization {
  id                 String   @id @default(cuid())
  geniId             String   @unique
  
  // Header
  headerBg           String   @default("bg-blue-900")
  headerText         String   @default("text-white")
  botName            String   @default("AI Assistant")
  botStatus          String   @default("Online")
  
  // Bubbles
  botBubbleBg        String   @default("bg-blue-50")
  botBubbleText      String   @default("text-blue-900")
  userBubbleBg       String   @default("bg-gradient-to-br from-green-500 to-green-700")
  userBubbleText     String   @default("text-white")
  
  // Background
  bgFrom             String   @default("from-blue-50")
  bgTo               String   @default("to-purple-50")
  
  // Typography
  fontSize           String   @default("text-base")
  fontFamily         String   @default("font-sans")
  
  // Avatars
  botAvatar          String   @default("from-blue-500 to-cyan-500")
  userAvatar         String   @default("from-green-600 to-emerald-600")
  
  // Input
  inputBg            String   @default("bg-white")
  inputBorder        String   @default("border-blue-300")
  inputText          String   @default("text-gray-900")
  inputPlaceholder   String   @default("text-gray-500")
  
  // Buttons
  buttonBg           String   @default("from-green-500 to-green-700")
  buttonText         String   @default("text-white")
  buttonShadow       String   @default("shadow-green-200")
  buttonHover        String   @default("hover:from-green-600 hover:to-green-800")
  
  // Styling
  borderRadius       String   @default("rounded-xl")
  shadow             String   @default("shadow-lg")
  
  // Messages
  welcomeMessage     String   @default("Hi! How can I help you today?")
  
  createdAt          DateTime @default(now())
  updatedAt          DateTime @updatedAt
}
```

---

## API Endpoints

### 1. Initialize Chatbot (First Call)
**Endpoint:** `POST /api/chatbot/init`

**Purpose:** First API call when chatbot loads. Checks if visitor is new or returning.

**Request:**
```json
{
  "userId": "user-123",
  "geniId": "bot-support-001",
  "screen": "1920x1080",
  "language": "en-US"
}
```

**Response (New Visitor):**
```json
{
  "success": true,
  "visitor": {
    "visitorId": "abc123def456...",
    "sessionId": "xyz789uvw012...",
    "isNew": true
  },
  "customization": {
    "headerBg": "bg-blue-900",
    "botName": "Support Bot",
    "welcomeMessage": "Hi! How can I help you today?",
    // ... 20+ more styling fields
  },
  "conversations": []
}
```

**Response (Returning Visitor):**
```json
{
  "success": true,
  "visitor": {
    "visitorId": "abc123def456...",
    "sessionId": "xyz789uvw012...",
    "isNew": false
  },
  "customization": { /* styling */ },
  "conversations": [
    {
      "id": "conv-1",
      "title": "What is machine learning?",
      "messageCount": 6,
      "lastMessageAt": "2025-10-07T10:30:00Z",
      "messages": [
        // Last 20 messages (10 exchanges) per conversation
      ]
    }
    // ... up to 10 most recent conversations
  ]
}
```

---

### 2. Chat with Streaming
**Endpoint:** `POST /api/agent/chat`

**Purpose:** Send a message and receive streaming response. Automatically creates/finds conversation.

**Request:**
```json
{
  "userId": "user-123",
  "geniId": "bot-support-001",
  "query": "What is machine learning?",
  "limit": 5,
  "conversationId": "optional-existing-conversation-id",
  "screen": "1920x1080",
  "language": "en-US"
}
```

**Response (Server-Sent Events):**
```
data: {"type":"metadata","visitorId":"abc...","sessionId":"xyz...","conversationId":"conv-1","sources":[...]}

data: {"type":"content","content":"Machine"}
data: {"type":"content","content":" learning"}
data: {"type":"content","content":" is"}

data: {"type":"done"}
```

**Features:**
- If `conversationId` provided: Retrieves last 5 messages for context
- If no `conversationId`: Creates new conversation automatically
- Messages saved in background (non-blocking)
- Includes RAG sources in metadata

---

### 3. Get Conversations
**Endpoint:** `GET /api/chat-history/conversations`

**Purpose:** Get user's conversations with pagination.

**Query Parameters:**
- `userId` (required)
- `visitorId` (required)
- `geniId` (optional) - Filter by bot
- `limit` (default: 20, max: 100)
- `cursor` (optional) - Conversation ID for pagination

**Response:**
```json
{
  "success": true,
  "conversations": [
    {
      "id": "conv-1",
      "title": "What is machine learning?",
      "messageCount": 8,
      "lastMessageAt": "2025-10-07T10:30:00Z",
      "lastMessage": {
        "content": "Thank you!",
        "role": "user",
        "createdAt": "2025-10-07T10:30:00Z"
      }
    }
  ],
  "pagination": {
    "hasMore": true,
    "nextCursor": "conv-xyz"
  }
}
```

---

### 4. Get Full Conversation
**Endpoint:** `GET /api/chat-history/conversation/:conversationId`

**Purpose:** Get single conversation with all messages (paginated).

**Query Parameters:**
- `limit` (default: 50, max: 100)
- `cursor` (optional) - Message ID for pagination
- `order` (default: 'asc') - 'asc' or 'desc'

**Response:**
```json
{
  "success": true,
  "conversation": {
    "id": "conv-1",
    "title": "What is machine learning?",
    "userId": "user-123",
    "geniId": "bot-001",
    "createdAt": "2025-10-07T10:00:00Z",
    "lastMessageAt": "2025-10-07T10:30:00Z"
  },
  "messages": [
    {
      "id": "msg-1",
      "role": "user",
      "content": "What is machine learning?",
      "createdAt": "2025-10-07T10:00:00Z"
    },
    {
      "id": "msg-2",
      "role": "assistant",
      "content": "Machine learning is...",
      "sources": [...],
      "createdAt": "2025-10-07T10:00:05Z"
    }
  ],
  "pagination": {
    "hasMore": true,
    "nextCursor": "msg-xyz",
    "total": 50
  }
}
```

---

### 5. Create Conversation
**Endpoint:** `POST /api/chat-history/conversation`

**Purpose:** Manually create a new conversation.

**Request:**
```json
{
  "userId": "user-123",
  "geniId": "bot-001",
  "visitorId": "abc123...",
  "sessionId": "xyz789...",
  "title": "My Custom Title"
}
```

**Response:**
```json
{
  "success": true,
  "conversationId": "clxxxx1234567890"
}
```

---

### 6. Delete Conversation
**Endpoint:** `DELETE /api/chat-history/conversation/:conversationId`

**Purpose:** Delete a conversation and all its messages (cascade).

**Response:**
```json
{
  "success": true,
  "message": "Conversation deleted successfully"
}
```

---

### 7. Get Customization
**Endpoint:** `GET /api/chatbot/customization/:geniId`

**Purpose:** Get UI customization settings for a bot.

**Response:**
```json
{
  "success": true,
  "customization": {
    "geniId": "bot-support-001",
    "headerBg": "bg-blue-900",
    "headerText": "text-white",
    "botName": "Support Bot",
    // ... 20+ more styling fields
  }
}
```

---

### 8. Update Customization
**Endpoint:** `PUT /api/chatbot/customization/:geniId`

**Purpose:** Update UI customization settings (upsert).

**Request:**
```json
{
  "headerBg": "bg-purple-900",
  "botName": "AI Assistant Pro",
  "welcomeMessage": "Hello! How can I help you?"
  // ... any customization fields
}
```

**Response:**
```json
{
  "success": true,
  "customization": {
    "geniId": "bot-support-001",
    "headerBg": "bg-purple-900",
    // ... all fields
  }
}
```

---

## Visitor Tracking

### Visitor ID Generation
**Algorithm:**
```typescript
visitorId = SHA256(
  IP (without port) +
  UserAgent +
  Screen Resolution +
  Language +
  Salt (startOfMonth)
)
```

### Session ID Generation
**Algorithm:**
```typescript
sessionId = SHA256(
  visitorId +
  Salt (startOfMonth)
)
```
- **Reset:** Monthly (for MAU tracking)

### Visit ID Generation
**Algorithm:**
```typescript
visitId = SHA256(
  sessionId +
  Salt (startOfHour)
)
```
- **Reset:** Hourly (for page views)

### Bot Detection
Detects and flags bots based on User-Agent patterns:
- Googlebot, Bingbot, Yahoo, Baidu
- Social media crawlers (Facebook, Twitter, LinkedIn)
- SEO tools (Ahrefs, SEMrush, Moz)
- Monitoring services (Pingdom, UptimeRobot)
- 20+ patterns total

---

## Chat History Service

### Background Queue Pattern
```typescript
class BackgroundQueue {
  private queue: Array<() => Promise<void>> = [];
  private processing = false;

  async add(task: () => Promise<void>): Promise<void> {
    this.queue.push(task);
    if (!this.processing) {
      this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    this.processing = true;
    while (this.queue.length > 0) {
      const task = this.queue.shift();
      if (task) {
        try {
          await task();
        } catch (error) {
          logger.error('Background task failed', { error });
        }
      }
    }
    this.processing = false;
  }
}
```

### Key Functions

#### 1. `findOrCreateConversation()`
- Finds recent conversation (within 24h) for same userId+visitorId+sessionId+geniId
- Creates new conversation if none found
- Auto-generates title from first message (max 100 chars)

#### 2. `saveMessages()`
- Synchronous save in transaction
- Saves user message + assistant message
- Updates conversation lastMessageAt timestamp

#### 3. `saveMessagesBackground()`
- Queues message save for background processing
- Non-blocking for chat response
- Logs errors without failing

#### 4. `getConversationHistory()`
- Retrieves messages with pagination
- Cursor-based (message ID)
- Supports ascending/descending order

#### 5. `getUserConversations()`
- Gets user's conversations (default: last 20)
- Includes last message preview
- Supports filtering by geniId

#### 6. `deleteOldConversations()`
- Cleanup job for conversations older than 90 days
- Cascade deletes all messages

---

## Context-Aware Chat

### Last 5 Messages Context
When `conversationId` is provided, the chat controller:

1. Retrieves last 5 messages from conversation
2. Formats them as OpenAI messages array:
```typescript
[
  { role: "user", content: "..." },
  { role: "assistant", content: "..." },
  { role: "user", content: "..." },
  { role: "assistant", content: "..." },
  { role: "user", content: "..." }
]
```
3. Prepends to current chat request
4. Sends to GPT-4o-mini for context-aware response

### Benefits
- Maintains conversation continuity
- Understands references ("it", "that", "the previous point")
- No manual context management needed
- Automatic conversation memory

---

## Customization System

### Default Styling (Tailwind CSS)
```javascript
{
  headerBg: "bg-blue-900",
  headerText: "text-white",
  botName: "AI Assistant",
  botStatus: "Online",
  botBubbleBg: "bg-blue-50",
  botBubbleText: "text-blue-900",
  userBubbleBg: "bg-gradient-to-br from-green-500 to-green-700",
  userBubbleText: "text-white",
  bgFrom: "from-blue-50",
  bgTo: "to-purple-50",
  fontSize: "text-base",
  fontFamily: "font-sans",
  botAvatar: "from-blue-500 to-cyan-500",
  userAvatar: "from-green-600 to-emerald-600",
  inputBg: "bg-white",
  inputBorder: "border-blue-300",
  inputText: "text-gray-900",
  inputPlaceholder: "text-gray-500",
  buttonBg: "from-green-500 to-green-700",
  buttonText: "text-white",
  buttonShadow: "shadow-green-200",
  buttonHover: "hover:from-green-600 hover:to-green-800",
  borderRadius: "rounded-xl",
  shadow: "shadow-lg",
  welcomeMessage: "Hi! How can I help you today?"
}
```

### Per-Bot Customization
- Each `geniId` has unique styling
- Supports white-labeling
- Brand-specific themes
- Custom welcome messages

---

## Implementation Flow

### 1. Chatbot Initialization (Frontend)
```javascript
// When chatbot widget loads
const response = await fetch('/api/chatbot/init', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    userId: 'user-123',
    geniId: 'bot-support-001',
    screen: `${window.screen.width}x${window.screen.height}`,
    language: navigator.language
  })
});

const { visitor, customization, conversations } = await response.json();

// Save visitorId and sessionId for subsequent requests
localStorage.setItem('visitorId', visitor.visitorId);
localStorage.setItem('sessionId', visitor.sessionId);

// Apply customization to UI
applyCustomization(customization);

// Show welcome message or load history
if (visitor.isNew) {
  showWelcomeMessage(customization.welcomeMessage);
} else {
  loadConversations(conversations);
}
```

### 2. Send Chat Message
```javascript
// User sends a message
const response = await fetch('/api/agent/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    userId: 'user-123',
    geniId: 'bot-support-001',
    query: userMessage,
    conversationId: currentConversationId, // Optional
    screen: `${window.screen.width}x${window.screen.height}`,
    language: navigator.language
  })
});

// Handle streaming response
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const chunk = decoder.decode(value);
  const lines = chunk.split('\n');
  
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const data = JSON.parse(line.slice(6));
      
      if (data.type === 'metadata') {
        // Save conversationId for next message
        currentConversationId = data.conversationId;
      } else if (data.type === 'content') {
        // Append to UI
        appendToMessage(data.content);
      } else if (data.type === 'done') {
        // Message complete
        break;
      }
    }
  }
}
```

### 3. Load Conversation History
```javascript
// Load conversations list
const response = await fetch(
  `/api/chat-history/conversations?userId=${userId}&visitorId=${visitorId}&limit=10`
);
const { conversations } = await response.json();

// Load specific conversation
const response = await fetch(
  `/api/chat-history/conversation/${conversationId}?limit=50`
);
const { messages } = await response.json();
```

---

## Production Considerations

### 1. Performance
- **Background Storage:** Non-blocking message saves
- **Cursor Pagination:** Efficient for large datasets
- **Indexes:** Multi-column indexes on userId+visitorId, geniId+visitorId, sessionId
- **Connection Pooling:** Prisma connection pooling enabled

### 2. Scalability
- **Queue System:** Replace BackgroundQueue with Redis Queue (Bull) in production
- **Database:** PostgreSQL with proper indexes
- **Caching:** Add Redis for frequently accessed conversations
- **Rate Limiting:** Built-in per-IP rate limiting

### 3. Security
- **Input Validation:** Zod schemas for all endpoints
- **SQL Injection:** Prisma ORM prevents SQL injection
- **XSS Prevention:** Content sanitization
- **Bot Detection:** Automatic filtering

### 4. Monitoring
- **Logging:** Winston logger with timestamps
- **Metrics:** Conversation counts, message counts, response times
- **Error Tracking:** All errors logged with context
- **Audit Trail:** User actions logged

### 5. Data Retention
- **Conversation Cleanup:** `deleteOldConversations()` removes 90+ day old data
- **GDPR Compliance:** User data deletion endpoint ready
- **Export:** Conversation export available

---

## Testing

### API Testing
Use `chatbot-complete.rest` file with REST Client extension:
```
POST {{baseUrl}}/api/chatbot/init
Content-Type: application/json

{
  "userId": "test-user",
  "geniId": "test-bot",
  "screen": "1920x1080",
  "language": "en-US"
}
```

### Manual Testing Checklist
- [ ] Initialize chatbot (new user)
- [ ] Initialize chatbot (returning user)
- [ ] Send first message (creates conversation)
- [ ] Send follow-up message (uses conversationId)
- [ ] Load conversations list
- [ ] Load specific conversation
- [ ] Update customization
- [ ] Delete conversation
- [ ] Test pagination (conversations)
- [ ] Test pagination (messages)

---

## Future Enhancements

### Phase 1
- [ ] Add conversation search
- [ ] Export conversation to PDF
- [ ] Conversation sharing
- [ ] Message reactions (👍 👎)
- [ ] Typing indicators

### Phase 2
- [ ] Multi-language support
- [ ] Voice input/output
- [ ] Image/file attachments
- [ ] Conversation tags/labels
- [ ] Advanced analytics

### Phase 3
- [ ] Team collaboration (share conversations)
- [ ] AI training from conversations
- [ ] A/B testing for responses
- [ ] Sentiment analysis
- [ ] Auto-categorization

---

## Support

For issues or questions:
1. Check logs: `logs/combined.log` and `logs/error.log`
2. Review this documentation
3. Check API examples in `chatbot-complete.rest`
4. Enable debug logging: Set `LOG_LEVEL=debug` in `.env`

---

## Version History

### v1.0.0 (2025-10-07)
- ✅ Initial release
- ✅ Visitor tracking system
- ✅ Conversation management
- ✅ Chat history with pagination
- ✅ Context-aware chat (last 5 messages)
- ✅ UI customization per bot
- ✅ Background message storage
- ✅ Bot detection
- ✅ Geolocation support
