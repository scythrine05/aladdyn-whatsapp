# Database Schema & Queries Guide 🗄️

## Conversation Model - Complete Reference

### Schema Definition
```prisma
model Conversation {
  id                    String      @id @default(cuid())
  userId                String?
  visitorId             String      @db.VarChar(255)
  sessionId             String      @unique @db.VarChar(255)
  geniId                String      @db.VarChar(255)
  title                 String?
  
  // Lead Fields
  email                 String?     @db.VarChar(255)
  name                  String?     @db.VarChar(255)
  phoneNumber           String?     @db.VarChar(20)
  purpose               String?     @db.Text
  requirement           String?     @db.Text
  overallStatus         LeadStatus  @default(JUNK)
  meetingDetails        Json?
  
  // Timestamps & Indexes
  createdAt             DateTime    @default(now())
  updatedAt             DateTime    @updatedAt
  lastMessageAt         DateTime?   @default(now())
  
  // Relations
  messages              Message[]   @relation(onDelete: Cascade)
  
  @@index([visitorId, userId])
  @@index([geniId, visitorId])
  @@index([sessionId])
  @@index([lastMessageAt])
  @@index([overallStatus])
  @@index([email])
  @@fulltext([name, email, purpose])
}

enum LeadStatus {
  JUNK              // Default, no value
  PROSPECTS         // Has contact info
  WARM_LEADS        // Engaged, asking questions
  POTENTIAL_CLIENTS // Ready to buy
  CONVERTED_CLIENTS // Purchased/Converted
}

model Message {
  id              String      @id @default(cuid())
  conversationId  String
  conversation    Conversation @relation(fields: [conversationId], references: [id], onDelete: Cascade)
  role            String      // 'user' or 'assistant'
  content         String      @db.Text
  sources         Json?       // Vector search results
  createdAt       DateTime    @default(now())
  
  @@index([conversationId])
}
```

---

## 🔍 Common Queries with Prisma

### 1. List Conversations with Cursor Pagination

```typescript
async function listConversations(
  geniId: string,
  filters: {
    status?: LeadStatus;
    hasContact?: boolean;
    searchText?: string;
  },
  cursor?: string,
  limit: number = 20
) {
  const where = {
    geniId,
    ...(filters.status && { overallStatus: filters.status }),
    ...(filters.hasContact && {
      OR: [
        { email: { not: null } },
        { phoneNumber: { not: null } }
      ]
    }),
    ...(filters.searchText && {
      OR: [
        { name: { contains: filters.searchText, mode: 'insensitive' } },
        { email: { contains: filters.searchText, mode: 'insensitive' } },
        { phoneNumber: { contains: filters.searchText } },
        { purpose: { contains: filters.searchText, mode: 'insensitive' } }
      ]
    })
  };

  const results = await prisma.conversation.findMany({
    where,
    take: limit + 1, // Get one extra to determine hasMore
    ...(cursor && { skip: 1, cursor: { id: cursor } }),
    orderBy: { lastMessageAt: 'desc' },
    select: {
      id: true,
      title: true,
      name: true,
      email: true,
      phoneNumber: true,
      purpose: true,
      overallStatus: true,
      visitorId: true,
      createdAt: true,
      lastMessageAt: true,
      _count: { select: { messages: true } }
    }
  });

  const hasMore = results.length > limit;
  const conversations = hasMore ? results.slice(0, -1) : results;
  const nextCursor = hasMore ? conversations[conversations.length - 1]?.id : null;

  return { conversations, nextCursor, hasMore };
}
```

### 2. Get Conversation with Messages (Recent First)

