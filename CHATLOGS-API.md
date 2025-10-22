# Chatlogs API Documentation 📊

## Overview

Professional admin panel API for managing chat conversations, leads, and analytics. Production-grade with cursor pagination, filtering, statistics, and bulk operations.

---

## 🎯 Key Features

✅ **Conversation Management** - List, view, update, delete conversations  
✅ **Cursor Pagination** - Efficient scrolling through unlimited data  
✅ **Advanced Filtering** - By status, contact info, search text  
✅ **Lead Statistics** - Dashboard metrics (totals, breakdowns, averages)  
✅ **Status Management** - Track lead qualification pipeline  
✅ **Bulk Operations** - Delete all junk conversations at once  
✅ **Data Export** - JSON and CSV formats  
✅ **Message History** - Chronological or recent-first ordering  

---

## 📋 API Endpoints

### 1. List Conversations
```
GET /api/chatlogs/conversations?geniId=<id>&limit=20&status=PROSPECTS&cursor=<id>
```

**Parameters:**
- `geniId` *(required)* - Bot/Genie ID
- `status` - Filter by LeadStatus (JUNK, PROSPECTS, WARM_LEADS, POTENTIAL_CLIENTS, CONVERTED_CLIENTS)
- `hasContact` - Filter by email or phone presence (true/false)
- `searchText` - Search name, email, or phone
- `limit` - Results per page (max 100, default 20)
- `cursor` - For pagination

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "conv-123",
      "title": "What is AI?",
      "name": "John Doe",
      "email": "john@example.com",
      "phoneNumber": "+919876543210",
      "purpose": "Learn AI",
      "requirement": "Materials",
      "overallStatus": "PROSPECTS",
      "visitorId": "visitor-abc",
      "createdAt": "2025-10-22T10:00:00Z",
      "lastMessageAt": "2025-10-22T10:15:00Z",
      "_count": { "messages": 12 }
    }
  ],
  "pagination": {
    "nextCursor": "conv-124",
    "hasMore": true,
    "totalInPage": 20
  }
}
```

---

### 2. Get Single Conversation
```
GET /api/chatlogs/conversation/{conversationId}?limit=50&cursor=<id>
```

**Returns:**
- Full conversation details
- All messages in chronological order
- Message sources and metadata

**Response:**
```json
{
  "success": true,
  "conversation": {
    "id": "conv-123",
    "title": "What is AI?",
    "name": "John Doe",
    "email": "john@example.com",
    "geniId": "geni-abc123xyz",
    "createdAt": "2025-10-22T10:00:00Z",
    "lastMessageAt": "2025-10-22T10:15:00Z"
  },
  "messages": [
    {
      "id": "msg-1",
      "role": "user",
      "content": "What is AI?",
      "createdAt": "2025-10-22T10:00:00Z"
    },
    {
      "id": "msg-2",
      "role": "assistant",
      "content": "AI is...",
      "sources": [{ "text": "...", "score": 0.95 }],
      "createdAt": "2025-10-22T10:00:05Z"
    }
  ],
  "pagination": {
    "nextCursor": null,
    "hasMore": false,
    "totalInPage": 2
  }
}
```

---

### 3. Get Statistics
```
GET /api/chatlogs/stats/{geniId}
```

**Returns Dashboard Data:**

```json
{
  "success": true,
  "stats": {
    "totalConversations": 156,
    "totalMessages": 1243,
    "withContact": 45,
    "withName": 38,
    "withEmail": 42,
    "withPhone": 12,
    "byStatus": {
      "JUNK": 89,
      "PROSPECTS": 45,
      "WARM_LEADS": 15,
      "POTENTIAL_CLIENTS": 5,
      "CONVERTED_CLIENTS": 2
    },
    "averageMessagesPerConversation": 7.96
  }
}
```

---

### 4. Update Conversation Status
```
PUT /api/chatlogs/conversation/{conversationId}/status
Content-Type: application/json

{
  "status": "PROSPECTS"
}
```

**Valid Statuses:**
- `JUNK` - No value, spam
- `PROSPECTS` - Has contact info
- `WARM_LEADS` - Engaged, asking questions
- `POTENTIAL_CLIENTS` - Ready to buy
- `CONVERTED_CLIENTS` - Completed purchase

---

### 5. Delete Single Conversation
```
DELETE /api/chatlogs/conversation/{conversationId}
```

**Response:**
```json
{
  "success": true,
  "message": "Conversation deleted successfully",
  "deletedConversationId": "conv-123"
}
```

---

### 6. Bulk Delete Junk Conversations
```
POST /api/chatlogs/bulk-delete-junk
Content-Type: application/json

{
  "geniId": "geni-abc123xyz"
}
```

**Response:**
```json
{
  "success": true,
  "message": "89 junk conversations deleted successfully",
  "deletedCount": 89
}
```

---

### 7. Export Data (JSON)
```
GET /api/chatlogs/export?geniId=<id>&format=json&status=PROSPECTS
```

**Returns:**
- Complete conversations data with messages
- Downloads as `.json` file
- Optional status filter

---

### 8. Export Data (CSV)
```
GET /api/chatlogs/export?geniId=<id>&format=csv
```

**CSV Columns:**
- Conversation ID
- Title
- Name
- Email
- Phone
- Purpose
- Status
- Total Messages
- Created Date
- Last Message Date

---

## 🔄 Pagination

### Cursor-Based Pagination
Most efficient for large datasets:

```javascript
// First page
GET /conversations?geniId=X&limit=20

