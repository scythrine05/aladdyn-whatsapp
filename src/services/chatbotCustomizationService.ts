import { PrismaClient } from '@prisma/client';
import { createLogger } from '../utils/logger';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'chatbot-customization' });

/**
 * Get or create chatbot customization settings
 */
export async function getCustomization(geniId: string) {
  try {
    // Get genie with its customization
    const genie = await prisma.genie.findUnique({
      where: { id: geniId },
      include: { customization: true },
    });

    if (!genie) {
      throw new Error('Genie not found');
    }

    // Customization should always exist (created with genie)
    if (!genie.customization) {
      throw new Error('Customization not found for genie');
    }

    return genie.customization;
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
    // Get genie's customization ID
    const genie = await prisma.genie.findUnique({
      where: { id: geniId },
      select: { customizationId: true },
    });

    if (!genie) {
      throw new Error('Genie not found');
    }

    // Update the customization
    const customization = await prisma.chatbotCustomization.update({
      where: { id: genie.customizationId },
      data,
    });

    logger.info('Customization updated', { geniId });
    return customization;
  } catch (error) {
    logger.error('Error updating customization', { error, geniId });
    throw error;
  }
}

/**
 * Delete chatbot customization (Note: This should not be called as customizations are required)
 */
export async function deleteCustomization(geniId: string) {
  try {
    // Get genie's customization ID
    const genie = await prisma.genie.findUnique({
      where: { id: geniId },
      select: { customizationId: true },
    });

    if (!genie) {
      throw new Error('Genie not found');
    }

    // Note: Deleting customization is not recommended as genies require customizations
    await prisma.chatbotCustomization.delete({
      where: { id: genie.customizationId },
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
