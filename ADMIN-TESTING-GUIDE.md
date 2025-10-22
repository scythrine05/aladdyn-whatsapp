# Admin Panel Testing Guide 🧪

Complete testing strategies for the Chatlogs API and Admin Panel components.

---

## 📋 Test Coverage Strategy

```
API Layer (Backend)
├── Unit Tests
│   ├── Query builders
│   ├── Data transformations
│   └── Validation logic
├── Integration Tests
│   ├── Database operations
│   ├── Prisma queries
│   └── API endpoints
└── E2E Tests
    ├── Full workflows
    ├── Error scenarios
    └── Performance

Component Layer (Frontend)
├── Unit Tests
│   ├── Individual components
│   ├── Props validation
│   └── Event handlers
├── Integration Tests
│   ├── Component interactions
│   ├── API integration
│   └── State management
└── E2E Tests
    ├── User workflows
    ├── Pagination
    └── Filters
```

---

## 🔧 Backend API Tests

### Setup Test Environment

```typescript
// test/setup.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function setupTestDb() {
  // Clean database
  await prisma.message.deleteMany({});
  await prisma.conversation.deleteMany({});
}

export async function teardownTestDb() {
  await prisma.$disconnect();
}

export async function seedTestData() {
  const geniId = 'test-geni-123';
  
  const conversations = await Promise.all([
    prisma.conversation.create({
      data: {
        visitorId: 'visitor-1',
        sessionId: 'session-1',
        geniId,
        title: 'Chat 1',
        name: 'John Doe',
        email: 'john@example.com',
        phoneNumber: '+919876543210',
        purpose: 'Inquiry',
        requirement: 'Information',
        overallStatus: 'PROSPECTS',
        lastMessageAt: new Date()
      }
    }),
    prisma.conversation.create({
      data: {
        visitorId: 'visitor-2',
        sessionId: 'session-2',
        geniId,
        title: 'Chat 2',
        name: 'Jane Smith',
        email: 'jane@example.com',
        overallStatus: 'WARM_LEADS',
        lastMessageAt: new Date()
      }
    }),
    prisma.conversation.create({
      data: {
        visitorId: 'visitor-3',
        sessionId: 'session-3',
        geniId,
        title: 'Chat 3',
        overallStatus: 'JUNK',
        lastMessageAt: new Date()
      }
    })
  ]);

  return conversations;
}
```

### Test: List Conversations

```typescript
// test/chatlogs-list.test.ts
import request from 'supertest';
import app from '../src/server';
import { setupTestDb, seedTestData } from './setup';

describe('GET /api/chatlogs/conversations', () => {
  let geniId: string;

  beforeAll(async () => {
    await setupTestDb();
    const convos = await seedTestData();
    geniId = convos[0].geniId;
  });

  it('returns paginated conversations', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, limit: 20 });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data).toBeArray();
    expect(response.body.data.length).toBeGreaterThan(0);
    expect(response.body.pagination).toHaveProperty('nextCursor');
    expect(response.body.pagination).toHaveProperty('hasMore');
  });

  it('filters by status', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, status: 'PROSPECTS' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ overallStatus: 'PROSPECTS' })
      ])
    );
  });

  it('filters by hasContact=true', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, hasContact: 'true' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ 
          email: expect.any(String)
        })
      ])
    );
  });

  it('searches by name', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, searchText: 'John' });

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'John Doe' })
      ])
    );
  });

  it('paginates with cursor', async () => {
    // Get first page
    const page1 = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, limit: 1 });

    expect(page1.body.pagination.hasMore).toBe(true);
    const cursor = page1.body.pagination.nextCursor;

    // Get next page
    const page2 = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, limit: 1, cursor });

    expect(page2.body.data[0].id).not.toBe(page1.body.data[0].id);
  });

  it('returns 400 if geniId missing', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversations');

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
});
```

### Test: Get Single Conversation

```typescript
// test/chatlogs-detail.test.ts
describe('GET /api/chatlogs/conversation/:id', () => {
  let conversationId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    conversationId = convos[0].id;
    
    // Add messages
    await prisma.message.createMany({
      data: [
        { conversationId, role: 'user', content: 'Hi' },
        { conversationId, role: 'assistant', content: 'Hello!' }
      ]
    });
  });

  it('returns conversation with messages', async () => {
    const response = await request(app)
      .get(`/api/chatlogs/conversation/${conversationId}`);

    expect(response.status).toBe(200);
    expect(response.body.conversation).toBeDefined();
    expect(response.body.messages).toBeArray();
    expect(response.body.messages.length).toBe(2);
  });

  it('returns 404 for non-existent conversation', async () => {
    const response = await request(app)
      .get('/api/chatlogs/conversation/invalid-id');

    expect(response.status).toBe(404);
  });
});
```

