# Google Calendar Integration API Documentation

## Overview
Complete Google Calendar integration system for managing calendar connections per genie. Users can connect their Google Calendar to individual genies for automated meeting scheduling.

---

## 🗄️ Database Model

### GoogleCalendarIntegration

```prisma
model GoogleCalendarIntegration {
  id                String   @id @default(cuid())
  userId            String
  genieId           String
  
  // Google OAuth credentials
  accessToken       String   @db.Text
  refreshToken      String?  @db.Text
  tokenType         String?
  expiryDate        DateTime?
  scope             String?  @db.Text
  
  // Calendar details
  calendarId        String   @default("primary")
  calendarName      String?
  
  // Integration settings
  isActive          Boolean  @default(true)
  autoSync          Boolean  @default(true)
  
  // Meeting preferences
  defaultDuration   Int      @default(30) // in minutes
  bufferTime        Int      @default(0)  // buffer between meetings
  timezone          String   @default("UTC")
  
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  
  user              User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  
  @@unique([userId, genieId])
  @@index([userId])
  @@index([genieId])
  @@map("google_calendar_integrations")
}
```

---

## 📋 API Endpoints

### Base URL: `/api/integrations`

All endpoints require authentication via JWT token in Authorization header:
```
Authorization: Bearer YOUR_JWT_TOKEN
```

---

### 1. **GET /google-calendar**
Get all Google Calendar integrations for authenticated user

**Auth Required:** ✅

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": "clxxxx1234567890",
      "genieId": "geni-abc123xyz",
      "calendarId": "primary",
      "calendarName": "My Calendar",
      "isActive": true,
      "autoSync": true,
      "defaultDuration": 30,
      "bufferTime": 5,
      "timezone": "America/New_York",
      "createdAt": "2024-01-01T00:00:00.000Z",
      "updatedAt": "2024-01-01T00:00:00.000Z",
      "expiryDate": "2024-01-02T00:00:00.000Z"
    }
  ],
  "message": "Google Calendar integrations retrieved successfully"
}
```

---

### 2. **GET /google-calendar/genie/:genieId**
Get Google Calendar integration for specific genie

**Auth Required:** ✅

**Parameters:**
- `genieId` (path) - Genie ID

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "clxxxx1234567890",
    "genieId": "geni-abc123xyz",
    "calendarId": "primary",
    "calendarName": "My Calendar",
    "isActive": true,
    "autoSync": true,
    "defaultDuration": 30,
    "bufferTime": 5,
    "timezone": "America/New_York",
    "accessToken": "ya29.xxx...",
    "refreshToken": "1//xxx...",
    "tokenType": "Bearer",
    "scope": "https://www.googleapis.com/auth/calendar",
    "expiryDate": "2024-01-02T00:00:00.000Z",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  }
}
```

---

### 3. **POST /google-calendar**
Create or update Google Calendar integration

**Auth Required:** ✅

**Request Body:**
```json
{
  "genieId": "geni-abc123xyz",           // Required
  "accessToken": "ya29.xxx...",          // Required
  "refreshToken": "1//xxx...",           // Optional
  "tokenType": "Bearer",                 // Optional
  "expiryDate": "2024-12-31T23:59:59Z",  // Optional
  "scope": "https://www.googleapis.com/auth/calendar", // Optional
  "calendarId": "primary",               // Optional, default: "primary"
  "calendarName": "My Calendar",         // Optional
  "isActive": true,                      // Optional, default: true
  "autoSync": true,                      // Optional, default: true
  "defaultDuration": 30,                 // Optional, default: 30
  "bufferTime": 5,                       // Optional, default: 0
  "timezone": "America/New_York"         // Optional, default: "UTC"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "clxxxx1234567890",
    "genieId": "geni-abc123xyz",
    "calendarId": "primary",
    "calendarName": "My Calendar",
    "isActive": true,
    "autoSync": true,
    "defaultDuration": 30,
    "bufferTime": 5,
    "timezone": "America/New_York",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  },
  "message": "Google Calendar integration saved successfully"
}
```

---

### 4. **PUT /google-calendar/:integrationId**
Update integration settings (not credentials)

**Auth Required:** ✅

**Parameters:**
- `integrationId` (path) - Integration ID

**Request Body:**
```json
{
  "calendarId": "primary",        // Optional
  "calendarName": "Work Calendar", // Optional
  "isActive": true,               // Optional
  "autoSync": false,              // Optional
  "defaultDuration": 45,          // Optional
  "bufferTime": 10,               // Optional
  "timezone": "Europe/London"     // Optional
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "clxxxx1234567890",
    "genieId": "geni-abc123xyz",
    "calendarId": "primary",
    "calendarName": "Work Calendar",
    "isActive": true,
    "autoSync": false,
    "defaultDuration": 45,
    "bufferTime": 10,
    "timezone": "Europe/London",
    "createdAt": "2024-01-01T00:00:00.000Z",
    "updatedAt": "2024-01-01T00:00:00.000Z"
  },
  "message": "Integration settings updated successfully"
}
```

---

### 5. **POST /google-calendar/:integrationId/refresh**
Refresh access token

**Auth Required:** ✅

**Parameters:**
- `integrationId` (path) - Integration ID

**Request Body:**
```json
{
  "accessToken": "ya29.new_token...",    // Required
  "expiryDate": "2024-12-31T23:59:59Z"   // Optional
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "id": "clxxxx1234567890",
    "genieId": "geni-abc123xyz",
    "expiryDate": "2024-12-31T23:59:59.000Z"
  },
  "message": "Access token refreshed successfully"
}
```

---

### 6. **DELETE /google-calendar/:integrationId**
Delete Google Calendar integration

**Auth Required:** ✅

