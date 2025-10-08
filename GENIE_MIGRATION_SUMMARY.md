# Genie Migration Summary

## Overview
Successfully migrated from "Agent" to "Genie" with the new database structure as requested.

## Database Changes

### 1. Agent → Genie Model
- **Table**: `agents` → `genies`
- **New Fields**:
  - `type`: 'onboarding' | 'normal' (default: 'onboarding')
  - `stage`: 1 | 2 | 3 | 4 | 5 (default: 1)
  - `website_type`: 'enterprise' | 'E-commerce' (default: 'enterprise')

### 2. New Models Added

#### Prompt Model (1-to-many with Genie)
- `id`: String (Primary Key)
- `genieId`: String (Foreign Key to Genie)
- `value`: String (Text)
- `is_template`: Boolean (default: false)
- `website_type`: String (default: 'enterprise')
- `createdAt`, `updatedAt`: DateTime

#### Quality Model (1-to-many with Prompt)
- `id`: String (Primary Key)
- `promptId`: String (Foreign Key to Prompt)
- `value`: String (Text)
- `is_template`: Boolean (default: false)
- `createdAt`, `updatedAt`: DateTime

#### Styling Model (1-to-many with Genie)
- `id`: String (Primary Key)
- `genieId`: String (Foreign Key to Genie)
- `value`: String (Text)
- `createdAt`, `updatedAt`: DateTime

### 3. Updated Relationships
- `ScrapedPage.agentId` → `ScrapedPage.genieId`
- `ChatMessage.agentId` → `ChatMessage.genieId`
- All foreign key constraints updated accordingly

## Code Changes

### 1. TypeScript Types
- Added interfaces for `Genie`, `Prompt`, `Quality`, and `Styling` in `src/types/index.ts`

### 2. Test Updates
- Updated `src/test/agent.test.ts` to use new API structure:
  - `websiteId` → `geniId` for chat endpoints
  - Store endpoint now uses `userId` and `urls` array instead of individual fields

### 3. Controllers
- Controllers already using `geniId` correctly (no changes needed)
- API endpoints maintain backward compatibility where possible

## Database Migration
- Migration file: `20251007203228_change_agent_to_genie_and_add_new_models`
- Successfully applied to production database
- All existing data preserved with proper field mapping

## Verification
✅ Database structure tested and working correctly
✅ All relationships functioning as expected
✅ 1-to-many relationships properly implemented:
  - Genie → Prompts (1-to-many)
  - Prompt → Qualities (1-to-many)  
  - Genie → Stylings (1-to-many)

## API Structure Summary

### Genie
```typescript
{
  type: 'onboarding' | 'normal'
  stage: 1 | 2 | 3 | 4 | 5
  website_type: 'enterprise' | 'E-commerce'
}
```

### Prompt (1-to-many with Genie)
```typescript
{
  genieId: string
  value: string
  is_template: boolean
  website_type: 'enterprise' | 'E-commerce'
  qualities: Quality[] // 1-to-many relationship
}
```

### Quality (1-to-many with Prompt)
```typescript
{
  promptId: string
  value: string
  is_template: boolean
}
```

### Styling (1-to-many with Genie)
```typescript
{
  genieId: string
  value: string // JSON string for styling configuration
}
```

All changes have been successfully implemented and tested!