// Next page using cursor
GET /conversations?geniId=X&limit=20&cursor=conv-124

// Get all by looping until hasMore=false
```

**Advantages:**
- Handles real-time data changes
- No offset calculation needed
- Works well with sorting
- Better performance

---

## 🔎 Filtering

### By Status
```
GET /conversations?geniId=X&status=PROSPECTS
```

### By Contact Information
```
GET /conversations?geniId=X&hasContact=true
```

### By Search Text
```
GET /conversations?geniId=X&searchText=john@example.com
```

### Combined Filters
```
GET /conversations?geniId=X&status=WARM_LEADS&hasContact=true&limit=50
```

---

## 📊 Dashboard Widget Examples

### Total Conversations Card
```javascript
const stats = await fetch('/api/chatlogs/stats/{geniId}').then(r => r.json());
console.log(`Total Chats: ${stats.stats.totalConversations}`);
```

### Lead Pipeline Widget
```javascript
const { byStatus } = stats.stats;
// Show breakdown: 89 JUNK | 45 PROSPECTS | 15 WARM | 5 POTENTIAL | 2 CONVERTED
```

### Conversation List with Status Badges
```javascript
const conversations = await fetch('/conversations?geniId=X').then(r => r.json());
// Map through data, show status color-coded
```

### Messages Average Metric
```javascript
const avg = stats.stats.averageMessagesPerConversation;
console.log(`Avg messages per chat: ${avg}`);
```

---

## 🔐 Best Practices

### Rate Limiting
- Implement on admin endpoints
- Higher limits for bulk operations
- Monitor export endpoint usage

### Pagination
- Always use cursor pagination for lists
- Never fetch all data at once
- Keep `limit` between 20-100

### Status Updates
- Audit trail for status changes
- Log who changed what when
- Allow bulk status updates

### Data Export
- Validate geniId ownership
- Log export events
- Implement data masking if needed

### Bulk Deletes
- Require confirmation
- Log with geniId and timestamp
- Consider soft delete option

---

## 🛡️ Error Handling

### Missing Parameters
```json
{
  "success": false,
  "error": "geniId is required"
}
```

### Not Found
```json
{
  "success": false,
  "error": "Conversation not found"
}
```

### Invalid Status
```json
{
  "success": false,
  "error": "Valid status is required"
}
```

### Server Error
```json
{
  "success": false,
  "error": "Failed to fetch conversations"
}
```

---

## 📈 Performance Metrics

### Recommended Limits
| Operation | Recommended | Max |
|-----------|-------------|-----|
| List Conversations | 20-50 | 100 |
| Get Single Conversation | 50-100 | 200 |
| Export | Full dataset | No limit |

### Database Indexes
All queries are optimized with:
- `geniId + visitorId` - Fast filtering
- `overallStatus` - Status-based queries
- `lastMessageAt` - Recent-first sorting
- `createdAt` - Time-based filtering

---

## 🎯 Admin Panel Integration

### Typical Workflow

```
1. Load Dashboard
   ↓ GET /stats/{geniId}
   ↓ Display summary cards

2. Show Conversation List
   ↓ GET /conversations?geniId=X
   ↓ Display with status colors

3. Filter by Status
   ↓ GET /conversations?geniId=X&status=PROSPECTS
   ↓ Show filtered results

4. Click Conversation
   ↓ GET /conversation/{id}
   ↓ Show full chat history

5. Update Status
   ↓ PUT /conversation/{id}/status
   ↓ Refresh list

6. Bulk Cleanup
   ↓ POST /bulk-delete-junk
   ↓ Confirm and delete

7. Export Data
   ↓ GET /export?format=csv
   ↓ Download spreadsheet
```

---

## 🚀 Production Checklist

- ✅ Authentication/Authorization added
- ✅ Rate limiting implemented
- ✅ Input validation on all endpoints
- ✅ Error logging configured
- ✅ Database indexes optimized
- ✅ Pagination tested with large datasets
- ✅ Export performance verified
- ✅ CSV generation tested
- ✅ Status lifecycle validated
- ✅ Bulk operations transaction-safe

---

## 📝 Example Requests

### REST Client (.rest file)
See `chatlogs.rest` for ready-to-use examples

### cURL
```bash
# Get conversations
curl "http://localhost:3050/api/chatlogs/conversations?geniId=geni-123&limit=20"

# Update status
curl -X PUT "http://localhost:3050/api/chatlogs/conversation/conv-123/status" \
  -H "Content-Type: application/json" \
  -d '{"status":"PROSPECTS"}'

# Bulk delete junk
curl -X POST "http://localhost:3050/api/chatlogs/bulk-delete-junk" \
  -H "Content-Type: application/json" \
  -d '{"geniId":"geni-123"}'

# Export CSV
curl "http://localhost:3050/api/chatlogs/export?geniId=geni-123&format=csv" \
  -o chatlogs.csv
```

---

## 🔗 Related APIs

- **Chat API** - `/api/agent/chat` - Send messages
- **Chat History** - `/api/chat-history` - Store messages
- **Leads** - `/api/leads` - Lead management
- **Chatbot** - `/api/chatbot/customization` - Customization settings

