# Admin Panel Implementation Guide 🎨

## Overview

Complete guide for building the admin dashboard UI that consumes the Chatlogs API. Includes component architecture, state management, and integration patterns.

---

## 📐 Component Architecture

### Dashboard Hierarchy
```
AdminLayout
├── Sidebar (Navigation)
├── Header (User Menu, Search)
└── MainContent
    ├── Dashboard (Stats Overview)
    │   ├── StatsCard (4 cards: Total, Contacts, Messages, Leads)
    │   ├── LeadPipeline (Status breakdown)
    │   ├── RecentConversations (Last 10)
    │   └── QuickActions (Export, Cleanup)
    │
    ├── ConversationList (with Pagination)
    │   ├── FilterBar (Status, Search, Contact Filter)
    │   ├── Table/Grid (Conversations)
    │   ├── PaginationControl (Cursor-based)
    │   └── BulkActions (Select, Delete, Export)
    │
    └── ConversationDetail
        ├── ConversationHeader (Info, Status)
        ├── StatusEditor (Dropdown to update)
        ├── MessageThread (Chronological)
        ├── MessageSearch (Find in conversation)
        └── ExportSingle (PDF, JSON)
```

---

## 🎨 Component Specifications

### 1. StatsCard Component

**Props:**
```typescript
interface StatsCardProps {
  title: string;
  value: number;
  icon: React.ReactNode;
  trend?: { direction: 'up' | 'down'; value: number };
  color: 'blue' | 'green' | 'purple' | 'orange';
}
```

**Usage:**
```jsx
<StatsCard 
  title="Total Conversations"
  value={156}
  icon={<ChatIcon />}
  color="blue"
/>
```

### 2. ConversationList Component

**Props:**
```typescript
interface ConversationListProps {
  geniId: string;
  initialStatus?: LeadStatus;
  onSelectConversation: (id: string) => void;
}
```

**Features:**
- Cursor-based pagination with "Load More" button
- Status filters (dropdown)
- Search field (debounced)
- Contact filter toggle
- Loading skeletons during fetch

### 3. ConversationDetail Component

**Props:**
```typescript
interface ConversationDetailProps {
  conversationId: string;
  onStatusChange: (status: LeadStatus) => void;
}
```

**Features:**
- Display conversation metadata (name, email, phone)
- Message thread (recent first)
- Status editor with dropdown
- Export single conversation
- Delete confirmation

### 4. MessageThread Component

**Props:**
```typescript
interface MessageThreadProps {
  messages: Message[];
  isLoading: boolean;
  onLoadMore: () => void;
  hasMore: boolean;
}
```

**Features:**
- Chronological message display
- User/Assistant message styling
- Source citations (if available)
- Timestamps
- Message copying

### 5. StatusBadge Component

**Props:**
```typescript
interface StatusBadgeProps {
  status: LeadStatus;
  editable?: boolean;
  onStatusChange?: (status: LeadStatus) => void;
}
```

**Status Colors:**
```
JUNK → Gray
PROSPECTS → Blue
WARM_LEADS → Orange
POTENTIAL_CLIENTS → Purple
CONVERTED_CLIENTS → Green
```

---

## 🔄 State Management Pattern

### Using React Query (Recommended)

```typescript
// hooks/useConversations.ts
export function useConversations(geniId: string) {
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<LeadStatus | null>(null);
  const [searchText, setSearchText] = useState('');
  const [hasContact, setHasContact] = useState<boolean | null>(null);

  const query = useQuery({
    queryKey: ['conversations', geniId, cursor, status, searchText, hasContact],
    queryFn: async () => {
      const params = new URLSearchParams({
        geniId,
        ...(cursor && { cursor }),
        ...(status && { status }),
        ...(searchText && { searchText }),
        ...(hasContact !== null && { hasContact: String(hasContact) })
      });
      
      const res = await fetch(`/api/chatlogs/conversations?${params}`);
      return res.json();
    }
  });

  return {
    ...query,
    cursor,
    setCursor,
    status,
    setStatus,
    searchText,
    setSearchText,
    hasContact,
    setHasContact
  };
}
```

### Using Zustand (Alternative)

```typescript
// stores/chatlogsStore.ts
export const useChatlogsStore = create((set) => ({
  filters: {
    status: null,
    searchText: '',
    hasContact: null,
    limit: 20
  },
  setFilters: (updates) => set((state) => ({
    filters: { ...state.filters, ...updates }
  })),
  
  pagination: {
    cursor: null,
    hasMore: false
  },
  setPagination: (updates) => set((state) => ({
    pagination: { ...state.pagination, ...updates }
  }))
}));
```

---

## 🔗 API Integration Patterns

### Pattern 1: List with Pagination

```typescript
async function fetchConversations(geniId, filters, cursor) {
  const params = new URLSearchParams({
    geniId,
    limit: '20',
    ...(cursor && { cursor }),
    ...(filters.status && { status: filters.status }),
    ...(filters.searchText && { searchText: filters.searchText }),
    ...(filters.hasContact !== null && { hasContact: filters.hasContact })
  });

  const response = await fetch(`/api/chatlogs/conversations?${params}`);
  const data = await response.json();
  
  return {
    conversations: data.data,
    nextCursor: data.pagination.nextCursor,
    hasMore: data.pagination.hasMore
  };
}
```

