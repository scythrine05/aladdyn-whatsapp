import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-plans' });

const pricingPlans = [
  // ============================================
  // MONTHLY PLANS
  // ============================================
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
    discountPercentage: null,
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
    discountPercentage: null,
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
    discountPercentage: null,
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

  // ============================================
  // YEARLY PLANS (10% discount)
  // ============================================
  {
    name: 'basic-yearly',
    displayName: 'Basic (n) - Annual',
    price: 21589, // 1999 * 12 * 0.9 = 21,589 (save 2,399)
    currency: 'INR',
    interval: 'yearly',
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
    name: 'ecommerce-yearly',
    displayName: 'Ecommerce (n) - Annual',
    price: 59389, // 5499 * 12 * 0.9 = 59,389 (save 6,599)
    currency: 'INR',
    interval: 'yearly',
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
    name: 'pro-yearly',
    displayName: 'Pro (5n) - Annual',
    price: 86389, // 7999 * 12 * 0.9 = 86,389 (save 9,599)
    currency: 'INR',
    interval: 'yearly',
    maxApps: 5,
    appType: 'pro',
    maxPages: 175,
    hasShopify: false,
    retrainAllowed: true,
    freeChats: null,
    hasAnalytics: true,
    hasLeads: true,
    unlimitedChat: true,
    discountPercentage: 10,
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
    
    // Display all plans grouped by interval
    const allPlans = await prisma.pricingPlan.findMany({
      orderBy: [
        { interval: 'asc' },
        { price: 'asc' },
      ],
    });

    const monthlyPlans = allPlans.filter(p => p.interval === 'monthly');
    const yearlyPlans = allPlans.filter(p => p.interval === 'yearly');

    console.log('\n📋 Pricing Plans Summary:');
    console.log('==========================\n');

    // Monthly Plans
    console.log('💰 MONTHLY PLANS:');
    console.log('─────────────────\n');
    
    monthlyPlans.forEach((plan: any) => {
      const priceDisplay = plan.price === -1 ? 'Contact Us' : `₹${plan.price.toLocaleString('en-IN')}`;
      console.log(`✓ ${plan.displayName} (${plan.name})`);
      console.log(`  Price: ${priceDisplay}/${plan.interval}`);
      console.log(`  Apps: ${plan.maxApps} ${plan.appType} app(s)`);
      console.log(`  Pages: ${plan.maxPages}`);
      console.log(`  Features: ${plan.hasShopify ? '🛒 Shopify | ' : ''}${plan.hasAnalytics ? '📊 Analytics | ' : ''}${plan.hasLeads ? '🎯 Leads | ' : ''}${plan.retrainAllowed ? '🔄 Retrain' : ''}`);
      if (plan.freeChats) {
        console.log(`  Free Chats: ${plan.freeChats} (without login)`);
      }
      if (plan.discountPercentage) {
        console.log(`  Discount: ${plan.discountPercentage}%`);
      }
      console.log('');
    });

    // Yearly Plans
    if (yearlyPlans.length > 0) {
      console.log('\n🎉 YEARLY PLANS (Save 10%!):');
      console.log('──────────────────────────────────────────\n');
      
      yearlyPlans.forEach((plan: any) => {
        const monthlyEquivalent = Math.round(plan.price / 12);
        const fullYearPrice = monthlyEquivalent * 12 / 0.9; // Calculate what it would cost monthly
        const savings = Math.round(fullYearPrice - plan.price);
        
        console.log(`✓ ${plan.displayName} (${plan.name})`);
        console.log(`  Annual Price: ₹${plan.price.toLocaleString('en-IN')}/year`);
        console.log(`  Monthly Equivalent: ₹${monthlyEquivalent.toLocaleString('en-IN')}/month`);
        console.log(`  💰 You Save: ₹${savings.toLocaleString('en-IN')} per year!`);
        console.log(`  Apps: ${plan.maxApps} ${plan.appType} app(s)`);
        console.log(`  Pages: ${plan.maxPages}`);
        console.log(`  Features: ${plan.hasShopify ? '🛒 Shopify | ' : ''}${plan.hasAnalytics ? '📊 Analytics | ' : ''}${plan.hasLeads ? '🎯 Leads | ' : ''}${plan.retrainAllowed ? '🔄 Retrain' : ''}`);
        console.log(`  Discount: ${plan.discountPercentage}% off`);
        console.log('');
      });
    }

    console.log(`\n📊 Total Plans: ${allPlans.length} (${monthlyPlans.length} monthly, ${yearlyPlans.length} yearly)`);
    console.log('═══════════════════════════════════════════\n');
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

