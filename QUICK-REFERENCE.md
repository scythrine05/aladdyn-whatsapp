# Quick Reference Guide 📚

Fast lookup for the Admin Panel system.

---

## 🎯 API Endpoints Reference

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/api/chatlogs/conversations` | GET | List all conversations (paginated, filtered) |
| `/api/chatlogs/conversation/:id` | GET | Get single conversation with messages |
| `/api/chatlogs/stats/:geniId` | GET | Get dashboard statistics |
| `/api/chatlogs/conversation/:id/status` | PUT | Update conversation status |
| `/api/chatlogs/conversation/:id` | DELETE | Delete single conversation |
| `/api/chatlogs/bulk-delete-junk` | POST | Delete all JUNK conversations |
| `/api/chatlogs/export` | GET | Export conversations (CSV/JSON) |

---

## 📊 Lead Status Progression

```
JUNK → PROSPECTS → WARM_LEADS → POTENTIAL_CLIENTS → CONVERTED_CLIENTS
 ↑         ↑            ↑              ↑                  ↑
No         Has          Engaged,       Ready              Completed
value      contact      asking         to buy             purchase
           info         questions
```

---

## 🔍 Query Parameter Patterns

### Pagination
```
?geniId=X&limit=20
?geniId=X&limit=20&cursor=conv-123
```

### Filtering
```
?geniId=X&status=PROSPECTS
?geniId=X&hasContact=true
?geniId=X&searchText=john@example.com
?geniId=X&status=WARM_LEADS&hasContact=true&limit=50
```

### Export
```
?geniId=X&format=csv
?geniId=X&format=json
?geniId=X&format=csv&status=PROSPECTS
```

---

## 💾 Database Schema Quick View

```prisma
Conversation {
  id, userId, visitorId, sessionId, geniId, title
  email, name, phoneNumber, purpose, requirement
  overallStatus, meetingDetails
  createdAt, updatedAt, lastMessageAt
  messages[] // One-to-many relation
}

Message {
  id, conversationId, role, content, sources
  createdAt
}
```

---

## 🎨 Frontend State Management

```typescript
// Typical store structure
{
  filters: {
    status: LeadStatus | null,
    searchText: string,
    hasContact: boolean | null,
    limit: 20
  },
  pagination: {
    cursor: string | null,
    hasMore: boolean
  },
  conversations: Conversation[],
  selectedConversation: Conversation | null,
  stats: Statistics | null,
  loading: boolean,
  error: string | null
}
```

---

## 🔗 Common API Response Patterns

### Success Response
```json
{
  "success": true,
  "data": [...],
  "pagination": { "nextCursor": "...", "hasMore": false }
}
```

### Error Response
```json
{
  "success": false,
  "error": "Description of error"
}
```

### Statistics Response
```json
{
  "success": true,
  "stats": {
    "totalConversations": 156,
    "totalMessages": 1243,
    "withContact": 45,
    "byStatus": { "JUNK": 89, "PROSPECTS": 45 },
    "averageMessagesPerConversation": 7.96
  }
}
```

---

## 🛠️ Common Tasks

### Create React Query Hook
```typescript
export function useConversations(geniId: string, filters = {}) {
  return useQuery({
    queryKey: ['conversations', geniId, filters],
    queryFn: () => fetch(`/api/chatlogs/conversations?geniId=${geniId}&...`).then(r => r.json())
  });
}
```

### Fetch Single Conversation
```typescript
const { data, isLoading } = useQuery({
  queryKey: ['conversation', id],
  queryFn: () => fetch(`/api/chatlogs/conversation/${id}`).then(r => r.json())
});
```

### Update Status
```typescript
const { mutate } = useMutation(
  (status) => fetch(`/api/chatlogs/conversation/${id}/status`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ status })
  }).then(r => r.json()),
  {
    onSuccess: () => queryClient.invalidateQueries(['conversations'])
  }
);
```

### Export Data
```typescript
const handleExport = async (format) => {
  const response = await fetch(`/api/chatlogs/export?geniId=${geniId}&format=${format}`);
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `export-${Date.now()}.${format}`;
  a.click();
};
```

---

## 📈 Pagination Logic

### Forward Pagination
```typescript
const [cursor, setCursor] = useState(null);

const { data } = useQuery({
  queryKey: ['conversations', cursor],
  queryFn: () => fetch(`/api/chatlogs/conversations?limit=20&cursor=${cursor}`)
});

const loadMore = () => {
  setCursor(data.pagination.nextCursor);
};
```

### Cursor-Based Loop
```typescript
let cursor = null;
let allData = [];

