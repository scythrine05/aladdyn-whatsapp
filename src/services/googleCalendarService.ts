import { PrismaClient } from '@prisma/client';
import { createLogger } from '@/utils/logger';
import { maybeDecrypt } from '@/utils/crypto';

const logger = createLogger({ service: 'google-calendar-service' });

export class GoogleCalendarService {
  private prisma: PrismaClient;

  constructor(prisma: PrismaClient) {
    this.prisma = prisma;
  }

  /**
   * Get user's calendar integration keys by userId
   * @param userId - User ID
   * @returns Calendar integration or null
   */
  async getCalendarKeysByUserId(userId: string) {
    try {
      // Get all genies owned or collaborated by the user
      const userGenies = await this.prisma.genie.findMany({
        where: {
          OR: [
            { userId },
            { 
              collaborations: {
                some: { userId }
              }
            }
          ]
        },
        select: { id: true }
      });

      const genieIds = userGenies.map(g => g.id);

      const integrations = await this.prisma.googleCalendarIntegration.findMany({
        where: { 
          genieId: {
            in: genieIds
          },
          isActive: true,
        },
        select: {
          id: true,
          genieId: true,
          accessToken: true,
          refreshToken: true,
          tokenType: true,
          expiryDate: true,
          scope: true,
          calendarId: true,
          calendarName: true,
          defaultDuration: true,
          bufferTime: true,
          timezone: true,
          autoSync: true,
        },
      });
      // Decrypt tokens before returning
      return integrations.map(i => ({
        ...i,
        accessToken: maybeDecrypt((i as any).accessToken),
        refreshToken: maybeDecrypt((i as any).refreshToken),
      }));
    } catch (error) {
      logger.error('Error fetching calendar keys by userId', { error, userId });
      throw error;
    }
  }

  /**
   * Get calendar integration by userId and genieId
   * @param userId - User ID
   * @param genieId - Genie ID
   * @returns Calendar integration or null
   */
  async getCalendarKeysByUserAndGenie(userId: string, genieId: string) {
    try {
      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: {
          id: true,
          accessToken: true,
          refreshToken: true,
          tokenType: true,
          expiryDate: true,
          scope: true,
          calendarId: true,
          calendarName: true,
          defaultDuration: true,
          bufferTime: true,
          timezone: true,
          autoSync: true,
          isActive: true,
        },
      });
      return integration
        ? {
            ...integration,
            accessToken: maybeDecrypt((integration as any).accessToken),
            refreshToken: maybeDecrypt((integration as any).refreshToken),
          }
        : null;
    } catch (error) {
      logger.error('Error fetching calendar keys', { error, userId, genieId });
      throw error;
    }
  }

  /**
   * Check if access token is expired
   * @param expiryDate - Token expiry date
   * @returns Boolean indicating if token is expired
   */
  isTokenExpired(expiryDate: Date | null): boolean {
    if (!expiryDate) return true;
    return new Date() >= expiryDate;
  }

  /**
   * Create event data for Google Calendar API
   * @param summary - Event title
   * @param description - Event description
   * @param startTime - Start time ISO string
   * @param endTime - End time ISO string
   * @param timezone - Timezone
   * @param attendees - Array of attendee emails
   * @returns Event data object
   */
  createEventData(
    summary: string,
    description: string,
    startTime: string,
    endTime: string,
    timezone: string,
    attendees: string[] = []
  ) {
    return {
      summary,
      description,
      start: {
        dateTime: startTime,
        timeZone: timezone,
      },
      end: {
        dateTime: endTime,
        timeZone: timezone,
      },
      attendees: attendees.map(email => ({ email })),
      reminders: {
        useDefault: false,
        overrides: [
          { method: 'email', minutes: 24 * 60 },
          { method: 'popup', minutes: 30 },
        ],
      },
    };
  }

  /**
   * Calculate end time based on start time and duration
   * @param startTime - Start time ISO string
   * @param durationMinutes - Duration in minutes
   * @returns End time ISO string
   */
  calculateEndTime(startTime: string, durationMinutes: number): string {
    const start = new Date(startTime);
    const end = new Date(start.getTime() + durationMinutes * 60000);
    return end.toISOString();
  }

  /**
   * Update integration access token
   * @param integrationId - Integration ID
   * @param accessToken - New access token
   * @param expiryDate - Token expiry date
   */
  async updateAccessToken(
    integrationId: string,
    accessToken: string,
    expiryDate?: Date
  ) {
    try {
      await this.prisma.googleCalendarIntegration.update({
        where: { id: integrationId },
        data: {
          accessToken,
          ...(expiryDate !== undefined && { expiryDate }),
          updatedAt: new Date(),
        },
      });

      logger.info('Access token updated', { integrationId });
    } catch (error) {
      logger.error('Error updating access token', { error, integrationId });
      throw error;
    }
  }

  /**
   * Validate integration exists and is active
   * @param userId - User ID
   * @param genieId - Genie ID
   * @returns Boolean indicating if integration is valid
   */
  async validateIntegration(userId: string, genieId: string): Promise<boolean> {
    try {
      const integration = await this.prisma.googleCalendarIntegration.findUnique({
        where: {
          genieId
        },
        select: {
          isActive: true,
        },
      });

      return integration?.isActive ?? false;
    } catch (error) {
      logger.error('Error validating integration', { error, userId, genieId });
      return false;
    }
  }
}