### Pattern 2: Load Statistics

```typescript
async function fetchStats(geniId) {
  const response = await fetch(`/api/chatlogs/stats/${geniId}`);
  const data = await response.json();
  
  return {
    totalConversations: data.stats.totalConversations,
    byStatus: data.stats.byStatus,
    averageMessages: data.stats.averageMessagesPerConversation
  };
}
```

### Pattern 3: Get Single Conversation

```typescript
async function fetchConversation(conversationId) {
  const response = await fetch(`/api/chatlogs/conversation/${conversationId}`);
  const data = await response.json();
  
  return {
    conversation: data.conversation,
    messages: data.messages,
    nextCursor: data.pagination.nextCursor,
    hasMore: data.pagination.hasMore
  };
}
```

### Pattern 4: Update Status

```typescript
async function updateConversationStatus(conversationId, status) {
  const response = await fetch(
    `/api/chatlogs/conversation/${conversationId}/status`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status })
    }
  );
  
  if (!response.ok) throw new Error('Failed to update status');
  return response.json();
}
```

### Pattern 5: Bulk Delete Junk

```typescript
async function bulkDeleteJunk(geniId) {
  const response = await fetch('/api/chatlogs/bulk-delete-junk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ geniId })
  });
  
  const data = await response.json();
  return data.deletedCount;
}
```

### Pattern 6: Export Data

```typescript
async function exportConversations(geniId, format = 'csv') {
  const response = await fetch(
    `/api/chatlogs/export?geniId=${geniId}&format=${format}`
  );
  
  const blob = await response.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chatlogs-${new Date().toISOString()}.${format}`;
  document.body.appendChild(a);
  a.click();
  window.URL.revokeObjectURL(url);
}
```

---

## 🎯 Page Layouts

### Dashboard Page

```jsx
export function DashboardPage({ geniId }) {
  const { data: stats } = useQuery({
    queryKey: ['stats', geniId],
    queryFn: () => fetch(`/api/chatlogs/stats/${geniId}`).then(r => r.json())
  });

  if (!stats) return <Skeleton />;

  const { totalConversations, byStatus, totalMessages } = stats.stats;

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatsCard title="Total Chats" value={totalConversations} color="blue" />
        <StatsCard title="Total Messages" value={totalMessages} color="green" />
        <StatsCard 
          title="With Contact" 
          value={stats.stats.withContact} 
          color="purple" 
        />
        <StatsCard 
          title="With Email" 
          value={stats.stats.withEmail} 
          color="orange" 
        />
      </div>

      {/* Lead Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <LeadPipelineChart data={byStatus} />
        <RecentConversationsWidget geniId={geniId} />
      </div>

      {/* Quick Actions */}
      <div className="flex gap-4">
        <button onClick={() => exportConversations(geniId, 'csv')}>
          📥 Export CSV
        </button>
        <button onClick={() => bulkDeleteJunk(geniId)} className="destructive">
          🗑️ Delete All Junk
        </button>
      </div>
    </div>
  );
}
```

### Conversations List Page

```jsx
export function ConversationsPage({ geniId }) {
  const [cursor, setCursor] = useState(null);
  const [status, setStatus] = useState(null);
  const [searchText, setSearchText] = useState('');
  const [hasContact, setHasContact] = useState(null);

  const { data, isLoading } = useQuery({
    queryKey: ['conversations', geniId, cursor, status, searchText, hasContact],
    queryFn: () => fetchConversations(geniId, 
      { status, searchText, hasContact }, 
      cursor
    )
  });

  return (
    <div className="space-y-4">
      {/* Filters */}
      <FilterBar
        onStatusChange={setStatus}
        onSearchChange={setSearchText}
        onContactFilterChange={setHasContact}
      />

      {/* Conversations Table */}
      {isLoading ? (
        <Skeleton count={5} />
      ) : (
        <>
          <ConversationTable conversations={data.conversations} />
          
          {/* Pagination */}
          {data.hasMore && (
            <button onClick={() => setCursor(data.nextCursor)}>
              Load More
            </button>
          )}
        </>
      )}
    </div>
  );
}
```

### Conversation Detail Page

```jsx
export function ConversationDetailPage({ conversationId, geniId }) {
  const { data: convo, isLoading } = useQuery({
    queryKey: ['conversation', conversationId],
    queryFn: () => fetchConversation(conversationId)
  });

  const [cursor, setCursor] = useState(null);
  const { mutate: updateStatus } = useMutation({
    mutationFn: (status) => updateConversationStatus(conversationId, status),
    onSuccess: () => {
      toast.success('Status updated');
      queryClient.invalidateQueries(['conversations', geniId]);
    }
  });

  if (isLoading) return <Skeleton />;

  return (
    <div className="space-y-6">
      {/* Header */}
      <ConversationHeader conversation={convo.conversation} />

      {/* Status Editor */}
      <StatusEditor 
        currentStatus={convo.conversation.overallStatus}
        onStatusChange={updateStatus}
      />

      {/* Messages */}
      <MessageThread messages={convo.messages} />

      {/* Load More Messages */}
      {convo.hasMore && (
        <button onClick={() => setCursor(convo.nextCursor)}>
          Load Earlier Messages
        </button>
      )}
    </div>
  );
}
```

---

## 🎨 Styling Recommendations

### Status Colors (Tailwind)
```css
.status-junk { @apply bg-gray-100 text-gray-800; }
.status-prospects { @apply bg-blue-100 text-blue-800; }
.status-warm-leads { @apply bg-orange-100 text-orange-800; }
.status-potential { @apply bg-purple-100 text-purple-800; }
.status-converted { @apply bg-green-100 text-green-800; }
```

### Table Design
```css
.conversation-table {
  @apply w-full border-collapse;
}

