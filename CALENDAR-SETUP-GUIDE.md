# 🗓️ Google Calendar Integration - Quick Setup Guide

## 📋 What You Need from Google API Console

### 1. **Google Cloud Project**
- Go to: https://console.cloud.google.com/
- Create new project or select existing
- Note: Project name (e.g., "Aladdyn Calendar Integration")

### 2. **Enable Google Calendar API**
- Navigate to: APIs & Services > Library
- Search: "Google Calendar API"
- Click: Enable

### 3. **OAuth 2.0 Credentials**
You'll get these from Google Cloud Console:

| Item | Example | Where to Get |
|------|---------|--------------|
| **Client ID** | `123456789-abc...apps.googleusercontent.com` | APIs & Services > Credentials |
| **Client Secret** | `GOCSPX-abc123...` | APIs & Services > Credentials |
| **Redirect URI** | `http://localhost:3000/auth/google/callback` | You configure this |

### 4. **Required Scopes**
```
https://www.googleapis.com/auth/calendar
```

---

## 🔧 Environment Variables Needed

Add to your `.env` file:

```env
# Google OAuth Configuration
GOOGLE_CLIENT_ID=123456789-abc...apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=GOCSPX-abc123...
GOOGLE_REDIRECT_URI=http://localhost:3000/auth/google/callback

# Your existing variables
DATABASE_URL=postgresql://...
JWT_SECRET=your-jwt-secret
```

---

## 📦 NPM Packages Required

Install these in your backend:

```bash
npm install googleapis google-auth-library
```

In your frontend (if handling OAuth there):

```bash
npm install @react-oauth/google  # For React
# OR
npm install @auth/google          # For Next.js
```

---

## 🔐 OAuth Configuration Steps

### Step 1: Configure OAuth Consent Screen
1. Go to: APIs & Services > OAuth consent screen
2. User Type: **External** (for public) or **Internal** (for organization only)
3. Fill in:
   - App name: "Aladdyn Calendar"
   - User support email: your-email@example.com
   - Developer contact: your-email@example.com
4. Add scope: `https://www.googleapis.com/auth/calendar`
5. Add test users (if External): your-email@example.com

### Step 2: Create OAuth Client ID
1. Go to: APIs & Services > Credentials
2. Click: Create Credentials > OAuth client ID
3. Application type: **Web application**
4. Name: "Aladdyn Web Client"
5. **Authorized JavaScript origins:**
   ```
   http://localhost:3000
   http://localhost:3060
   https://yourdomain.com
   ```
6. **Authorized redirect URIs:**
   ```
   http://localhost:3000/auth/google/callback
   http://localhost:3060/auth/google/callback
   https://yourdomain.com/auth/google/callback
   ```
7. Click: Create
8. **Copy Client ID and Client Secret** ⚠️ Important!

---

## 🚀 Complete Integration Flow

### 1️⃣ **User Initiates OAuth (Frontend)**

```javascript
// Generate Google OAuth URL
const getGoogleAuthUrl = () => {
  const params = new URLSearchParams({
    client_id: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
    redirect_uri: process.env.NEXT_PUBLIC_GOOGLE_REDIRECT_URI,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/calendar',
    access_type: 'offline',  // Get refresh token
    prompt: 'consent'         // Force consent screen
  });
  
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
};

// Redirect user
window.location.href = getGoogleAuthUrl();
```

### 2️⃣ **Handle OAuth Callback (Backend)**

```javascript
const { google } = require('googleapis');

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

// Exchange code for tokens
app.get('/auth/google/callback', async (req, res) => {
  const { code } = req.query;
  
  try {
    const { tokens } = await oauth2Client.getToken(code);
    
    // tokens contains:
    // - access_token
    // - refresh_token
    // - expiry_date
    // - token_type
    // - scope
    
    res.json({ success: true, tokens });
  } catch (error) {
    res.status(400).json({ error: 'OAuth failed' });
  }
});
```

### 3️⃣ **Save to Database via API**

```javascript
// Call your integration API
await fetch('http://localhost:3050/api/integrations/google-calendar', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${jwtToken}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    genieId: 'geni-abc123',
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    tokenType: tokens.token_type,
    expiryDate: new Date(tokens.expiry_date).toISOString(),
    scope: tokens.scope,
    calendarId: 'primary',
    defaultDuration: 30,
    timezone: 'America/New_York'
  })
});
```

### 4️⃣ **Use Integration to Create Events**

