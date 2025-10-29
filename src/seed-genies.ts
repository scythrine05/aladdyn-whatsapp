import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-genies' });

async function seedGenies() {
  try {
    logger.info('Creating dummy genies for user n@n.com...');

    // Find the user
    const user = await prisma.user.findUnique({
      where: { email: 'n@n.com' }
    });

    if (!user) {
      logger.error('User n@n.com not found');
      console.log('\n❌ User n@n.com not found. Please create this user first.');
      return;
    }

    // Dummy genies data
    const geniesData = [
      {
        websiteId: 'genie-1-' + Date.now(),
        websiteUrl: 'https://example-ecommerce.com',
        name: 'E-Commerce Store Assistant',
        type: 'normal',
        stage: 5,
        website_type: 'E-commerce',
        status: 'active',
        userId: user.id,
      },
      {
        websiteId: 'genie-2-' + Date.now(),
        websiteUrl: 'https://example-saas.com',
        name: 'SaaS Product Helper',
        type: 'normal',
        stage: 5,
        website_type: 'enterprise',
        status: 'active',
        userId: user.id,
      },
      {
        websiteId: 'genie-3-' + Date.now(),
        websiteUrl: 'https://example-blog.com',
        name: 'Blog Assistant',
        type: 'normal',
        stage: 4,
        website_type: 'enterprise',
        status: 'active',
        userId: user.id,
      },
      {
        websiteId: 'genie-4-' + Date.now(),
        websiteUrl: 'https://example-startup.com',
        name: 'Startup Support Bot',
        type: 'onboarding',
        stage: 3,
        website_type: 'enterprise',
        status: 'processing',
        userId: user.id,
      },
      {
        websiteId: 'genie-5-' + Date.now(),
        websiteUrl: 'https://example-shop.com',
        name: 'Online Shop Helper',
        type: 'normal',
        stage: 5,
        website_type: 'E-commerce',
        status: 'active',
        userId: user.id,
      },
    ];

    // Create genies with required prompt and customization
    for (const genieData of geniesData) {
      // Create default prompt
      const prompt = await prisma.prompt.create({
        data: {
          value: 'You are a helpful AI assistant. Please assist users with their questions.',
          is_template: false,
          website_type: genieData.website_type,
        }
      });

      // Create default customization
      const customization = await prisma.chatbotCustomization.create({
        data: {} // Uses schema defaults
      });

      // Create genie with prompt and customization
      const genie = await prisma.genie.create({
        data: {
          ...genieData,
          promptId: prompt.id,
          customizationId: customization.id,
        },
      });
      logger.info(`Created genie: ${genie.name}`, { genieId: genie.id });
    }

    logger.info('Dummy genies created successfully!');
    
    console.log('\n✅ Dummy Genies Created for n@n.com:');
    console.log('=====================================\n');
    
    const createdGenies = await prisma.genie.findMany({
      where: { userId: user.id },
      select: {
        id: true,
        name: true,
        websiteUrl: true,
        type: true,
        stage: true,
        website_type: true,
        status: true,
      },
    });

    createdGenies.forEach((genie: any, index: any) => {
      console.log(`${index + 1}. ${genie.name || 'Unnamed Genie'}`);
      console.log(`   URL: ${genie.websiteUrl}`);
      console.log(`   Type: ${genie.type} (${genie.website_type})`);
      console.log(`   Stage: ${genie.stage}/5`);
      console.log(`   Status: ${genie.status}`);
      console.log(`   ID: ${genie.id}\n`);
    });

    console.log(`Total Genies: ${createdGenies.length}`);
    
  } catch (error) {
    logger.error('Error creating dummy genies', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedGenies()
  .catch((error) => {
    console.error('Failed to create dummy genies:', error);
    process.exit(1);
  });

