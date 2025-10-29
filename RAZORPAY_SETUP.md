# 🔐 Razorpay Integration Setup Guide

## 📋 Prerequisites
- Razorpay account (https://razorpay.com/)
- Razorpay API keys (Key ID & Key Secret)
- Razorpay plans created (provided in your message)

## 🔑 Step 1: Add Environment Variables

### Backend (.env file in `/web-server/`)

Add these variables to your `/web-server/.env` file:

```env
# Razorpay Configuration
RAZORPAY_KEY_ID=your_razorpay_key_id_here
RAZORPAY_KEY_SECRET=your_razorpay_key_secret_here
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret_here

# Example:
# RAZORPAY_KEY_ID=rzp_test_1234567890
# RAZORPAY_KEY_SECRET=abcdef1234567890
# RAZORPAY_WEBHOOK_SECRET=whsec_1234567890
```

### Frontend (.env file in `/web-app-v2/`)

Add these variables to your `/web-app-v2/.env` file:

```env
# Razorpay Configuration (Frontend)
VITE_RAZORPAY_KEY_ID=your_razorpay_key_id_here

# API Base URL (should already exist)
VITE_API_BASE_URL=http://localhost:3000/api

# Example:
# VITE_RAZORPAY_KEY_ID=rzp_test_1234567890
```

**Important:** 
- Use `VITE_` prefix for all frontend environment variables
- Only add the Key ID to frontend (NEVER add Key Secret to frontend)
- The Key ID is safe to expose publicly

## 📝 Step 2: Get Your Razorpay Credentials

### 2.1 Get API Keys

1. Log in to [Razorpay Dashboard](https://dashboard.razorpay.com/)
2. Go to **Settings** → **API Keys**
3. Generate new keys or use existing ones
4. Copy:
   - **Key ID** (starts with `rzp_test_` or `rzp_live_`)
   - **Key Secret** (keep this secure!)

### 2.2 Get Webhook Secret

1. Go to **Settings** → **Webhooks**
2. Create a new webhook endpoint: `https://yourdomain.com/api/webhooks/razorpay`
3. Copy the **Webhook Secret** (starts with `whsec_`)
4. Enable these events:
   - `payment.authorized`
   - `payment.failed`
   - `subscription.charged`
   - `subscription.cancelled`
   - `subscription.activated`

## 🗄️ Step 3: Update Database with Razorpay Plan IDs

Your Razorpay plans are already created. Run this command to link them to your database:

```bash
cd /Users/nishaanth/Documents/study/web-server
npx tsx src/seed-razorpay-plans.ts
```

This will map:
- `plan_RZIFyg8spUHuPg` → Basic Monthly (₹1,999)
- `plan_RZIIZEe47bM0io` → Ecommerce Monthly (₹5,499)
- `plan_RZIImIdK8JGZdx` → Pro Monthly (₹7,999)
- `plan_RZIK0YmTYilmdt` → Basic Yearly (₹21,589)
- `plan_RZIKHWXhYmyLqX` → Ecommerce Yearly (₹59,389)
- `plan_RZIKZsPN3AZ1fJ` → Pro Yearly (₹86,389)

## 🚀 Step 4: Restart Your Servers

### Backend
```bash
cd /Users/nishaanth/Documents/study/web-server
# Stop current server (Ctrl+C if running)
npm run dev
```

### Frontend
```bash
cd /Users/nishaanth/Documents/study/web-app-v2
# Stop current server (Ctrl+C if running)
npm run dev
```

## 🧪 Step 5: Test the Integration

### Test Mode (Recommended First)
1. Use test credentials (`rzp_test_...`)
2. Go to pricing page: `http://localhost:5174/pricing`
3. Click "Get Started" on any paid plan
4. Razorpay checkout will open
5. Use test card: `4111 1111 1111 1111`
   - CVV: Any 3 digits
   - Expiry: Any future date

### Test Cards
| Card Number | Type | Result |
|-------------|------|--------|
| 4111 1111 1111 1111 | Visa | Success |
| 5555 5555 5555 4444 | Mastercard | Success |
| 4111 1111 1111 1234 | Visa | Failure |

## 📦 Payment Flow

### For Users:
1. User selects a plan on pricing page
2. Clicks "Get Started" button
3. Razorpay checkout modal opens
4. User enters payment details
5. Payment is processed
6. On success:
   - Subscription is created in database
   - User is redirected to dashboard
   - Success notification shown

### Backend Flow:
```
User clicks plan
    ↓
Frontend calls /api/subscriptions/create-order
    ↓
Backend creates Razorpay order
    ↓
Returns order details to frontend
    ↓
Razorpay checkout opens
    ↓
User completes payment
    ↓
Frontend calls /api/subscriptions/verify-payment
    ↓
Backend verifies signature
    ↓
Creates subscription in database
    ↓
Returns success response
```

## 🎯 API Endpoints

### Create Payment Order
```
POST /api/subscriptions/create-order
Body: { planId: "cuid_of_plan" }
Returns: { orderId, amount, currency, razorpayKeyId }
```

### Verify Payment
```
POST /api/subscriptions/verify-payment
Body: {
  orderId: string,
  paymentId: string,
  signature: string,
  planId: string
}
Returns: { subscription }
```

### Get Active Subscription
```
GET /api/subscriptions/active
Returns: { subscription, plan }
```

## 🔐 Security Best Practices

✅ **DO:**
- Keep `RAZORPAY_KEY_SECRET` secure (never commit to git)
- Verify payment signatures server-side
- Use HTTPS in production
- Set up webhook signature verification
- Use environment variables for all sensitive data

❌ **DON'T:**
- Expose Key Secret in frontend
- Trust client-side payment status
- Skip signature verification
- Hardcode credentials

## 🐛 Troubleshooting

### Issue: "Razorpay credentials not configured"
**Solution:** Check `.env` file has `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`

### Issue: "Payment gateway not loaded"
**Solution:** Check internet connection. Razorpay script loads from CDN.

### Issue: "Payment verification failed"
**Solution:** Check webhook secret is correct and signature verification logic.

### Issue: Frontend doesn't show checkout
**Solution:** Check `VITE_RAZORPAY_KEY_ID` is set in frontend `.env`

## 📊 Monitoring

### Razorpay Dashboard
- Monitor all transactions
- View subscription status
- Handle refunds
- Download reports

### Your Database
```sql
-- Check active subscriptions
SELECT * FROM subscriptions WHERE status = 'ACTIVE';

-- Check failed payments
SELECT * FROM subscriptions WHERE status = 'FAILED';
```

## 🔄 Going Live

### When ready for production:

1. **Get Live Credentials:**
   - Switch to live mode in Razorpay
   - Generate live API keys (`rzp_live_...`)
   - Update `.env` files

2. **Update Webhook URL:**
   - Point to production domain
   - Verify webhook secret

3. **Test Again:**
   - Use real cards (small amount)
   - Verify full flow

4. **Deploy:**
   - Deploy backend with live credentials
   - Deploy frontend with live Key ID
   - Monitor first few transactions

## 📞 Support

- Razorpay Docs: https://razorpay.com/docs/
- Razorpay Support: support@razorpay.com
- Test Mode: Use indefinitely for testing

---

## ✅ Quick Checklist

Before testing:
- [ ] Backend `.env` has `RAZORPAY_KEY_ID`
- [ ] Backend `.env` has `RAZORPAY_KEY_SECRET`
- [ ] Frontend `.env` has `VITE_RAZORPAY_KEY_ID`
- [ ] Ran `npx tsx src/seed-razorpay-plans.ts`
- [ ] Both servers restarted
- [ ] Can access pricing page
- [ ] Test card ready (4111 1111 1111 1111)

Good luck! 🚀

