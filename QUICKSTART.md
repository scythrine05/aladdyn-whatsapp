# Chatbot System - Quick Start Guide

## 🚀 Setup

### 1. Install Dependencies
```bash
npm install
```

### 2. Setup Database
```bash
# Run migrations
npx prisma migrate dev

# Generate Prisma client
npx prisma generate
```

### 3. Download GeoIP Database
```bash
npm run build-geo
```

### 4. Start Development Server
```bash
npm run dev
```

Server starts at: `http://localhost:3050`

---

## 📝 Basic Usage

### Step 1: Initialize Chatbot
**First call when chatbot widget loads**

```bash
curl -X POST http://localhost:3050/api/chatbot/init \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "geniId": "bot-support",
    "screen": "1920x1080",
    "language": "en-US"
  }'
```

**Save the response:**
- `visitorId` - Use for all future requests
- `sessionId` - Use for all future requests
- `customization` - Apply to your UI
- `conversations` - Display if returning user

---

### Step 2: Send Chat Message

```bash
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "geniId": "bot-support",
    "query": "What is machine learning?",
    "limit": 5,
    "screen": "1920x1080",
    "language": "en-US"
  }'
```

**Response:** Server-Sent Events (SSE) stream
```
data: {"type":"metadata","conversationId":"conv-123",...}
data: {"type":"content","content":"Machine"}
data: {"type":"content","content":" learning"}
data: {"type":"done"}
```

**Save the `conversationId` from metadata for follow-up messages!**

---

### Step 3: Continue Conversation

```bash
curl -X POST http://localhost:3050/api/agent/chat \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user-123",
    "geniId": "bot-support",
    "query": "Can you explain that in simpler terms?",
    "conversationId": "conv-123",
    "limit": 5,
    "screen": "1920x1080",
    "language": "en-US"
  }'
```

**Automatically includes last 5 messages as context!**

---

### Step 4: Load Conversation History

```bash
# Get all conversations
curl "http://localhost:3050/api/chat-history/conversations?userId=user-123&visitorId=abc123...&limit=10"

# Get specific conversation with messages
curl "http://localhost:3050/api/chat-history/conversation/conv-123?limit=50"
```

---

## 🎨 Customize Bot Appearance

### Update Bot Styling
```bash
curl -X PUT http://localhost:3050/api/chatbot/customization/bot-support \
  -H "Content-Type: application/json" \
  -d '{
    "headerBg": "bg-purple-900",
    "botName": "AI Assistant Pro",
    "welcomeMessage": "Hello! How can I help you today?",
    "buttonBg": "from-pink-500 to-purple-700"
  }'
```

### Get Current Styling
```bash
curl http://localhost:3050/api/chatbot/customization/bot-support
```

---

## 🧪 Testing with REST Client

### 1. Install Extension
- VS Code: Install "REST Client" extension
- Open `chatbot-complete.rest`

### 2. Set Variables
```
@baseUrl = http://localhost:3050
@userId = your-user-id
@geniId = your-bot-id
```

### 3. Click "Send Request" above any endpoint

---

## 💡 Key Concepts

### 1. Visitor Tracking
- **visitorId:** Unique fingerprint (persists across sessions)
- **sessionId:** Monthly session ID (for analytics)
- **visitId:** Hourly visit ID (for page views)

### 2. Conversation Management
- Auto-creates conversation on first message
- Finds recent conversation (24h) for same user+bot
- Title generated from first message

### 3. Context Awareness
- Last 5 messages automatically included
- GPT understands conversation history
- No manual context management needed

### 4. Background Storage
- Messages saved asynchronously
- Non-blocking chat response
- Improves response time

---

## 🔧 Configuration

### Environment Variables
```env
# Database
DATABASE_URL="postgresql://..."

# OpenAI
OPENAI_API_KEY="sk-..."

# Server
PORT=3050
NODE_ENV=development

# Logging
LOG_LEVEL=info
```

---

## 📊 Monitoring

### Check Logs
```bash
# All logs
tail -f logs/combined.log

# Errors only
tail -f logs/error.log
```

### Database
```bash
# Open Prisma Studio
npx prisma studio
```

---

## 🐛 Troubleshooting

### Issue: "geniId is required"
**Solution:** Always include `geniId` in chat requests
```json
{
  "userId": "user-123",
  "geniId": "bot-support",  // ← Required!
  "query": "..."
}
```

### Issue: No conversation history
**Solution:** Use the `conversationId` from metadata
```javascript
// Save this from first chat response
const metadata = JSON.parse(streamData);
const conversationId = metadata.conversationId;

// Use in next request
fetch('/api/agent/chat', {
  body: JSON.stringify({
    conversationId: conversationId,  // ← Include this
    // ... other fields
  })
});
```