while (true) {
  const response = await fetch(`/api/chatlogs/conversations?cursor=${cursor}`);
  const data = await response.json();
  allData.push(...data.data);
  
  if (!data.pagination.hasMore) break;
  cursor = data.pagination.nextCursor;
}
```

---

## 🔍 Filtering Examples

### Get All Prospects with Contact
```
GET /api/chatlogs/conversations?geniId=X&status=PROSPECTS&hasContact=true
```

### Search in Warm Leads
```
GET /api/chatlogs/conversations?geniId=X&status=WARM_LEADS&searchText=gmail
```

### Get Conversations by Email
```
GET /api/chatlogs/conversations?geniId=X&searchText=user@example.com
```

### Get Only Junk (for cleanup)
```
GET /api/chatlogs/conversations?geniId=X&status=JUNK&limit=100
```

---

## 🧪 Testing Quick Reference

### Run All Tests
```bash
npm test
```

### Run Specific Test File
```bash
npm test -- chatlogs.test.ts
```

### Run with Coverage
```bash
npm test -- --coverage
```

### Run Integration Tests
```bash
npm run test:integration
```

### Watch Mode
```bash
npm test -- --watch
```

---

## 📊 CSV Export Columns

| Column | Description |
|--------|-------------|
| ID | Conversation ID |
| Title | Chat title |
| Name | Visitor name |
| Email | Visitor email |
| Phone | Phone number |
| Purpose | Why they contacted |
| Status | Current lead status |
| Messages | Total message count |
| Created | Conversation start date |
| Last Message | Most recent activity |

---

## 🎯 Status Badge Colors

```css
JUNK: gray-100 (neutral)
PROSPECTS: blue-100 (information)
WARM_LEADS: orange-100 (warning)
POTENTIAL_CLIENTS: purple-100 (attention)
CONVERTED_CLIENTS: green-100 (success)
```

---

## ⚡ Performance Benchmarks

| Operation | Target | Max |
|-----------|--------|-----|
| List 20 conversations | <100ms | 500ms |
| Get single conversation | <50ms | 200ms |
| Get statistics | <200ms | 1000ms |
| Update status | <50ms | 200ms |
| Delete single | <100ms | 500ms |
| Bulk delete (1000 junk) | <2s | 10s |
| Export (1000 rows) | <5s | 30s |

---

## 🔐 Security Headers Required

```
Strict-Transport-Security: max-age=31536000
X-Content-Type-Options: nosniff
X-Frame-Options: SAMEORIGIN
X-XSS-Protection: 1; mode=block
Content-Security-Policy: default-src 'self'
```

---

## 🚀 Deployment Commands

### Build
```bash
npm run build
```

### Start Dev
```bash
npm run dev
```

### Start Production
```bash
NODE_ENV=production node dist/server.js
```

### Run Migrations
```bash
npx prisma migrate deploy
```

### Generate Prisma Client
```bash
npx prisma generate
```

### Docker Build
```bash
docker build -t chatbot-api:latest .
```

### Docker Run
```bash
docker run -p 3050:3050 chatbot-api:latest
```

---

## 🐛 Debugging Tips

### Enable Debug Logs
```bash
DEBUG=* npm run dev
```

### Check Database Connection
```typescript
prisma.$executeRaw`SELECT 1`;
```

### Log SQL Queries
```env
DATABASE_URL="postgresql://...?log_queries=true"
```

### Chrome DevTools Remote Debugging
```bash
node --inspect server.js
# Visit chrome://inspect
```

---

## 📁 Important File Locations

| File | Purpose |
|------|---------|
| `src/routes/chatlogs.ts` | API endpoints (8 routes) |
| `src/controllers/simpleAgentController.ts` | Chat logic with lead extraction |
| `prisma/schema.prisma` | Database schema |
| `chatlogs.rest` | REST API documentation |
| `CHATLOGS-API.md` | API reference |
| `ADMIN-PANEL-GUIDE.md` | Frontend implementation |
| `DATABASE-QUERIES.md` | SQL/Prisma examples |
| `ADMIN-TESTING-GUIDE.md` | Test strategies |
| `DEPLOYMENT-GUIDE.md` | Production deployment |

---

## 🔄 API Call Flow

```
1. Frontend → GET /conversations?geniId=X
2. Backend → Parse params, validate geniId
3. Backend → Query Prisma (cursor pagination)
4. Backend → Apply filters (status, search, contact)
5. Backend → Return paginated data
6. Frontend → Display conversations
7. User clicks → GET /conversation/:id
8. Backend → Fetch with messages
9. Frontend → Show detail view
10. User updates → PUT /status
11. Backend → Update DB, log event
12. Frontend → Refresh list
```

---

## 🎓 Learn More

- **API Docs**: See `CHATLOGS-API.md`
- **Frontend**: See `ADMIN-PANEL-GUIDE.md`
- **Database**: See `DATABASE-QUERIES.md`
- **Testing**: See `ADMIN-TESTING-GUIDE.md`
- **Deploy**: See `DEPLOYMENT-GUIDE.md`
- **REST Client**: See `chatlogs.rest`

---

## 📞 Troubleshooting

| Issue | Solution |
|-------|----------|
| 404 on GET /conversations | Check geniId parameter |
| Pagination not working | Verify cursor format and limit |
| Filters not applying | Check filter values and data types |
| Slow export | Use CSV instead of JSON, add status filter |
| High memory | Check pagination limit, implement streaming |
| Database timeout | Increase timeout, check connection pool |
| Type errors | Run `npm run build` and check tsconfig |

---

## 🚀 Quick Start Checklist

1. ✅ Clone repository
2. ✅ Install dependencies: `npm install`
3. ✅ Setup `.env` file with database URL
4. ✅ Run migrations: `npx prisma migrate dev`
5. ✅ Generate Prisma: `npx prisma generate`
6. ✅ Build: `npm run build`
7. ✅ Test: `npm test`
8. ✅ Start: `npm run dev`
9. ✅ Access: `http://localhost:3050/api/health`
10. ✅ Test API: `http://localhost:3050/chatlogs.rest`

