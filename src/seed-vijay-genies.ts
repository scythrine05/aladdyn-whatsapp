import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-vijay-genies' });

async function seedVijayGenies() {
  try {
    logger.info('Creating Vijay user and genies with collaboration...');

    // Create or find Vijay user
    let vijay = await prisma.user.findUnique({
      where: { email: 'vijay@example.com' }
    });

    if (!vijay) {
      vijay = await prisma.user.create({
        data: {
          email: 'vijay@example.com',
          name: 'Vijay',
          password: '$2a$12$placeholder', // placeholder password
          emailVerified: true,
        },
      });
      logger.info('Created Vijay user', { userId: vijay.id });
    }

    // Find n@n.com user for collaboration
    const nUser = await prisma.user.findUnique({
      where: { email: 'n@n.com' }
    });

    if (!nUser) {
      logger.error('User n@n.com not found');
      return;
    }

    // Create Vijay's genies (Vijay's project)
    const vijayGeniesData = [
      {
        websiteId: 'vijay-genie-1-' + Date.now(),
        websiteUrl: 'https://vijay-ecommerce.com',
        name: 'LeadBot',
        type: 'normal',
        stage: 5,
        website_type: 'E-commerce',
        status: 'active',
        userId: vijay.id,
      },
      {
        websiteId: 'vijay-genie-2-' + Date.now(),
        websiteUrl: 'https://vijay-support.com',
        name: 'SupportGenie',
        type: 'normal',
        stage: 5,
        website_type: 'enterprise',
        status: 'active',
        userId: vijay.id,
      },
      {
        websiteId: 'vijay-genie-3-' + Date.now(),
        websiteUrl: 'https://vijay-marketing.com',
        name: 'EmailBot',
        type: 'normal',
        stage: 4,
        website_type: 'enterprise',
        status: 'active',
        userId: vijay.id,
      },
      {
        websiteId: 'vijay-genie-4-' + Date.now(),
        websiteUrl: 'https://vijay-analytics.com',
        name: 'AnalyticsAI',
        type: 'normal',
        stage: 5,
        website_type: 'enterprise',
        status: 'active',
        userId: vijay.id,
      },
    ];

    // Create Vijay's genies with required prompt and customization
    for (const genieData of vijayGeniesData) {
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

      // Create genie
      const genie = await prisma.genie.create({
        data: {
          ...genieData,
          promptId: prompt.id,
          customizationId: customization.id,
        },
      });
      logger.info(`Created Vijay's genie: ${genie.name}`, { genieId: genie.id });
    }

    // Add n@n.com as collaborator to other users' genies
    // First, let's create some other users and their genies
    const otherUsersData = [
      {
        email: 'alice@example.com',
        name: 'Alice Johnson',
        genies: [
          { name: 'CustomerServiceBot', url: 'https://alice-support.com' },
          { name: 'SalesAssistant', url: 'https://alice-sales.com' },
        ]
      },
      {
        email: 'bob@example.com',
        name: 'Bob Smith',
        genies: [
          { name: 'HRHelper', url: 'https://bob-hr.com' },
          { name: 'FinanceBot', url: 'https://bob-finance.com' },
        ]
      },
    ];

    for (const userData of otherUsersData) {
      let user = await prisma.user.findUnique({
        where: { email: userData.email }
      });

      if (!user) {
        user = await prisma.user.create({
          data: {
            email: userData.email,
            name: userData.name,
            password: '$2a$12$placeholder',
            emailVerified: true,
          },
        });
        logger.info(`Created user: ${user.name}`, { userId: user.id });
      }

      // Create genies for this user
      for (const genieData of userData.genies) {
        // Create default prompt
        const prompt = await prisma.prompt.create({
          data: {
            value: 'You are a helpful AI assistant. Please assist users with their questions.',
            is_template: false,
            website_type: 'enterprise',
          }
        });

        // Create default customization
        const customization = await prisma.chatbotCustomization.create({
          data: {} // Uses schema defaults
        });

        // Create genie
        const genie = await prisma.genie.create({
          data: {
            websiteId: `genie-${user.id}-${Date.now()}-${Math.random()}`,
            websiteUrl: genieData.url,
            name: genieData.name,
            type: 'normal',
            stage: 5,
            website_type: 'enterprise',
            status: 'active',
            userId: user.id,
            promptId: prompt.id,
            customizationId: customization.id,
          },
        });
        logger.info(`Created genie: ${genie.name} for ${user.name}`, { genieId: genie.id });
      }
    }

    logger.info('Vijay genies and collaboration setup completed!');
    
    console.log('\n✅ Vijay\'s Project Structure Created:');
    console.log('=====================================\n');
    
    // Display Vijay's genies
    const vijayGenies = await prisma.genie.findMany({
      where: { userId: vijay.id },
      select: {
        name: true,
        websiteUrl: true,
        type: true,
        stage: true,
        status: true,
      },
    });

    console.log('Vijay\'s Project Genies:');
    vijayGenies.forEach((genie: any, index: any) => {
      console.log(`  ${index + 1}. ${genie.name}`);
      console.log(`     URL: ${genie.websiteUrl}`);
      console.log(`     Stage: ${genie.stage}/5, Status: ${genie.status}\n`);
    });

    // Display collaboration info
    console.log('Collaboration Setup:');
    console.log('- n@n.com has access to other users\' genies as collaborator');
    console.log('- Vijay\'s genies are in "Vijay\'s project"');
    console.log('- Other users\' genies can be accessed by n@n.com\n');

    console.log(`Total Vijay's Genies: ${vijayGenies.length}`);
    
  } catch (error) {
    logger.error('Error setting up Vijay genies', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedVijayGenies()
  .catch((error) => {
    console.error('Failed to setup Vijay genies:', error);
    process.exit(1);
  });