.conversation-row {
  @apply border-b hover:bg-gray-50 cursor-pointer;
}

.status-cell {
  @apply px-3 py-2 rounded-full text-xs font-semibold;
}
```

---

## ⚡ Performance Optimization

### 1. Pagination Best Practices
```typescript
// ✅ GOOD: Use cursor pagination
const [cursor, setCursor] = useState(null);

// ❌ AVOID: Offset-based pagination
const [page, setPage] = useState(1);
```

### 2. Query Debouncing
```typescript
const [searchText, setSearchText] = useState('');
const debouncedSearch = useMemo(
  () => debounce(setSearchText, 500),
  []
);

<input onChange={(e) => debouncedSearch(e.target.value)} />
```

### 3. Virtual Scrolling (for large lists)
```typescript
import { FixedSizeList } from 'react-window';

<FixedSizeList
  height={600}
  itemCount={conversations.length}
  itemSize={80}
>
  {({ index, style }) => (
    <ConversationRow 
      style={style}
      conversation={conversations[index]}
    />
  )}
</FixedSizeList>
```

### 4. Caching Strategy
```typescript
// Keep fresh for 5 minutes
const { data } = useQuery({
  queryKey: ['conversations', geniId],
  queryFn: fetchConversations,
  staleTime: 5 * 60 * 1000
});
```

---

## 🧪 Testing Guide

### Component Tests
```typescript
describe('ConversationList', () => {
  it('renders conversations', async () => {
    const { getByText } = render(
      <ConversationList geniId="test-geni" />
    );
    
    await waitFor(() => {
      expect(getByText('John Doe')).toBeInTheDocument();
    });
  });

  it('filters by status', async () => {
    const { getByRole } = render(
      <ConversationList geniId="test-geni" />
    );
    
    const statusFilter = getByRole('combobox', { name: /status/i });
    await userEvent.selectOption(statusFilter, 'PROSPECTS');
    
    await waitFor(() => {
      expect(getByText('Prospects only')).toBeInTheDocument();
    });
  });
});
```

### API Integration Tests
```typescript
describe('Chatlogs API', () => {
  it('fetches conversations with pagination', async () => {
    const response = await fetch(
      '/api/chatlogs/conversations?geniId=test&limit=20'
    );
    
    expect(response.status).toBe(200);
    const data = await response.json();
    expect(data.data).toBeArray();
    expect(data.pagination).toHaveProperty('nextCursor');
  });
});
```

---

## 📱 Responsive Design

### Mobile-First Breakpoints
```
Mobile: Default (< 640px)
Tablet: md: (≥ 768px)
Desktop: lg: (≥ 1024px)
```

### Mobile Layout
```jsx
<div className="space-y-4">
  {/* Single column on mobile */}
  <div className="md:grid md:grid-cols-2 gap-4">
    <StatCard />
    <StatCard />
  </div>
</div>
```

---

## 🔐 Security Considerations

1. **Validate geniId ownership** - Ensure user can access this geniId
2. **Rate limit exports** - Prevent abuse of bulk operations
3. **Audit logs** - Log all status changes and deletions
4. **Input sanitization** - Sanitize search text
5. **CORS** - Properly configure allowed origins

---

## 📦 Required Dependencies

```json
{
  "react": "^18.0.0",
  "react-query": "^3.39.0",
  "zustand": "^4.3.0",
  "tailwindcss": "^3.0.0",
  "react-hot-toast": "^2.4.0",
  "recharts": "^2.5.0",
  "react-window": "^1.8.0"
}
```

---

## 🚀 Deployment Checklist

- [ ] Environment variables configured
- [ ] API base URL set correctly
- [ ] Error boundaries added
- [ ] Loading states implemented
- [ ] Empty states handled
- [ ] Responsive design tested
- [ ] Performance optimized (no unnecessary renders)
- [ ] Accessibility (WCAG 2.1 AA)
- [ ] Mobile testing completed
- [ ] Bulk operations confirmed safe

---

## 📚 Related Documentation

- [Chatlogs API Docs](./CHATLOGS-API.md)
- [Backend Architecture](./README.md)
- [Lead Extraction System](./LEAD-EXTRACTION.md)

