import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-plans' });

const pricingPlans = [
  {
    name: 'freemium',
    displayName: 'Freemium',
    price: 0,
    currency: 'INR',
    interval: 'monthly',
    maxApps: 1,
    appType: 'demo',
    maxPages: 10,
    hasShopify: false,
    retrainAllowed: false,
    freeChats: 5,
    hasAnalytics: false,
    hasLeads: false,
    unlimitedChat: true,
    discountPercentage: null,
    isActive: true,
  },
  {
    name: 'basic',
    displayName: 'Basic (n)',
    price: 1999,
    currency: 'INR',
    interval: 'monthly',
    maxApps: 1,
    appType: 'basic',
    maxPages: 35,
    hasShopify: false,
    retrainAllowed: true,
    freeChats: null,
    hasAnalytics: true,
    hasLeads: true,
    unlimitedChat: true,
    discountPercentage: 10,
    isActive: true,
  },
  {
    name: 'ecommerce',
    displayName: 'Ecommerce (n)',
    price: 5499,
    currency: 'INR',
    interval: 'monthly',
    maxApps: 1,
    appType: 'basic',
    maxPages: 35,
    hasShopify: true,
    retrainAllowed: true,
    freeChats: null,
    hasAnalytics: false,
    hasLeads: false,
    unlimitedChat: true,
    discountPercentage: 10,
    isActive: true,
  },
  {
    name: 'pro',
    displayName: 'Pro (5n)',
    price: 7999,
    currency: 'INR',
    interval: 'monthly',
    maxApps: 5,
    appType: 'pro',
    maxPages: 175, // 35 pages each × 5 apps
    hasShopify: false,
    retrainAllowed: true,
    freeChats: null,
    hasAnalytics: true,
    hasLeads: true,
    unlimitedChat: true,
    discountPercentage: 10,
    isActive: true,
  },
  {
    name: 'enterprise',
    displayName: 'Enterprise',
    price: -1, // -1 indicates "Contact for pricing"
    currency: 'INR',
    interval: 'monthly',
    maxApps: 999,
    appType: 'enterprise',
    maxPages: 9999,
    hasShopify: true,
    retrainAllowed: true,
    freeChats: null,
    hasAnalytics: true,
    hasLeads: true,
    unlimitedChat: true,
    discountPercentage: null,
    isActive: true,
  },
];

async function seedPricingPlans() {
  try {
    logger.info('Starting pricing plans seed...');

    for (const plan of pricingPlans) {
      const existingPlan = await prisma.pricingPlan.findUnique({
        where: { name: plan.name },
      });

      if (existingPlan) {
        logger.info(`Plan ${plan.name} already exists, updating...`);
        await prisma.pricingPlan.update({
          where: { name: plan.name },
          data: plan,
        });
      } else {
        logger.info(`Creating plan ${plan.name}...`);
        await prisma.pricingPlan.create({
          data: plan,
        });
      }
    }

    logger.info('Pricing plans seeded successfully!');
    
    // Display all plans
    const allPlans = await prisma.pricingPlan.findMany({
      orderBy: { price: 'asc' },
    });

    console.log('\n📋 Pricing Plans:');
    console.log('================\n');
    
    allPlans.forEach((plan: any) => {
      console.log(`${plan.displayName} (${plan.name})`);
      console.log(`  Price: ₹${plan.price}/${plan.interval}`);
      console.log(`  Apps: ${plan.maxApps} ${plan.appType} app(s)`);
      console.log(`  Pages: ${plan.maxPages}`);
      console.log(`  Shopify: ${plan.hasShopify ? 'Yes' : 'No'}`);
      console.log(`  Retrain: ${plan.retrainAllowed ? 'Unlimited' : 'Not Allowed'}`);
      if (plan.freeChats) {
        console.log(`  Free Chats: ${plan.freeChats} (without login)`);
      }
      console.log(`  Analytics: ${plan.hasAnalytics ? 'Yes' : 'No'}`);
      console.log(`  Leads: ${plan.hasLeads ? 'Yes' : 'No'}`);
      console.log('');
    });
  } catch (error) {
    logger.error('Error seeding pricing plans', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

seedPricingPlans()
  .catch((error) => {
    console.error('Failed to seed pricing plans:', error);
    process.exit(1);
  });