```typescript
async function getConversationWithMessages(
  conversationId: string,
  cursor?: string,
  limit: number = 50
) {
  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      title: true,
      name: true,
      email: true,
      phoneNumber: true,
      purpose: true,
      requirement: true,
      overallStatus: true,
      geniId: true,
      createdAt: true,
      lastMessageAt: true
    }
  });

  if (!conversation) throw new Error('Conversation not found');

  // Get messages in chronological order (oldest first)
  const messages = await prisma.message.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'asc' },
    take: limit,
    ...(cursor && { skip: 1, cursor: { id: cursor } }),
    select: {
      id: true,
      role: true,
      content: true,
      sources: true,
      createdAt: true
    }
  });

  return {
    conversation,
    messages,
    total: await prisma.message.count({ where: { conversationId } })
  };
}
```

### 3. Get Statistics for Dashboard

```typescript
async function getStatistics(geniId: string) {
  const [
    totalConversations,
    messages,
    byStatus,
    withEmail,
    withPhone,
    withName,
    totalMessages
  ] = await Promise.all([
    // Total conversations
    prisma.conversation.count({ where: { geniId } }),
    
    // Count messages grouped by conversation
    prisma.message.groupBy({
      by: ['conversationId'],
      where: { conversation: { geniId } },
      _count: true
    }),
    
    // Count by status
    prisma.conversation.groupBy({
      by: ['overallStatus'],
      where: { geniId },
      _count: true
    }),
    
    // With email
    prisma.conversation.count({
      where: { geniId, email: { not: null } }
    }),
    
    // With phone
    prisma.conversation.count({
      where: { geniId, phoneNumber: { not: null } }
    }),
    
    // With name
    prisma.conversation.count({
      where: { geniId, name: { not: null } }
    }),
    
    // Total messages
    prisma.message.count({
      where: { conversation: { geniId } }
    })
  ]);

  const byStatusMap = {};
  byStatus.forEach(status => {
    byStatusMap[status.overallStatus] = status._count;
  });

  const avgMessages = totalMessages / totalConversations;

  return {
    totalConversations,
    totalMessages,
    withContact: await prisma.conversation.count({
      where: {
        geniId,
        OR: [
          { email: { not: null } },
          { phoneNumber: { not: null } }
        ]
      }
    }),
    withEmail,
    withPhone,
    withName,
    byStatus: byStatusMap,
    averageMessagesPerConversation: avgMessages
  };
}
```

### 4. Update Conversation Status

```typescript
async function updateConversationStatus(
  conversationId: string,
  status: LeadStatus
) {
  const updated = await prisma.conversation.update({
    where: { id: conversationId },
    data: { overallStatus: status },
    select: {
      id: true,
      overallStatus: true,
      updatedAt: true
    }
  });

  return updated;
}
```

### 5. Delete Conversation and Messages

```typescript
async function deleteConversation(conversationId: string) {
  // Messages cascade delete automatically
  const deleted = await prisma.conversation.delete({
    where: { id: conversationId },
    select: { id: true, title: true }
  });

  return deleted;
}
```

### 6. Bulk Delete All Junk Conversations

```typescript
async function bulkDeleteJunk(geniId: string) {
  const result = await prisma.conversation.deleteMany({
    where: {
      geniId,
      overallStatus: 'JUNK'
    }
  });

  return {
    deletedCount: result.count,
    timestamp: new Date()
  };
}
```

### 7. Export Conversations (for CSV)

```typescript
async function exportConversations(
  geniId: string,
  filter?: { status?: LeadStatus }
) {
  const conversations = await prisma.conversation.findMany({
    where: {
      geniId,
      ...(filter?.status && { overallStatus: filter.status })
    },
    select: {
      id: true,
      title: true,
      name: true,
      email: true,
      phoneNumber: true,
      purpose: true,
      overallStatus: true,
      createdAt: true,
      lastMessageAt: true,
      _count: { select: { messages: true } }
    },
    orderBy: { lastMessageAt: 'desc' }
  });

  return conversations;
}
```

### 8. Update Lead Data After Chat