### Test: Statistics

```typescript
// test/chatlogs-stats.test.ts
describe('GET /api/chatlogs/stats/:geniId', () => {
  let geniId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    geniId = convos[0].geniId;
  });

  it('returns statistics', async () => {
    const response = await request(app)
      .get(`/api/chatlogs/stats/${geniId}`);

    expect(response.status).toBe(200);
    expect(response.body.stats).toHaveProperty('totalConversations', 3);
    expect(response.body.stats).toHaveProperty('totalMessages');
    expect(response.body.stats).toHaveProperty('withContact');
    expect(response.body.stats).toHaveProperty('byStatus');
    expect(response.body.stats.byStatus).toHaveProperty('PROSPECTS');
    expect(response.body.stats.byStatus).toHaveProperty('JUNK');
  });

  it('calculates average messages', async () => {
    const response = await request(app)
      .get(`/api/chatlogs/stats/${geniId}`);

    expect(response.body.stats.averageMessagesPerConversation)
      .toBeLessThanOrEqual(response.body.stats.totalMessages);
  });
});
```

### Test: Update Status

```typescript
// test/chatlogs-update.test.ts
describe('PUT /api/chatlogs/conversation/:id/status', () => {
  let conversationId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    conversationId = convos[0].id;
  });

  it('updates conversation status', async () => {
    const response = await request(app)
      .put(`/api/chatlogs/conversation/${conversationId}/status`)
      .send({ status: 'WARM_LEADS' });

    expect(response.status).toBe(200);
    expect(response.body.updatedConversation.overallStatus)
      .toBe('WARM_LEADS');
  });

  it('validates status value', async () => {
    const response = await request(app)
      .put(`/api/chatlogs/conversation/${conversationId}/status`)
      .send({ status: 'INVALID_STATUS' });

    expect(response.status).toBe(400);
  });
});
```

### Test: Delete Operations

```typescript
// test/chatlogs-delete.test.ts
describe('DELETE /api/chatlogs/conversation/:id', () => {
  let conversationId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    conversationId = convos[2].id; // JUNK status
  });

  it('deletes conversation', async () => {
    const response = await request(app)
      .delete(`/api/chatlogs/conversation/${conversationId}`);

    expect(response.status).toBe(200);
    expect(response.body.deletedConversationId).toBe(conversationId);

    // Verify it's deleted
    const check = await request(app)
      .get(`/api/chatlogs/conversation/${conversationId}`);
    expect(check.status).toBe(404);
  });

  it('cascades delete messages', async () => {
    // Create conversation with messages
    const convo = await prisma.conversation.create({
      data: {
        visitorId: 'visitor-temp',
        sessionId: 'session-temp',
        geniId: 'test-geni',
        title: 'Temp',
        overallStatus: 'JUNK'
      }
    });

    await prisma.message.create({
      data: {
        conversationId: convo.id,
        role: 'user',
        content: 'test'
      }
    });

    // Delete conversation
    await request(app).delete(`/api/chatlogs/conversation/${convo.id}`);

    // Messages should be deleted too
    const messageCount = await prisma.message.count({
      where: { conversationId: convo.id }
    });
    expect(messageCount).toBe(0);
  });
});

describe('POST /api/chatlogs/bulk-delete-junk', () => {
  let geniId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    geniId = convos[0].geniId;
  });

  it('deletes all junk conversations', async () => {
    const response = await request(app)
      .post('/api/chatlogs/bulk-delete-junk')
      .send({ geniId });

    expect(response.status).toBe(200);
    expect(response.body.deletedCount).toBeGreaterThan(0);

    // Verify
    const remaining = await prisma.conversation.count({
      where: { geniId, overallStatus: 'JUNK' }
    });
    expect(remaining).toBe(0);
  });
});
```

### Test: Export

```typescript
// test/chatlogs-export.test.ts
describe('GET /api/chatlogs/export', () => {
  let geniId: string;

  beforeAll(async () => {
    const convos = await seedTestData();
    geniId = convos[0].geniId;
  });

  it('exports conversations as JSON', async () => {
    const response = await request(app)
      .get('/api/chatlogs/export')
      .query({ geniId, format: 'json' });

    expect(response.status).toBe(200);
    expect(response.type).toMatch(/json/);
    expect(response.body).toBeArray();
  });

  it('exports conversations as CSV', async () => {
    const response = await request(app)
      .get('/api/chatlogs/export')
      .query({ geniId, format: 'csv' });

    expect(response.status).toBe(200);
    expect(response.type).toMatch(/csv/);
    expect(response.text).toContain('ID');
    expect(response.text).toContain('Email');
  });

  it('validates format parameter', async () => {
    const response = await request(app)
      .get('/api/chatlogs/export')
      .query({ geniId, format: 'pdf' }); // Invalid

    expect(response.status).toBe(400);
  });
});
```

