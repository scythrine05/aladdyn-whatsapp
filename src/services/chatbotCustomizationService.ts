import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'chatbot-customization' });

/**
 * Get or create chatbot customization settings
 */
export async function getCustomization(geniId: string) {
  try {
    let customization = await prisma.chatbotCustomization.findUnique({
      where: { geniId },
    });

    // Create default customization if doesn't exist
    if (!customization) {
      customization = await prisma.chatbotCustomization.create({
        data: { geniId },
      });
      logger.info('Created default customization', { geniId });
    }

    return customization;
  } catch (error) {
    logger.error('Error getting customization', { error, geniId });
    throw error;
  }
}

/**
 * Update chatbot customization settings
 */
export async function updateCustomization(geniId: string, data: any) {
  try {
    const customization = await prisma.chatbotCustomization.upsert({
      where: { geniId },
      update: data,
      create: {
        geniId,
        ...data,
      },
    });

    logger.info('Customization updated', { geniId });
    return customization;
  } catch (error) {
    logger.error('Error updating customization', { error, geniId });
    throw error;
  }
}

/**
 * Delete chatbot customization
 */
export async function deleteCustomization(geniId: string) {
  try {
    await prisma.chatbotCustomization.delete({
      where: { geniId },
    });

    logger.info('Customization deleted', { geniId });
  } catch (error) {
    logger.error('Error deleting customization', { error, geniId });
    throw error;
  }
}

export default {
  getCustomization,
  updateCustomization,
  deleteCustomization,
};