```typescript
async function saveLead(
  conversationId: string,
  leadData: {
    email?: string;
    name?: string;
    phoneNumber?: string;
    purpose?: string;
    requirement?: string;
  }
) {
  // Only update fields that have values
  const updateData: any = {};
  
  if (leadData.email) updateData.email = leadData.email;
  if (leadData.name) updateData.name = leadData.name;
  if (leadData.phoneNumber) updateData.phoneNumber = leadData.phoneNumber;
  if (leadData.purpose) updateData.purpose = leadData.purpose;
  if (leadData.requirement) updateData.requirement = leadData.requirement;
  
  // Auto-upgrade to PROSPECTS if contact info provided
  if (updateData.email || updateData.phoneNumber) {
    updateData.overallStatus = 'PROSPECTS';
  }

  const updated = await prisma.conversation.update({
    where: { id: conversationId },
    data: updateData,
    select: {
      id: true,
      email: true,
      name: true,
      overallStatus: true
    }
  });

  return updated;
}
```

### 9. Find or Create Conversation

```typescript
async function findOrCreateConversation(
  visitorId: string,
  sessionId: string,
  geniId: string,
  conversationId?: string
) {
  // If conversationId provided, use it
  if (conversationId) {
    return await prisma.conversation.findUnique({
      where: { id: conversationId }
    });
  }

  // Try to find by sessionId
  let conversation = await prisma.conversation.findUnique({
    where: { sessionId }
  });

  // If not found, create new
  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        visitorId,
        sessionId,
        geniId,
        title: 'New Conversation',
        lastMessageAt: new Date()
      }
    });
  }

  return conversation;
}
```

### 10. Search Conversations

```typescript
async function searchConversations(
  geniId: string,
  searchTerm: string,
  limit: number = 20
) {
  const results = await prisma.conversation.findMany({
    where: {
      geniId,
      OR: [
        { name: { contains: searchTerm, mode: 'insensitive' } },
        { email: { contains: searchTerm, mode: 'insensitive' } },
        { phoneNumber: { contains: searchTerm } },
        { purpose: { contains: searchTerm, mode: 'insensitive' } }
      ]
    },
    take: limit,
    select: {
      id: true,
      title: true,
      name: true,
      email: true,
      overallStatus: true,
      createdAt: true
    }
  });

  return results;
}
```

---

## 📊 Query Performance Tips

### Index Usage
```sql
-- Indexes are defined in schema.prisma
-- Query planner benefits from:
CREATE INDEX idx_conversation_geniId_visitorId ON "Conversation"("geniId", "visitorId");
CREATE INDEX idx_conversation_lastMessageAt ON "Conversation"("lastMessageAt");
CREATE INDEX idx_conversation_overallStatus ON "Conversation"("overallStatus");
CREATE INDEX idx_conversation_email ON "Conversation"("email");
CREATE INDEX idx_message_conversationId ON "Message"("conversationId");
```

### Avoid N+1 Queries
```typescript
// ❌ BAD: N+1 query problem
const convos = await prisma.conversation.findMany({ where: { geniId } });
for (const convo of convos) {
  const messages = await prisma.message.findMany({
    where: { conversationId: convo.id }
  });
}

// ✅ GOOD: Single query with relation
const convos = await prisma.conversation.findMany({
  where: { geniId },
  include: { messages: true }
});
```

### Cursor Pagination Optimization
```typescript
// ✅ BEST: Cursor-based pagination
const results = await prisma.conversation.findMany({
  where: { geniId },
  take: limit + 1,
  ...(cursor && { skip: 1, cursor: { id: cursor } }),
  orderBy: { lastMessageAt: 'desc' }
});

// ❌ AVOID: Offset-based pagination
const results = await prisma.conversation.findMany({
  where: { geniId },
  skip: (page - 1) * limit,
  take: limit
});
```

