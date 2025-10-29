# 🔄 Google Calendar Integration - Visual Flow

## 📊 Complete Flow Diagram

```
┌─────────────────────────────────────────────────────────────────────┐
│                    GOOGLE CALENDAR INTEGRATION                       │
│                         Complete Flow                                │
└─────────────────────────────────────────────────────────────────────┘

┌──────────────┐
│   STEP 1:    │
│ Google Setup │
└──────┬───────┘
       │
       ▼
┌──────────────────────────────────────────────────────┐
│ 1. Go to Google Cloud Console                        │
│ 2. Create Project: "Aladdyn Calendar Integration"    │
│ 3. Enable "Google Calendar API"                      │
│ 4. Create OAuth 2.0 Client ID                        │
│ 5. Configure OAuth Consent Screen                    │
│ 6. Add Redirect URIs                                 │
│ 7. Get Client ID & Secret                           │
└──────────────────────┬───────────────────────────────┘
                       │
                       ▼
              ┌────────────────┐
              │   STEP 2:      │
              │ Backend Setup  │
              └───────┬────────┘
                      │
                      ▼
┌─────────────────────────────────────────────────────────┐
│ 1. Install: npm install googleapis                      │
│ 2. Add to .env:                                         │
│    GOOGLE_CLIENT_ID=...                                 │
│    GOOGLE_CLIENT_SECRET=...                             │
│    GOOGLE_REDIRECT_URI=http://localhost:3000/callback   │
└─────────────────────┬───────────────────────────────────┘
                      │
                      ▼
             ┌─────────────────┐
             │   STEP 3:       │
             │ OAuth Flow      │
             └────────┬────────┘
                      │
         ┌────────────┴────────────┐
         ▼                         ▼
┌──────────────────┐      ┌──────────────────┐
│   FRONTEND       │      │    BACKEND       │
└────────┬─────────┘      └─────────┬────────┘
         │                          │
         │  1. Generate OAuth URL   │
         │  ─────────────────────▶  │
         │                          │
         │  2. Redirect to Google   │
         │  ─────────────────────▶  │
         │                          │
    ┌────┴─────┐                   │
    │  GOOGLE  │                   │
    │  OAUTH   │                   │
    └────┬─────┘                   │
         │                          │
         │  3. User Authorizes      │
         │                          │
         │  4. Redirect with code   │
         │  ─────────────────────▶  │
         │                          │
         │  5. Exchange code        │
         │  ─────────────────────▶  │
         │                          │
         │  6. Return tokens        │
         │  ◀─────────────────────  │
         │                          │
         │  7. Save to DB via API   │
         │  ─────────────────────▶  │
         │                          │
         ▼                          ▼
┌─────────────────────────────────────────┐
│     INTEGRATION SAVED IN DATABASE       │
└─────────────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────────────┐
│     NOW READY TO USE CALENDAR API       │
└─────────────────────────────────────────┘
```

---

## 🔐 OAuth Flow Details

```
USER                 FRONTEND              BACKEND              GOOGLE
 │                      │                     │                   │
 │  1. Click "Connect"  │                     │                   │
 │ ──────────────────▶  │                     │                   │
 │                      │                     │                   │
 │                      │  2. Generate URL    │                   │
 │                      │  (with client_id,   │                   │
 │                      │   redirect_uri,     │                   │
 │                      │   scope)            │                   │
 │                      │                     │                   │
 │  3. Redirect to Google OAuth              │                   │
 │ ──────────────────────────────────────────────────────────▶   │
 │                      │                     │                   │
 │                      │                     │  4. Show consent  │
 │  ◀─────────────────────────────────────────────────────────   │
 │                      │                     │                   │
 │  5. User authorizes  │                     │                   │
 │ ──────────────────────────────────────────────────────────▶   │
 │                      │                     │                   │
 │  6. Redirect with authorization code      │                   │
 │  (http://localhost:3000/callback?code=4/0Adeu5BW...)          │
 │ ◀─────────────────────────────────────────────────────────    │
 │                      │                     │                   │
 │                      │  7. Send code       │                   │
 │                      │ ──────────────────▶ │                   │
 │                      │                     │                   │
 │                      │                     │  8. Exchange code │
 │                      │                     │  for tokens       │
 │                      │                     │ ─────────────────▶│
 │                      │                     │                   │
 │                      │                     │  9. Return tokens │
 │                      │                     │ ◀─────────────────│
 │                      │                     │                   │
 │                      │                     │  10. POST /api/   │
 │                      │                     │   integrations/   │
 │                      │                     │   google-calendar │
 │                      │                     │ (Save to DB)      │
 │                      │                     │                   │
 │                      │  11. Success        │                   │
 │                      │ ◀─────────────────  │                   │
 │                      │                     │                   │
 │  12. Show success    │                     │                   │
 │ ◀─────────────────   │                     │                   │
 │                      │                     │                   │
```