---

## 🎨 Frontend Component Tests

### Component Test Setup

```typescript
// test/components/setup.ts
import { render, RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from 'react-query';
import React from 'react';

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false }
    }
  });

export function renderWithQueryClient(
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) {
  const testQueryClient = createTestQueryClient();
  const { rerender, ...result } = render(ui, {
    wrapper: ({ children }) => (
      <QueryClientProvider client={testQueryClient}>
        {children}
      </QueryClientProvider>
    ),
    ...options
  });

  return { rerender, ...result };
}
```

### Test: ConversationList Component

```typescript
// test/components/ConversationList.test.tsx
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithQueryClient } from './setup';
import { ConversationList } from '../components/ConversationList';
import * as api from '../api';

jest.mock('../api');

describe('ConversationList', () => {
  const mockConversations = [
    {
      id: '1',
      title: 'Chat 1',
      name: 'John',
      email: 'john@example.com',
      overallStatus: 'PROSPECTS',
      _count: { messages: 5 }
    }
  ];

  beforeEach(() => {
    jest.clearAllMocks();
    (api.fetchConversations as jest.Mock).mockResolvedValue({
      conversations: mockConversations,
      nextCursor: null,
      hasMore: false
    });
  });

  it('renders conversations list', async () => {
    renderWithQueryClient(
      <ConversationList 
        geniId="test-geni" 
        onSelectConversation={jest.fn()} 
      />
    );

    await waitFor(() => {
      expect(screen.getByText('John')).toBeInTheDocument();
    });
  });

  it('filters by status', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <ConversationList geniId="test-geni" />
    );

    const statusFilter = screen.getByRole('combobox', { name: /status/i });
    await user.selectOption(statusFilter, 'PROSPECTS');

    await waitFor(() => {
      expect(api.fetchConversations).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ status: 'PROSPECTS' }),
        null
      );
    });
  });

  it('handles search', async () => {
    const user = userEvent.setup();
    renderWithQueryClient(
      <ConversationList geniId="test-geni" />
    );

    const searchInput = screen.getByPlaceholderText(/search/i);
    await user.type(searchInput, 'John');

    await waitFor(() => {
      expect(api.fetchConversations).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ searchText: 'John' }),
        null
      );
    }, { timeout: 1000 }); // Account for debouncing
  });

  it('handles pagination', async () => {
    const user = userEvent.setup();
    (api.fetchConversations as jest.Mock).mockResolvedValueOnce({
      conversations: mockConversations,
      nextCursor: 'cursor-123',
      hasMore: true
    });

    const { rerender } = renderWithQueryClient(
      <ConversationList geniId="test-geni" />
    );

    const loadMoreBtn = await screen.findByRole('button', { name: /load more/i });
    await user.click(loadMoreBtn);

    expect(api.fetchConversations).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(Object),
      'cursor-123'
    );
  });
});
```

### Test: StatusBadge Component

```typescript
// test/components/StatusBadge.test.tsx
describe('StatusBadge', () => {
  it('displays correct color for each status', () => {
    const statuses = ['JUNK', 'PROSPECTS', 'WARM_LEADS', 'POTENTIAL_CLIENTS', 'CONVERTED_CLIENTS'];
    
    statuses.forEach(status => {
      const { container } = renderWithQueryClient(
        <StatusBadge status={status} />
      );
      
      const badge = container.querySelector(`[data-status="${status}"]`);
      expect(badge).toBeInTheDocument();
    });
  });

  it('shows edit mode when editable', async () => {
    const user = userEvent.setup();
    const onStatusChange = jest.fn();

    renderWithQueryClient(
      <StatusBadge 
        status="PROSPECTS" 
        editable 
        onStatusChange={onStatusChange}
      />
    );

    const editBtn = screen.getByRole('button', { name: /edit/i });
    await user.click(editBtn);

    const select = screen.getByRole('combobox');
    await user.selectOption(select, 'WARM_LEADS');

    expect(onStatusChange).toHaveBeenCalledWith('WARM_LEADS');
  });
});
```

### Test: Dashboard Component