### Issue: Streaming not working
**Solution:** Check headers and parse SSE correctly
```javascript
const response = await fetch('/api/agent/chat', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Accept': 'text/event-stream'  // ← Important!
  },
  body: JSON.stringify(...)
});

// Parse SSE format
const reader = response.body.getReader();
const decoder = new TextDecoder();

while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  
  const text = decoder.decode(value);
  const lines = text.split('\n');
  
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      const data = JSON.parse(line.slice(6));
      // Handle data
    }
  }
}
```

---

## 📱 Frontend Integration

### React Example
```jsx
import { useState, useEffect } from 'react';

function Chatbot() {
  const [visitorId, setVisitorId] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [customization, setCustomization] = useState(null);

  useEffect(() => {
    // Initialize on mount
    initChatbot();
  }, []);

  async function initChatbot() {
    const response = await fetch('/api/chatbot/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'user-123',
        geniId: 'bot-support',
        screen: `${window.screen.width}x${window.screen.height}`,
        language: navigator.language
      })
    });
    
    const data = await response.json();
    setVisitorId(data.visitor.visitorId);
    setCustomization(data.customization);
    
    // Load conversations if returning user
    if (!data.visitor.isNew) {
      loadConversations(data.conversations);
    }
  }

  async function sendMessage(message) {
    const response = await fetch('/api/agent/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: 'user-123',
        geniId: 'bot-support',
        query: message,
        conversationId: conversationId,
        screen: `${window.screen.width}x${window.screen.height}`,
        language: navigator.language
      })
    });

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let botMessage = '';

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const text = decoder.decode(value);
      const lines = text.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = JSON.parse(line.slice(6));
          
          if (data.type === 'metadata') {
            setConversationId(data.conversationId);
          } else if (data.type === 'content') {
            botMessage += data.content;
            updateBotMessage(botMessage);
          }
        }
      }
    }
  }

  return (
    <div style={{ backgroundColor: customization?.bgFrom }}>
      {/* Your chatbot UI */}
    </div>
  );
}
```

---

## 🎯 Best Practices

### 1. Always Save IDs
```javascript
// After init
localStorage.setItem('visitorId', visitor.visitorId);
localStorage.setItem('sessionId', visitor.sessionId);

// After first message
localStorage.setItem('conversationId', metadata.conversationId);
```

### 2. Include Context
```javascript
// Always send conversationId for follow-up messages
{
  "conversationId": "conv-123",  // ← Include this!
  "query": "Tell me more"
}
```

### 3. Handle Errors
```javascript
try {
  const response = await fetch('/api/agent/chat', ...);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  // Handle response
} catch (error) {
  console.error('Chat error:', error);
  showErrorMessage('Failed to send message. Please try again.');
}
```

### 4. Show Loading States
```javascript
// Before sending
setIsLoading(true);

// After response complete
setIsLoading(false);
```

---

## 🚀 Production Deployment

### 1. Build
```bash
npm run build
```

### 2. Start
```bash
npm start
```

### 3. Environment
```env
NODE_ENV=production
DATABASE_URL="postgresql://prod-db..."
OPENAI_API_KEY="sk-prod-..."
```

### 4. Process Manager
```bash
# With PM2
pm2 start dist/server.js --name chatbot-api
pm2 save
pm2 startup
```

---

## 📚 Next Steps

1. **Read Full Documentation:** `CHATBOT-SYSTEM.md`
2. **Test All Endpoints:** Use `chatbot-complete.rest`
3. **Customize Your Bot:** Update styling in customization table
4. **Integrate Frontend:** Use React/Vue/Angular examples
5. **Monitor Performance:** Check logs and database

---

## 🆘 Need Help?

1. Check `CHATBOT-SYSTEM.md` for detailed documentation
2. Review `chatbot-complete.rest` for API examples
3. Check logs in `logs/` directory
4. Use Prisma Studio to inspect database: `npx prisma studio`

---

## ✅ Checklist

### Initial Setup
- [ ] Dependencies installed
- [ ] Database migrated
- [ ] GeoIP database downloaded
- [ ] Server running

### First Integration
- [ ] Initialize chatbot endpoint working
- [ ] Chat endpoint returning responses
- [ ] Conversation history loading
- [ ] Customization applied to UI

### Production Ready
- [ ] Error handling implemented
- [ ] Loading states added
- [ ] IDs persisted (localStorage/cookies)
- [ ] Conversation context working
- [ ] Pagination implemented
- [ ] Bot styling customized

---

**You're all set! 🎉**

Start with the initialization endpoint and build from there. Good luck!
