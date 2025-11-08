import axios, { AxiosResponse } from 'axios';
import { whatsappConfig } from '../config/whatsapp.js';
import logger from '../utils/logger.js';

export interface MetaAccessTokenResponse {
  access_token: string;
  token_type: string;
  expires_in?: number;
}

export interface WhatsAppBusinessAccount {
  id: string;
  name: string;
  phone_numbers: Array<{
    id: string;
    verified_name: string;
    display_phone_number: string;
    quality_rating: string;
  }>;
}

export interface WhatsAppMessage {
  messaging_product: string;
  to: string;
  type: string;
  text: {
    body: string;
  };
}

export interface WebhookMessage {
  from: string;
  id: string;
  timestamp: string;
  text?: {
    body: string;
  };
  type: string;
}

export interface WebhookEntry {
  id: string;
  changes: Array<{
    value: {
      messaging_product: string;
      metadata: {
        display_phone_number: string;
        phone_number_id: string;
      };
      messages?: WebhookMessage[];
      statuses?: any[];
    };
    field: string;
  }>;
}

export class WhatsAppService {
  private readonly graphApiUrl = whatsappConfig.graphApiUrl;

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(code: string): Promise<MetaAccessTokenResponse> {
    try {
      const response: AxiosResponse<MetaAccessTokenResponse> = await axios.get(
        `${this.graphApiUrl}/oauth/access_token`,
        {
          params: {
            client_id: whatsappConfig.metaAppId,
            client_secret: whatsappConfig.metaAppSecret,
            code,
            redirect_uri: whatsappConfig.callbackUrl,
          },
        }
      );

      logger.info('Successfully exchanged code for access token', {
        tokenType: response.data.token_type,
        expiresIn: response.data.expires_in,
        accessTokenLength: response.data.access_token?.length,
      });
      return response.data;
    } catch (error) {
      logger.error('Failed to exchange code for token:', { error });
      throw new Error('Failed to exchange authorization code for access token');
    }
  }

  /**
   * Get business accounts associated with the access token
   */
async getBusinessAccounts(accessToken: string): Promise<WhatsAppBusinessAccount[]> {
  try {
    logger.info('Starting to fetch WhatsApp Business accounts');

    // Step 1: Get user info and check permissions
    const userResponse = await axios.get(`${this.graphApiUrl}/me`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { fields: 'id,name' },
    });

    logger.info('User info retrieved', {
      userId: userResponse.data.id,
      userName: userResponse.data.name,
    });

    // Step 2: Get list of businesses
    const businessesResponse = await axios.get(`${this.graphApiUrl}/me/businesses`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      params: { fields: 'id,name' },
    });

    const businesses = businessesResponse.data.data || [];
    logger.info('Businesses retrieved', { count: businesses.length, businesses });

    const businessAccounts: WhatsAppBusinessAccount[] = [];

    // Step 3: For each business, get WhatsApp Business Accounts
    for (const business of businesses) {
      try {
        logger.info('Fetching WhatsApp accounts for business', {
          businessId: business.id,
          businessName: business.name,
        });

        const whabResponse = await axios.get(
          `${this.graphApiUrl}/${business.id}/whatsapp_business_accounts`,
          {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: {
              fields: 'id,name,phone_numbers{id,verified_name,display_phone_number,quality_rating}',
            },
          }
        );

        const accounts = whabResponse.data.data || [];
        logger.info('WhatsApp accounts found for business', {
          businessId: business.id,
          count: accounts.length,
          accounts: accounts.map((acc: any) => ({
            id: acc.id,
            name: acc.name,
            phoneCount: acc.phone_numbers?.length,
            phoneNumbers: acc.phone_numbers,
          })),
        });

        businessAccounts.push(...accounts);
      } catch (error) {
        logger.warn(`Failed to get WhatsApp Business Account for business ${business.id}:`, {
          error: error instanceof Error ? error.message : 'Unknown error',
          status: (error as any).response?.status,
          errorCode: (error as any).response?.data?.error?.code,
        });

        // Try alternative endpoint
        try {
          logger.info('Trying alternative endpoint for WhatsApp accounts', {
            businessId: business.id,
          });

          const altResponse = await axios.get(
            `${this.graphApiUrl}/${business.id}/owned_whatsapp_business_accounts`,
            {
              headers: { Authorization: `Bearer ${accessToken}` },
              params: {
                fields: 'id,name,phone_numbers{id,verified_name,display_phone_number,quality_rating}',
              },
            }
          );

          const accounts = altResponse.data.data || [];
          logger.info('WhatsApp accounts found via alternative endpoint', {
            businessId: business.id,
            count: accounts.length,
            // DEBUG: Log the full account details
            accountDetails: accounts.map((acc: any) => ({
              id: acc.id,
              name: acc.name,
              hasPhoneNumbers: !!acc.phone_numbers,
              phoneNumbersCount: acc.phone_numbers?.length || 0,
              phoneNumbers: acc.phone_numbers,
              fullAccount: acc, // Log the entire account for debugging
            })),
          });

          // Filter out accounts without phone numbers
          const accountsWithPhones = accounts.filter(
            (acc: any) => acc.phone_numbers && acc.phone_numbers.length > 0
          );

          if (accountsWithPhones.length === 0 && accounts.length > 0) {
            logger.warn('Found WhatsApp accounts but none have phone numbers', {
              businessId: business.id,
              totalAccounts: accounts.length,
              accountsWithPhones: accountsWithPhones.length,
              // Try fetching phone numbers separately
            });

            // Try to fetch phone numbers separately
            for (const account of accounts) {
              try {
                logger.info('Fetching phone numbers separately for account', {
                  accountId: account.id,
                });

                const phoneResponse = await axios.get(
                  `${this.graphApiUrl}/${account.id}/phone_numbers`,
                  {
                    headers: { Authorization: `Bearer ${accessToken}` },
                    params: {
                      fields: 'id,verified_name,display_phone_number,quality_rating',
                    },
                  }
                );

                const phoneNumbers = phoneResponse.data.data || [];
                logger.info('Phone numbers fetched separately', {
                  accountId: account.id,
                  count: phoneNumbers.length,
                  phones: phoneNumbers,
                });

                account.phone_numbers = phoneNumbers;
                businessAccounts.push(account);
              } catch (phoneError) {
                logger.warn('Failed to fetch phone numbers separately', {
                  accountId: account.id,
                  error: phoneError instanceof Error ? phoneError.message : 'Unknown error',
                });
              }
            }
          } else {
            businessAccounts.push(...accountsWithPhones);
          }
        } catch (altError) {
          logger.warn('Alternative endpoint also failed', {
            businessId: business.id,
            error: altError instanceof Error ? altError.message : 'Unknown error',
          });
        }
      }
    }

