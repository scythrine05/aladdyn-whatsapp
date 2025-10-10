# Lead Extraction System 🎯

## Overview

The chatbot automatically extracts lead information during conversations using a **single GPT streaming call**. No separate extraction API needed!

## Features

✅ **Single Stream** - Text + Lead data in one GPT call  
✅ **Real-time Streaming** - Chat response streams naturally  
✅ **Automatic DB Save** - Lead data saved in background  
✅ **Smart Status** - Auto-upgrades lead status based on data quality  
✅ **Zero Latency** - No extra API calls or delays  

---

## Database Schema

### Conversation Model (Updated)

```prisma
model Conversation {
  id              String      @id @default(cuid())
  userId          String
  visitorId       String
  sessionId       String
  geniId          String
  title           String?
  
  // Lead extraction fields
  email           String?
  name            String?
  phoneNumber     String?
  purpose         String?
  requirement     String?     @db.Text
  overallStatus   LeadStatus  @default(JUNK)
  meetingDetails  Json?       // For future meeting scheduling
  
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt
  lastMessageAt   DateTime    @default(now())
  
  messages        Message[]
}

enum LeadStatus {
  JUNK
  PROSPECTS
  WARM_LEADS
  POTENTIAL_CLIENTS
  CONVERTED_CLIENTS
}
```

---

## How It Works

### 1. Enhanced System Prompt

The GPT model is instructed to:
- Answer user queries naturally
- Extract lead information from the conversation
- Embed lead data in a special tag at the end

```typescript
content: `You are a helpful AI assistant. Answer the user's query based on the context.

IMPORTANT: While answering, also extract structured lead information 
(name, email, phone, requirement, purpose, company, budget) from the conversation.
At the end of your response, include a JSON block clearly marked with 
<lead_data>...</lead_data> tags.

Example:
<lead_data>{"name":"John Doe","email":"john@example.com","phone":"+919876543210"}</lead_data>

If no lead info is found, use null values.
Context:\n${context}`
```

### 2. Streaming with Lead Detection

During streaming, the system:
- Streams text content to the client
- Detects `<lead_data>` tags
- Captures JSON inside the tags
- Removes tags from the visible response

```typescript
let fullResponse = '';
let leadBuffer = '';
let inLeadBlock = false;

for await (const chunk of stream) {
  const content = chunk.choices[0]?.delta?.content || '';
  
  if (content.includes('<lead_data>')) {
    inLeadBlock = true;
    // Capture lead data, don't stream it
  } else if (content.includes('</lead_data>')) {
    inLeadBlock = false;
    // Parse and send lead data
  } else if (!inLeadBlock) {
    // Stream normal text
    res.write(`data: ${JSON.stringify({ type: 'content', content })}\n\n`);
  }
}
```

### 3. Lead Data Parsing & Sending

After streaming completes:
- Parse the captured JSON
- Send lead data to client
- Save to database in background

```typescript
if (leadBuffer.trim()) {
  const parsedLead = JSON.parse(leadBuffer.trim());
  
  // Send to client
  res.write(`data: ${JSON.stringify({
    type: 'lead',
    lead: parsedLead,
  })}\n\n`);
  
  // Save in background (non-blocking)
  saveMessagesBackground({
    ...messageData,
    leadData: parsedLead,
  });
}
```

---

## API Response Format

### Client Receives Multiple Event Types

```javascript
// 1. Metadata with IDs
{ "type": "metadata", "userId": "...", "conversationId": "...", "sources": [...] }

// 2. Streaming content chunks
{ "type": "content", "content": "Sure, I can help you with..." }
{ "type": "content", "content": " that!" }

// 3. Lead data (if extracted)
{ 
  "type": "lead", 
  "lead": {
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+919876543210",
    "requirement": "Website development",
    "purpose": "Business expansion"
  }
}

// 4. Done signal
{ "type": "done" }
```

---

## Frontend Integration

### Example: Handling SSE Stream

```javascript
const eventSource = new EventSource('/api/agent/chat');

let leadData = null;
let chatResponse = '';

eventSource.addEventListener('message', (event) => {
  const data = JSON.parse(event.data);
  
  switch (data.type) {
    case 'metadata':
      console.log('Conversation ID:', data.conversationId);
      break;
      
    case 'content':
      chatResponse += data.content;
      updateChatUI(data.content); // Stream to UI
      break;
      
    case 'lead':
      leadData = data.lead;
      console.log('Lead extracted:', leadData);
      showLeadNotification(leadData); // Optional: Show lead capture notification
      break;
      
    case 'done':
      eventSource.close();
      saveChatToLocalState(chatResponse, leadData);
      break;
  }
});
```

---

## Database Updates

### Automatic Lead Status Upgrade

The system automatically upgrades lead status:

```typescript
if (leadData) {
  // Update conversation with extracted fields
  if (leadData.name) updateData.name = leadData.name;
  if (leadData.email) updateData.email = leadData.email;
  if (leadData.phone) updateData.phoneNumber = leadData.phone;
  if (leadData.requirement) updateData.requirement = leadData.requirement;
  if (leadData.purpose) updateData.purpose = leadData.purpose;
  
  // Auto-upgrade status if we have contact info
  if (leadData.email || leadData.phone) {
    updateData.overallStatus = 'PROSPECTS';
  }
}
```

### Status Progression

```
JUNK (default)
  ↓ (email or phone captured)
PROSPECTS
  ↓ (requirement defined)
WARM_LEADS
  ↓ (meeting scheduled)
POTENTIAL_CLIENTS
  ↓ (purchase/conversion)
CONVERTED_CLIENTS
```

---

## Benefits

### 🚀 Performance
- **No Extra API Calls** - Single GPT call for everything
- **Zero Latency** - Lead extraction happens during streaming
- **Background Save** - Non-blocking database writes

### 💡 Smart
- **Contextual Extraction** - Uses full conversation history
- **Incremental Updates** - Captures info over multiple messages
- **Auto Status Management** - Smart lead qualification

### 🎯 Cost Effective
- **No Separate Model** - Uses same GPT call
- **Minimal Tokens** - Lead data is compact JSON
- **Efficient Storage** - Only updates changed fields

---

## Example Conversations

### Example 1: Email Capture

**User:** "Hi, I need help with web development"  
**Bot:** "I'd be happy to help! What's your email so I can send you some resources?"  
**User:** "It's john@example.com"  
**Bot:** "Thanks John! What kind of website are you looking to build?"

**Lead Data Extracted:**
```json
{
  "email": "john@example.com",
  "requirement": "web development"
}
```

### Example 2: Full Lead

**User:** "I'm John Doe from Acme Corp, need a new e-commerce site"  
**Bot:** "Great! What's your budget and timeline?"  
**User:** "Around $10k, need it in 2 months. My number is +919876543210"

**Lead Data Extracted:**
```json
{
  "name": "John Doe",
  "company": "Acme Corp",
  "requirement": "e-commerce website",
  "budget": "$10,000",
  "phone": "+919876543210",
  "purpose": "Build e-commerce site in 2 months"
}
```

---

## API Endpoint

### POST /api/agent/chat

**Request:**
```json
{
  "geniId": "geni-abc123",
  "query": "Hi, I need help with web development",
  "conversationId": "optional-conv-id",
  "limit": 5,
  "screen": "1920x1080",
  "language": "en-US"
}
```

**Response:** Server-Sent Events (SSE)

---

## Query Leads

### Get Conversations with Lead Data

```typescript
// Get all prospects
const prospects = await prisma.conversation.findMany({
  where: {
    overallStatus: 'PROSPECTS',
    email: { not: null },
  },
  select: {
    id: true,
    name: true,
    email: true,
    phoneNumber: true,
    requirement: true,
    purpose: true,
    overallStatus: true,
    createdAt: true,
  },
  orderBy: {
    lastMessageAt: 'desc',
  },
});

// Get warm leads with contact info
const warmLeads = await prisma.conversation.findMany({
  where: {
    overallStatus: 'WARM_LEADS',
    OR: [
      { email: { not: null } },
      { phoneNumber: { not: null } },
    ],
  },
});
```

---

## Future Enhancements

- [ ] Meeting scheduling integration (meetingDetails JSON field ready)
- [ ] Lead scoring algorithm
- [ ] Email notification on high-value leads
- [ ] CRM integration hooks
- [ ] Lead export (CSV/Excel)
- [ ] Lead analytics dashboard
- [ ] Auto-follow-up workflows

---

## Testing

### Manual Test

1. Start a new chat: `POST /api/agent/chat`
2. Provide lead info in conversation
3. Check SSE stream for `type: 'lead'` event
4. Verify database: `SELECT * FROM conversations WHERE email IS NOT NULL`

### Example Test Conversation

```bash
# Message 1
{"geniId": "geni-123", "query": "Hi, I need help"}

# Message 2  
{"geniId": "geni-123", "conversationId": "conv-xyz", "query": "My email is test@example.com and I need a website"}

# Check: Lead data should be extracted and saved
```

---

## Troubleshooting

### Lead Data Not Extracted
- Check GPT model includes `<lead_data>` tags in response
- Verify `leadBuffer` is populated during streaming
- Check logs for parsing errors

### Database Not Updating
- Verify background queue is processing
- Check Prisma connection
- Review transaction logs

### Wrong Status Assigned
- Review status upgrade logic in `chatHistoryService.ts`
- Check if email/phone fields are properly populated

---

## Summary

✅ Single GPT call handles chat + lead extraction  
✅ Real-time streaming with hidden lead data  
✅ Automatic database updates in background  
✅ Smart lead status progression  
✅ Zero extra latency or API costs  

🚀 **Production-ready lead generation system!**
