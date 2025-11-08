import dotenv from 'dotenv';

dotenv.config();

export const whatsappConfig = {
  metaAppId: process.env.META_APP_ID!,
  metaAppSecret: process.env.META_APP_SECRET!,
  verifyToken: process.env.WHATSAPP_VERIFY_TOKEN!,
  callbackUrl: process.env.WHATSAPP_CALLBACK_URL || 'http://localhost:3001/api/whatsapp/callback',
  graphApiUrl: 'https://graph.facebook.com/v20.0',
  oauthScopes: 'whatsapp_business_management,pages_manage_metadata,business_management,whatsapp_business_messaging'
};

// Validate required environment variables
const requiredEnvVars = ['META_APP_ID', 'META_APP_SECRET', 'WHATSAPP_VERIFY_TOKEN'];
const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);

if (missingVars.length > 0) {
  throw new Error(`Missing required WhatsApp environment variables: ${missingVars.join(', ')}`);
}