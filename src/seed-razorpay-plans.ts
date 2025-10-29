import { PrismaClient } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'seed-razorpay-plans' });

/**
 * Map your Razorpay plan IDs to database plans
 * These are your test plan IDs created on Oct 29, 2025
 */

const razorpayPlanMapping = {
  // Monthly plans (Test)
  'basic': 'plan_RZIppu80KQSa3w',              // ₹1,999/month
  'ecommerce': 'plan_RZIq59L3Bt7dIG',          // ₹5,499/month
  'pro': 'plan_RZIqI7BI2VZDPM',                // ₹7,999/month
  
  // Yearly plans (Test)
  'basic-yearly': 'plan_RZIqZBvH1XQqBb',       // ₹21,589/year
  'ecommerce-yearly': 'plan_RZIr11zIX5gtt3',   // ₹59,389/year
  'pro-yearly': 'plan_RZIr8qRQX0ZDmG',         // ₹86,389/year
};

async function updateRazorpayPlanIds() {
  try {
    logger.info('Starting Razorpay plan ID update...');

    for (const [planName, razorpayPlanId] of Object.entries(razorpayPlanMapping)) {
      const plan = await prisma.pricingPlan.findUnique({
        where: { name: planName },
      });

      if (plan) {
        await prisma.pricingPlan.update({
          where: { name: planName },
          data: { razorpayPlanId },
        });
        logger.info(`Updated ${planName} with Razorpay plan ID: ${razorpayPlanId}`);
        console.log(`✅ ${plan.displayName}: ${razorpayPlanId}`);
      } else {
        logger.warn(`Plan ${planName} not found in database`);
        console.log(`⚠️  Plan ${planName} not found`);
      }
    }

    // Display all plans with Razorpay IDs
    console.log('\n📋 Plans with Razorpay Integration:');
    console.log('===================================\n');

    const allPlans = await prisma.pricingPlan.findMany({
      orderBy: [
        { interval: 'asc' },
        { price: 'asc' },
      ],
    });

    const monthlyPlans = allPlans.filter(p => p.interval === 'monthly');
    const yearlyPlans = allPlans.filter(p => p.interval === 'yearly');

    console.log('💰 MONTHLY PLANS:');
    console.log('─────────────────\n');
    monthlyPlans.forEach(plan => {
      console.log(`${plan.displayName} (${plan.name})`);
      console.log(`  Price: ₹${plan.price}/${plan.interval}`);
      console.log(`  Razorpay Plan ID: ${plan.razorpayPlanId || 'NOT SET'}`);
      console.log('');
    });

    console.log('\n🎉 YEARLY PLANS:');
    console.log('────────────────\n');
    yearlyPlans.forEach(plan => {
      console.log(`${plan.displayName} (${plan.name})`);
      console.log(`  Price: ₹${plan.price}/${plan.interval}`);
      console.log(`  Razorpay Plan ID: ${plan.razorpayPlanId || 'NOT SET'}`);
      console.log('');
    });

    logger.info('Razorpay plan IDs updated successfully!');
  } catch (error) {
    logger.error('Error updating Razorpay plan IDs', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

updateRazorpayPlanIds()
  .catch((error) => {
    console.error('Failed to update Razorpay plan IDs:', error);
    process.exit(1);
  });