```typescript
// test/components/Dashboard.test.tsx
describe('Dashboard', () => {
  beforeEach(() => {
    (api.fetchStats as jest.Mock).mockResolvedValue({
      stats: {
        totalConversations: 156,
        totalMessages: 1243,
        withContact: 45,
        byStatus: {
          JUNK: 89,
          PROSPECTS: 45
        },
        averageMessagesPerConversation: 7.96
      }
    });
  });

  it('renders all stat cards', async () => {
    renderWithQueryClient(
      <Dashboard geniId="test-geni" />
    );

    await waitFor(() => {
      expect(screen.getByText('Total Chats')).toBeInTheDocument();
      expect(screen.getByText('156')).toBeInTheDocument();
      expect(screen.getByText('Total Messages')).toBeInTheDocument();
      expect(screen.getByText('1243')).toBeInTheDocument();
    });
  });

  it('renders lead pipeline chart', async () => {
    renderWithQueryClient(
      <Dashboard geniId="test-geni" />
    );

    await waitFor(() => {
      expect(screen.getByText('PROSPECTS')).toBeInTheDocument();
      expect(screen.getByText('45')).toBeInTheDocument();
    });
  });

  it('shows quick action buttons', async () => {
    renderWithQueryClient(
      <Dashboard geniId="test-geni" />
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /export/i }))
        .toBeInTheDocument();
      expect(screen.getByRole('button', { name: /delete/i }))
        .toBeInTheDocument();
    });
  });
});
```

---

## 🔄 Integration Tests (API + DB)

```typescript
// test/integration/chatlogs.integration.test.ts
describe('Chatlogs API Integration', () => {
  describe('Full Workflow', () => {
    it('creates conversation, updates status, exports data', async () => {
      // 1. Create conversation
      const convo = await prisma.conversation.create({
        data: {
          visitorId: 'test',
          sessionId: 'test',
          geniId: 'test',
          title: 'Test',
          overallStatus: 'JUNK'
        }
      });

      // 2. Add messages
      await prisma.message.createMany({
        data: [
          { conversationId: convo.id, role: 'user', content: 'Hi' },
          { conversationId: convo.id, role: 'assistant', content: 'Hello' }
        ]
      });

      // 3. List conversations
      const list = await request(app)
        .get('/api/chatlogs/conversations')
        .query({ geniId: 'test' });

      expect(list.body.data.length).toBe(1);

      // 4. Update status
      const update = await request(app)
        .put(`/api/chatlogs/conversation/${convo.id}/status`)
        .send({ status: 'PROSPECTS' });

      expect(update.status).toBe(200);

      // 5. Get statistics
      const stats = await request(app)
        .get('/api/chatlogs/stats/test');

      expect(stats.body.stats.byStatus.PROSPECTS).toBe(1);

      // 6. Export
      const exp = await request(app)
        .get('/api/chatlogs/export')
        .query({ geniId: 'test', format: 'csv' });

      expect(exp.status).toBe(200);
      expect(exp.text).toContain('Test');
    });
  });
});
```

---

## ⚡ Performance Tests

```typescript
// test/performance/pagination.perf.test.ts
describe('Pagination Performance', () => {
  it('handles large dataset efficiently', async () => {
    const geniId = 'perf-test';
    
    // Create 1000 conversations
    const convos = [];
    for (let i = 0; i < 1000; i++) {
      convos.push({
        visitorId: `visitor-${i}`,
        sessionId: `session-${i}`,
        geniId,
        title: `Chat ${i}`,
        overallStatus: i % 5 === 0 ? 'JUNK' : 'PROSPECTS',
        lastMessageAt: new Date()
      });
    }
    
    await prisma.conversation.createMany({ data: convos });

    // Measure query time
    const start = Date.now();
    
    const response = await request(app)
      .get('/api/chatlogs/conversations')
      .query({ geniId, limit: 50 });

    const duration = Date.now() - start;

    expect(duration).toBeLessThan(500); // Should be fast
    expect(response.body.data.length).toBe(50);
  });
});
```

---

## 🎯 Test Execution

### Run All Tests
```bash
npm test

# Or specific suites
npm test -- chatlogs.test.ts
npm test -- components/
npm test -- integration/
npm test -- performance/
```

### With Coverage
```bash
npm test -- --coverage

# Should aim for:
# Statements: > 80%
# Branches: > 75%
# Functions: > 80%
# Lines: > 80%
```

### Watch Mode
```bash
npm test -- --watch
```

---

## 📊 Test Checklist

- [ ] All API endpoints tested
- [ ] All status transitions tested
- [ ] Pagination tested with edge cases
- [ ] Filtering combinations tested
- [ ] Error scenarios tested (404, 400, 500)
- [ ] Database cascades tested
- [ ] Component renders correctly
- [ ] User interactions working
- [ ] API integration verified
- [ ] Performance acceptable
- [ ] Coverage > 80%

---

## 🚀 CI/CD Integration

```yaml
# .github/workflows/test.yml
name: Tests
on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    services:
      postgres:
        image: postgres:15
        env:
          POSTGRES_PASSWORD: postgres
        options: >-
          --health-cmd pg_isready
          --health-interval 10s
          --health-timeout 5s
          --health-retries 5

    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      
      - run: npm ci
      - run: npm run build
      - run: npm test -- --coverage
      - run: npm run test:integration
```