    logger.info('Total WhatsApp Business accounts found', {
      count: businessAccounts.length,
      accounts: businessAccounts.map(acc => ({
        id: acc.id,
        name: acc.name,
        phoneCount: acc.phone_numbers?.length || 0,
      })),
    });

    return businessAccounts;
  } catch (error) {
    logger.error('Failed to get business accounts:', {
      error: error instanceof Error ? error.message : 'Unknown error',
    });
    throw new Error('Failed to fetch business accounts');
  }
}
  /**
   * Send a WhatsApp message
   */
/**
 * Send a WhatsApp message
 */
async sendMessage(
  phoneNumberId: string,
  accessToken: string,
  to: string,
  message: string
): Promise<any> {
  try {
    // Remove + from phone number if present
    const cleanPhoneNumber = to.replace(/^\+/, '').replace(/\s+/g, '');

    if (!cleanPhoneNumber || cleanPhoneNumber.length < 10) {
      throw new Error('Invalid phone number format. Must be at least 10 digits.');
    }

    const messageData: any = {
      messaging_product: 'whatsapp',
      to: cleanPhoneNumber,
      type: 'template',
      template: {
        name: "hello_world",
        language: {
          code: 'en_US',
        },
      },
    };

    logger.info('Sending WhatsApp message', {
      phoneNumberId,
      to: cleanPhoneNumber,
      messageLength: message.length,
    });

    const response = await axios.post(
      `${this.graphApiUrl}/${phoneNumberId}/messages`,
      messageData,
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    logger.info(`Message sent successfully to ${cleanPhoneNumber}`, {
      messageId: response.data.messages?.[0]?.id,
      phoneNumberId,
      status: response.status,
    });

    return response.data;
  } catch (error) {
    logger.error('Failed to send WhatsApp message:', {
      error: error instanceof Error ? error.message : 'Unknown error',
      status: (error as any).response?.status,
      statusText: (error as any).response?.statusText,
      errorData: (error as any).response?.data,
    });
    throw new Error('Failed to send WhatsApp message');
  }
}

  /**
   * Generate OAuth URL for Meta authentication
   */
  generateOAuthUrl(state?: string): string {
    const params = new URLSearchParams({
      client_id: whatsappConfig.metaAppId,
      redirect_uri: whatsappConfig.callbackUrl,
      scope: whatsappConfig.oauthScopes,
      response_type: 'code',
    });

    if (state) {
      params.append('state', state);
    }

    return `https://www.facebook.com/v20.0/dialog/oauth?${params.toString()}`;
  }

  /**
   * Parse webhook message data
   */
  parseWebhookMessage(entry: WebhookEntry): WebhookMessage[] {
    const messages: WebhookMessage[] = [];

    for (const change of entry.changes) {
      if (change.field === 'messages' && change.value.messages) {
        messages.push(...change.value.messages);
      }
    }

    return messages;
  }
}