---

## 📅 Using Calendar API Flow

```
CHATBOT               BACKEND              DATABASE           GOOGLE CALENDAR
   │                     │                     │                      │
   │  1. User requests   │                     │                      │
   │  meeting            │                     │                      │
   │ ──────────────────▶ │                     │                      │
   │                     │                     │                      │
   │                     │  2. Get integration │                      │
   │                     │  GET /api/          │                      │
   │                     │  integrations/      │                      │
   │                     │  google-calendar/   │                      │
   │                     │  genie/:genieId     │                      │
   │                     │ ──────────────────▶ │                      │
   │                     │                     │                      │
   │                     │  3. Return tokens   │                      │
   │                     │ ◀──────────────────  │                      │
   │                     │                     │                      │
   │                     │  4. Check if token  │                      │
   │                     │  is expired         │                      │
   │                     │                     │                      │
   │                     │  5. If expired,     │                      │
   │                     │  refresh token      │                      │
   │                     │ ──────────────────────────────────────────▶│
   │                     │                     │                      │
   │                     │  6. Return new      │                      │
   │                     │  access token       │                      │
   │                     │ ◀──────────────────────────────────────────│
   │                     │                     │                      │
   │                     │  7. Update token    │                      │
   │                     │  POST /api/         │                      │
   │                     │  integrations/      │                      │
   │                     │  :id/refresh        │                      │
   │                     │ ──────────────────▶ │                      │
   │                     │                     │                      │
   │                     │  8. Create event    │                      │
   │                     │  using access token │                      │
   │                     │ ──────────────────────────────────────────▶│
   │                     │                     │                      │
   │                     │  9. Event created   │                      │
   │                     │ ◀──────────────────────────────────────────│
   │                     │                     │                      │
   │                     │  10. Save meeting   │                      │
   │                     │  details to         │                      │
   │                     │  conversation       │                      │
   │                     │ ──────────────────▶ │                      │
   │                     │                     │                      │
   │  11. Confirm        │                     │                      │
   │  meeting to user    │                     │                      │
   │ ◀─────────────────  │                     │                      │
   │                     │                     │                      │
```

---

## 🗂️ Data Flow

```
┌──────────────────────────────────────────────────────────────┐
│                      GOOGLE OAUTH                             │
│                                                               │
│  ┌──────────────┐                                            │
│  │ User clicks  │                                            │
│  │ "Connect"    │                                            │
│  └──────┬───────┘                                            │
│         │                                                     │
│         ▼                                                     │
│  ┌──────────────────────────────────────┐                   │
│  │ Redirect to Google OAuth URL          │                   │
│  │ with:                                 │                   │
│  │ - client_id                           │                   │
│  │ - redirect_uri                        │                   │
│  │ - scope: calendar                     │                   │
│  │ - access_type: offline                │                   │
│  │ - prompt: consent                     │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
│         ▼                                                     │
│  ┌──────────────────────────────────────┐                   │
│  │ User Authorizes                       │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
│         ▼                                                     │
│  ┌──────────────────────────────────────┐                   │
│  │ Redirect back with code               │                   │
│  │ ?code=4/0Adeu5BW...                  │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
└─────────┼─────────────────────────────────────────────────────┘
          │
          ▼
┌──────────────────────────────────────────────────────────────┐
│                      BACKEND EXCHANGE                         │
│                                                               │
│  ┌──────────────────────────────────────┐                   │
│  │ Exchange code for tokens              │                   │
│  │ POST to Google Token endpoint         │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
│         ▼                                                     │
│  ┌──────────────────────────────────────┐                   │
│  │ Receive tokens:                       │                   │
│  │ {                                     │                   │
│  │   access_token: "ya29.a0...",        │                   │
│  │   refresh_token: "1//0g...",         │                   │
│  │   token_type: "Bearer",               │                   │
│  │   expiry_date: 1638360000000,        │                   │
│  │   scope: "...calendar"                │                   │
│  │ }                                     │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
└─────────┼─────────────────────────────────────────────────────┘
          │
          ▼
┌──────────────────────────────────────────────────────────────┐
│                    SAVE TO DATABASE                           │
│                                                               │
│  ┌──────────────────────────────────────┐                   │
│  │ POST /api/integrations/               │                   │
│  │      google-calendar                  │                   │
│  │                                       │                   │
│  │ Body: {                               │                   │
│  │   genieId: "geni-123",               │                   │
│  │   accessToken: "ya29...",            │                   │
│  │   refreshToken: "1//0g...",          │                   │
│  │   expiryDate: "2024-10-29...",       │                   │
│  │   calendarId: "primary",              │                   │
│  │   defaultDuration: 30,                │                   │
│  │   timezone: "America/New_York"        │                   │
│  │ }                                     │                   │
│  └──────┬───────────────────────────────┘                   │
│         │                                                     │
│         ▼                                                     │
│  ┌──────────────────────────────────────┐                   │
│  │ Saved in google_calendar_integrations │                   │
│  │ table with userId from JWT            │                   │
│  └──────────────────────────────────────┘                   │
│                                                               │
└───────────────────────────────────────────────────────────────┘
```