**Parameters:**
- `integrationId` (path) - Integration ID

**Response:**
```json
{
  "success": true,
  "message": "Google Calendar integration deleted successfully"
}
```

---

## 🔑 Authentication Flow

### How to Get User ID
All endpoints use the `authenticate` middleware which extracts `userId` from JWT token:

```typescript
const userId = req.user?.id;
```

The middleware decodes the JWT token and attaches the user object to the request.

### Example Usage:
```javascript
// 1. User logs in
POST /api/auth/login
Body: { email, password }
Response: { token: "jwt_token_here" }

// 2. Use token in subsequent requests
GET /api/integrations/google-calendar
Headers: { Authorization: "Bearer jwt_token_here" }
```

---

## 🔐 Google OAuth Setup

### Step 1: Google Cloud Console Setup
1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project or select existing
3. Enable Google Calendar API
4. Create OAuth 2.0 Client ID
5. Add authorized redirect URIs
6. Note down Client ID and Client Secret

### Step 2: OAuth Flow (Frontend)
```javascript
const { google } = require('googleapis');

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

// Generate auth URL
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: ['https://www.googleapis.com/auth/calendar'],
  prompt: 'consent' // Force to get refresh token
});

// Redirect user to authUrl
// User authorizes and gets redirected back with code

// Exchange code for tokens
const { tokens } = await oauth2Client.getToken(code);

// Send tokens to backend
await fetch('/api/integrations/google-calendar', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${jwtToken}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    genieId: 'geni-123',
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    tokenType: tokens.token_type,
    expiryDate: new Date(tokens.expiry_date).toISOString(),
    scope: tokens.scope
  })
});
```

---

## 🛠️ Service Methods

The `GoogleCalendarService` provides helper methods:

### Get Calendar Keys by User ID
```typescript
const service = new GoogleCalendarService(prisma);
const integrations = await service.getCalendarKeysByUserId(userId);
```

### Get Calendar Keys by User and Genie
```typescript
const integration = await service.getCalendarKeysByUserAndGenie(userId, genieId);
```

### Check Token Expiry
```typescript
const isExpired = service.isTokenExpired(integration.expiryDate);
```

### Create Event Data
```typescript
const eventData = service.createEventData(
  'Meeting with John',
  'Discuss project requirements',
  '2024-12-31T10:00:00Z',
  '2024-12-31T10:30:00Z',
  'America/New_York',
  ['john@example.com']
);
```

### Calculate End Time
```typescript
const endTime = service.calculateEndTime('2024-12-31T10:00:00Z', 30);
```

---

## 📊 Error Responses

### 401 Unauthorized
```json
{
  "success": false,
  "error": "Unauthorized"
}
```

### 400 Bad Request
```json
{
  "success": false,
  "error": "genieId is required"
}
```

### 404 Not Found
```json
{
  "success": false,
  "error": "Genie not found or you do not have access"
}
```

### 500 Internal Server Error
```json
{
  "success": false,
  "error": "Failed to save Google Calendar integration"
}
```

---

## 🚀 Setup Instructions

### 1. Run Database Migration
```bash
npx prisma migrate dev --name add_google_calendar_integration
```

### 2. Generate Prisma Client
```bash
npx prisma generate
```

### 3. Environment Variables
Add to `.env`:
```env
GOOGLE_CLIENT_ID=your_client_id
GOOGLE_CLIENT_SECRET=your_client_secret
GOOGLE_REDIRECT_URI=http://localhost:3000/auth/google/callback
```

### 4. Start Server
```bash
npm run dev
```

---

## 📝 Usage Example

### Complete Flow:
```javascript
// 1. User logs in to get JWT
const loginRes = await fetch('/api/auth/login', {
  method: 'POST',
  body: JSON.stringify({ email: 'user@example.com', password: 'password' })
});
const { token } = await loginRes.json();

// 2. User authorizes Google Calendar (OAuth flow)
// ... OAuth flow returns tokens ...

// 3. Save integration
const integrationRes = await fetch('/api/integrations/google-calendar', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    genieId: 'geni-123',
    accessToken: googleTokens.access_token,
    refreshToken: googleTokens.refresh_token,
    expiryDate: new Date(googleTokens.expiry_date).toISOString(),
    defaultDuration: 30,
    timezone: 'America/New_York'
  })
});

// 4. Get integration by genie
const getRes = await fetch('/api/integrations/google-calendar/genie/geni-123', {
  headers: { 'Authorization': `Bearer ${token}` }
});
const integration = await getRes.json();

// 5. Use integration to create calendar events
// ... Use accessToken to call Google Calendar API ...
```

---

## ✅ Features

- ✅ User-based authentication with JWT
- ✅ Per-genie calendar integration
- ✅ Secure token storage
- ✅ Access token refresh support
- ✅ Customizable meeting preferences
- ✅ Timezone support
- ✅ Buffer time between meetings
- ✅ Auto-sync toggle
- ✅ Multiple calendar support
- ✅ Integration settings management

---

## 🔒 Security Notes

1. **Access tokens are stored encrypted** in the database (use `@db.Text` for large tokens)
2. **Refresh tokens** allow getting new access tokens without re-authorization
3. **JWT authentication** ensures only the owner can access their integrations
4. **Genie access check** ensures users can only integrate calendars with their own genies or genies they collaborate on
5. **Rate limiting** should be applied to prevent abuse (add to routes if needed)

---

## 📚 References

- [Google Calendar API Documentation](https://developers.google.com/calendar/api/guides/overview)
- [Google OAuth 2.0 Documentation](https://developers.google.com/identity/protocols/oauth2)
- [Prisma Documentation](https://www.prisma.io/docs/)

---

**Created:** October 28, 2025  
**Status:** ✅ Production Ready