```javascript
// Get integration
const integration = await fetch(
  'http://localhost:3050/api/integrations/google-calendar/genie/geni-abc123',
  {
    headers: { 'Authorization': `Bearer ${jwtToken}` }
  }
).then(r => r.json());

// Create calendar event
const oauth2Client = new google.auth.OAuth2();
oauth2Client.setCredentials({ 
  access_token: integration.data.accessToken 
});

const calendar = google.calendar({ version: 'v3', auth: oauth2Client });

const event = await calendar.events.insert({
  calendarId: 'primary',
  resource: {
    summary: 'Meeting with Client',
    description: 'Discuss project',
    start: {
      dateTime: '2024-10-30T10:00:00-07:00',
      timeZone: 'America/Los_Angeles',
    },
    end: {
      dateTime: '2024-10-30T10:30:00-07:00',
      timeZone: 'America/Los_Angeles',
    },
    attendees: [
      { email: 'client@example.com' }
    ]
  }
});
```

---

## 🔄 Token Refresh Flow

Access tokens expire after 1 hour. Use refresh token:

```javascript
async function refreshAccessToken(integrationId, refreshToken) {
  const oauth2Client = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  );
  
  oauth2Client.setCredentials({ refresh_token: refreshToken });
  
  const { credentials } = await oauth2Client.refreshAccessToken();
  
  // Update database
  await fetch(
    `http://localhost:3050/api/integrations/google-calendar/${integrationId}/refresh`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${jwtToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        accessToken: credentials.access_token,
        expiryDate: new Date(credentials.expiry_date).toISOString()
      })
    }
  );
  
  return credentials.access_token;
}
```

---

## 📋 API Endpoints Summary

| Method | Endpoint | Purpose |
|--------|----------|---------|
| POST | `/api/integrations/google-calendar` | Save integration |
| GET | `/api/integrations/google-calendar` | Get all integrations |
| GET | `/api/integrations/google-calendar/genie/:genieId` | Get by genie |
| PUT | `/api/integrations/google-calendar/:id` | Update settings |
| DELETE | `/api/integrations/google-calendar/:id` | Delete |
| POST | `/api/integrations/google-calendar/:id/refresh` | Refresh token |

**All endpoints require JWT authentication!**

---

## 🎯 What You Get from Google

After completing OAuth flow, Google provides:

| Field | Example | Description |
|-------|---------|-------------|
| `access_token` | `ya29.a0AfH6SMBx...` | Short-lived token (1 hour) |
| `refresh_token` | `1//0gXXXXXXXX...` | Long-lived token to get new access tokens |
| `token_type` | `Bearer` | Token type |
| `expiry_date` | `1638360000000` | Unix timestamp when token expires |
| `scope` | `https://www.googleapis.com/auth/calendar` | Granted permissions |

---

## ⚠️ Important Notes

1. **Refresh Token:** Only provided on first authorization with `prompt=consent`
2. **Token Expiry:** Access tokens expire after 1 hour
3. **Scopes:** User must grant calendar access
4. **Testing:** Use test users in OAuth consent screen during development
5. **Production:** Submit app for verification before going public

---

## 📚 Testing with OAuth Playground

For testing OAuth flow without code:

1. Go to: https://developers.google.com/oauthplayground/
2. Click settings (top right) > Use your own OAuth credentials
3. Enter Client ID and Client Secret
4. Select scope: `https://www.googleapis.com/auth/calendar`
5. Click: Authorize APIs
6. Get authorization code and tokens
7. Test API calls with access token

---

## ✅ Checklist

- [ ] Created Google Cloud Project
- [ ] Enabled Google Calendar API
- [ ] Created OAuth 2.0 Client ID
- [ ] Added redirect URIs
- [ ] Configured OAuth consent screen
- [ ] Added test users
- [ ] Copied Client ID and Secret
- [ ] Added to `.env` file
- [ ] Installed `googleapis` package
- [ ] Implemented OAuth flow
- [ ] Tested with OAuth playground
- [ ] Integrated with your API

---

## 🔗 Useful Links

- **Google Cloud Console:** https://console.cloud.google.com/
- **Calendar API Docs:** https://developers.google.com/calendar/api
- **OAuth Playground:** https://developers.google.com/oauthplayground/
- **Node.js Client:** https://github.com/googleapis/google-api-nodejs-client

---

**File:** `calendar.rest` contains all API examples with request/response samples!