---

## 🎯 Key Components

```
┌─────────────────────────────────────────────────────────────┐
│                    COMPONENT BREAKDOWN                       │
└─────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────┐
│  GOOGLE CLOUD CONSOLE                                        │
│  ─────────────────────────────────────────────────────────  │
│  • Project: Aladdyn Calendar Integration                     │
│  • API: Google Calendar API (Enabled)                        │
│  • OAuth 2.0 Client:                                         │
│    - Client ID: 123456789-abc...apps.googleusercontent.com  │
│    - Client Secret: GOCSPX-abc123...                        │
│    - Redirect URIs: http://localhost:3000/callback           │
│  • Scopes: https://www.googleapis.com/auth/calendar         │
└──────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│  ENVIRONMENT VARIABLES (.env)                                │
│  ─────────────────────────────────────────────────────────  │
│  GOOGLE_CLIENT_ID=...                                        │
│  GOOGLE_CLIENT_SECRET=...                                    │
│  GOOGLE_REDIRECT_URI=http://localhost:3000/callback          │
│  DATABASE_URL=postgresql://...                               │
│  JWT_SECRET=...                                              │
└──────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│  DATABASE (PostgreSQL)                                       │
│  ─────────────────────────────────────────────────────────  │
│  Table: google_calendar_integrations                         │
│  Fields:                                                     │
│  • id (Primary Key)                                          │
│  • userId (Foreign Key → users.id)                          │
│  • genieId (String)                                          │
│  • accessToken (Text, encrypted)                            │
│  • refreshToken (Text, encrypted)                           │
│  • expiryDate (DateTime)                                     │
│  • calendarId (String, default: "primary")                  │
│  • defaultDuration (Int, default: 30)                       │
│  • timezone (String, default: "UTC")                        │
│  • isActive (Boolean)                                        │
│  • createdAt, updatedAt                                      │
│                                                              │
│  Indexes:                                                    │
│  • userId                                                    │
│  • genieId                                                   │
│  • (userId, genieId) UNIQUE                                 │
└──────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌──────────────────────────────────────────────────────────────┐
│  API ENDPOINTS                                               │
│  ─────────────────────────────────────────────────────────  │
│  POST   /api/integrations/google-calendar                    │
│  GET    /api/integrations/google-calendar                    │
│  GET    /api/integrations/google-calendar/genie/:genieId    │
│  PUT    /api/integrations/google-calendar/:id               │
│  DELETE /api/integrations/google-calendar/:id               │
│  POST   /api/integrations/google-calendar/:id/refresh       │
│                                                              │
│  Authentication: JWT Bearer token                            │
│  Authorization: User can only access own integrations        │
└──────────────────────────────────────────────────────────────┘
```

---

## ✅ Verification Checklist

```
☐ Google Cloud Project created
☐ Google Calendar API enabled
☐ OAuth 2.0 Client created
☐ Client ID and Secret copied
☐ Redirect URIs configured
☐ OAuth consent screen configured
☐ Test users added
☐ Environment variables set
☐ googleapis package installed
☐ Database migration run
☐ Prisma client generated
☐ API endpoints tested
☐ OAuth flow tested end-to-end
```

---

**See `calendar.rest` for complete API examples!**
**See `CALENDAR-SETUP-GUIDE.md` for detailed setup instructions!**

