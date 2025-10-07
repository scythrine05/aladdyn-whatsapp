# Aladdyn REST API - Bruno Collection

This is a comprehensive Bruno collection for the Aladdyn web server REST API.

## 📁 Collection Structure

### Health & Monitoring
- `GET /api/health` - Basic health check
- `GET /api/health/detailed` - Detailed health information
- `GET /api/health/metrics` - Prometheus metrics

### Visitor Tracking
- `GET /api/whoami` - Get client information with visitor tracking
  - Returns visitorId, sessionId, visitId
  - Device detection, geolocation, bot detection

### AI Agent (RAG Services)
- `POST /api/agent/store` - Store website documents
- `POST /api/agent/chat` - Chat with AI (streaming)
- `DELETE /api/agent/documents/:userId` - Delete user documents

### Chatbot Management
- `POST /api/chatbot/init` - Initialize chatbot session
- `GET /api/chatbot/customization/:geniId` - Get UI customization
- `PUT /api/chatbot/customization/:geniId` - Update UI customization

### Chat History
- `GET /api/chat-history/conversations` - Get user's conversations
- `GET /api/chat-history/conversation/:id` - Get conversation with pagination
- `GET /api/chat-history/messages/:id` - Get conversation messages (simple)
- `POST /api/chat-history/conversation` - Create new conversation
- `DELETE /api/chat-history/conversation/:id` - Delete conversation

### Authentication (Protected)
- `GET /api/auth/me` - Get current user
- `POST /api/auth/2fa/enable` - Enable two-factor authentication
- `POST /api/auth/2fa/verify` - Verify 2FA token
- `POST /api/auth/2fa/disable` - Disable 2FA
- `POST /api/auth/2fa/backup-codes` - Regenerate backup codes
- `GET /api/auth/audit-logs` - Get audit logs

## 🔧 Environment Variables

### Local Environment
```
baseUrl: http://localhost:3050
vectorServiceUrl: http://localhost:3000
userId: user123
geniId: bot-support-001
conversationId: conv-abc123
```

### Production Environment
```
baseUrl: https://api.aladdyn.com
vectorServiceUrl: https://vector.aladdyn.com
userId: user123
geniId: bot-support-001
conversationId: conv-abc123
```

## 🚀 Getting Started

1. **Install Bruno**: Download from [usebruno.com](https://www.usebruno.com/)

2. **Open Collection**: 
   - Launch Bruno
   - Click "Open Collection"
   - Navigate to this directory (`aladdyn-RESTAPI`)

3. **Select Environment**:
   - Choose "local" for local development
   - Choose "production" for production testing

4. **Update Variables**:
   - Set your actual `userId`, `geniId`, `conversationId` as needed
   - For authenticated endpoints, set `authToken` variable

## 📝 Key Features

### Visitor Tracking
- Fingerprint-based visitor identification
- Session and visit tracking for analytics
- Device type detection (desktop/mobile/tablet)
- Geolocation data
- Bot detection

### AI Chat (RAG)
- Retrieval Augmented Generation
- Streaming responses (Server-Sent Events)
- Automatic conversation management
- Context preservation (last 5 messages)
- Source attribution

### Chatbot Customization
- Per-bot UI theming (Tailwind CSS)
- Custom welcome messages
- Multi-tenant support
- White-label ready

### Chat History
- Cursor-based pagination
- Efficient large dataset handling
- Conversation search and filtering
- Automatic title generation from first message

### Security
- Two-factor authentication (TOTP)
- Backup codes for recovery
- Audit logging
- Rate limiting on all endpoints
- Email verification requirement for sensitive operations

## 🔐 Authentication

Protected endpoints require a Bearer token:

```
Authorization: Bearer YOUR_TOKEN_HERE
```

Set the `authToken` variable in your environment or directly in the request.

## 📊 Response Formats

### Standard JSON Response
```json
{
  "success": true,
  "data": { ... }
}
```

### Error Response
```json
{
  "success": false,
  "error": "Error message here"
}
```

### Streaming Response (Chat)
```
data: {"type":"metadata","sources":[...]}

data: {"type":"content","content":"Hello"}

data: {"type":"done"}
```

## 🎯 Common Workflows

### 1. Initialize Chatbot & Chat
```
1. POST /api/chatbot/init (get visitor info, customization, history)
2. POST /api/agent/chat (start conversation)
3. POST /api/agent/chat (continue with conversationId)
```

### 2. Load Chat History
```
1. GET /api/chat-history/conversations (list all)
2. GET /api/chat-history/conversation/:id (load specific with pagination)
```

### 3. Store Documents & Query
```
1. POST /api/agent/store (upload website URLs)
2. POST /api/agent/chat (ask questions about stored content)
```

### 4. Setup 2FA
```
1. POST /api/auth/2fa/enable (get QR code)
2. POST /api/auth/2fa/verify (verify with token)
3. POST /api/auth/2fa/backup-codes (get backup codes)
```

## 🛠 Development Notes

- **Local Server**: `npm run dev` (port 3050)
- **Vector Service**: Must be running on port 3000 for AI features
- **Database**: PostgreSQL with Prisma ORM
- **Rate Limiting**: Applied to all endpoints
- **CORS**: Configured for cross-origin requests

## 📖 Additional Resources

- [API Documentation](http://localhost:3050/api/docs) - Swagger UI
- [Health Dashboard](http://localhost:3050/) - Server status
- [Metrics](http://localhost:3050/api/health/metrics) - Prometheus format

## 🐛 Troubleshooting

### 502 Bad Gateway on /agent/* endpoints
- Ensure vector service is running on port 3000
- Check `VECTOR_SERVICE_URL` environment variable

### 401 Unauthorized
- Token expired or invalid
- Get new token from authentication flow
- Check Bearer token format

### Rate Limit Exceeded
- Wait for rate limit window to reset
- Implement exponential backoff
- Check rate limit headers in response

## 📄 License

Part of Aladdyn web server project.

---

**Last Updated**: October 7, 2025
**API Version**: 1.0.0
**Bruno Version**: 1.x compatible