### Batch Operations
```typescript
// ✅ GOOD: Update multiple conversations
const result = await prisma.conversation.updateMany({
  where: { geniId, overallStatus: 'JUNK' },
  data: { overallStatus: 'PROSPECTS' }
});

// ❌ AVOID: Update in loop
for (const id of conversionIds) {
  await prisma.conversation.update({
    where: { id },
    data: { overallStatus: 'PROSPECTS' }
  });
}
```

---

## 🛠️ Raw SQL Queries (if needed)

### Complex Lead Analysis
```sql
SELECT 
  overall_status,
  COUNT(*) as count,
  ROUND(AVG(message_count), 2) as avg_messages,
  COUNT(CASE WHEN email IS NOT NULL THEN 1 END) as with_email
FROM (
  SELECT 
    c.id,
    c.overall_status,
    c.email,
    COUNT(m.id) as message_count
  FROM conversations c
  LEFT JOIN messages m ON c.id = m.conversation_id
  WHERE c.geni_id = $1
  GROUP BY c.id
) sub
GROUP BY overall_status
ORDER BY count DESC;
```

### Time-based Analytics
```sql
SELECT 
  DATE(created_at) as date,
  COUNT(*) as new_conversations,
  COUNT(DISTINCT visitor_id) as unique_visitors
FROM conversations
WHERE geni_id = $1 AND created_at >= NOW() - INTERVAL '30 days'
GROUP BY DATE(created_at)
ORDER BY date DESC;
```

---

## 🔄 Transaction Example

```typescript
async function convertLeadWithAudit(
  conversationId: string,
  notes: string
) {
  const result = await prisma.$transaction(async (tx) => {
    // Update conversation status
    const conversation = await tx.conversation.update({
      where: { id: conversationId },
      data: { overallStatus: 'CONVERTED_CLIENTS' }
    });

    // Log audit event (if you have audit table)
    // await tx.auditLog.create({
    //   data: {
    //     conversationId,
    //     action: 'STATUS_CHANGE',
    //     newStatus: 'CONVERTED_CLIENTS',
    //     notes
    //   }
    // });

    return conversation;
  });

  return result;
}
```

---

## 📈 Analytics Queries

### Lead Conversion Funnel
```typescript
async function getConversionFunnel(geniId: string) {
  const statuses = ['JUNK', 'PROSPECTS', 'WARM_LEADS', 'POTENTIAL_CLIENTS', 'CONVERTED_CLIENTS'];
  
  const funnel = await Promise.all(
    statuses.map(status =>
      prisma.conversation.count({
        where: { geniId, overallStatus: status }
      })
    )
  );

  return statuses.map((status, idx) => ({
    status,
    count: funnel[idx],
    percentage: (funnel[idx] / funnel[0]) * 100 // % of initial
  }));
}
```

### Top Engaged Conversations
```typescript
async function getTopEngagements(geniId: string, limit: number = 10) {
  return await prisma.conversation.findMany({
    where: { geniId },
    orderBy: { messages: { _count: 'desc' } },
    take: limit,
    select: {
      id: true,
      title: true,
      name: true,
      email: true,
      _count: { select: { messages: true } },
      createdAt: true
    }
  });
}
```

---

## 🔐 Data Privacy & GDPR

### Delete Personal Data
```typescript
async function deletePersonalData(visitorId: string) {
  // Mark conversations as anonymized
  const result = await prisma.conversation.updateMany({
    where: { visitorId },
    data: {
      name: null,
      email: null,
      phoneNumber: null
    }
  });

  return result;
}
```

### Export Personal Data (GDPR)
```typescript
async function exportPersonalData(visitorId: string) {
  const conversations = await prisma.conversation.findMany({
    where: { visitorId },
    include: { messages: true }
  });

  return JSON.stringify(conversations, null, 2);
}
```

---

## 📚 Related Files

- `/src/routes/chatlogs.ts` - API implementations using these queries
- `/prisma/schema.prisma` - Schema definition
- `/CHATLOGS-API.md` - API documentation
- `/ADMIN-PANEL-GUIDE.md` - Frontend implementation guide
