import { PrismaClient, SubscriptionStatus } from '@prisma/client';
import { createLogger } from './utils/logger.js';

const prisma = new PrismaClient();
const logger = createLogger({ service: 'assign-freemium' });

async function assignFreemiumToExistingUsers() {
  try {
    logger.info('Starting Freemium assignment to existing users...');

    // Get Freemium plan
    const freemiumPlan = await prisma.pricingPlan.findUnique({
      where: { name: 'freemium' },
    });

    if (!freemiumPlan) {
      throw new Error('Freemium plan not found in database');
    }

    console.log(`✅ Found Freemium plan: ${freemiumPlan.displayName}`);

    // Find all users without an active subscription
    const allUsers = await prisma.user.findMany({
      include: {
        subscriptions: {
          where: {
            status: {
              in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
            },
          },
        },
      },
    });

    const usersWithoutSubscription = allUsers.filter(
      user => user.subscriptions.length === 0
    );

    console.log(`\n📊 Users Summary:`);
    console.log(`   Total users: ${allUsers.length}`);
    console.log(`   Users with subscription: ${allUsers.length - usersWithoutSubscription.length}`);
    console.log(`   Users without subscription: ${usersWithoutSubscription.length}`);

    if (usersWithoutSubscription.length === 0) {
      console.log('\n✅ All users already have subscriptions!');
      return;
    }

    console.log(`\n🔄 Assigning Freemium plan to ${usersWithoutSubscription.length} users...\n`);

    const currentDate = new Date();
    const nextYear = new Date();
    nextYear.setFullYear(currentDate.getFullYear() + 10); // Freemium never expires

    let successCount = 0;
    let errorCount = 0;

    for (const user of usersWithoutSubscription) {
      try {
        await prisma.subscription.create({
          data: {
            userId: user.id,
            planId: freemiumPlan.id,
            status: SubscriptionStatus.ACTIVE,
            currentPeriodStart: currentDate,
            currentPeriodEnd: nextYear,
          },
        });

        console.log(`✅ ${user.name} (${user.email})`);
        successCount++;
      } catch (error) {
        console.log(`❌ Failed for ${user.email}:`, error instanceof Error ? error.message : 'Unknown error');
        errorCount++;
      }
    }

    console.log(`\n📊 Assignment Results:`);
    console.log(`   ✅ Success: ${successCount}`);
    console.log(`   ❌ Errors: ${errorCount}`);
    console.log(`   Total processed: ${usersWithoutSubscription.length}`);

    // Display all users with their subscriptions
    console.log(`\n\n📋 All Users with Subscriptions:`);
    console.log('═══════════════════════════════\n');

    const updatedUsers = await prisma.user.findMany({
      include: {
        subscriptions: {
          where: {
            status: {
              in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.TRIAL],
            },
          },
          include: {
            plan: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    updatedUsers.forEach(user => {
      const activeSub = user.subscriptions[0];
      if (activeSub) {
        console.log(`👤 ${user.name}`);
        console.log(`   Email: ${user.email}`);
        console.log(`   Plan: ${activeSub.plan.displayName}`);
        console.log(`   Status: ${activeSub.status}`);
        console.log('');
      } else {
        console.log(`👤 ${user.name} - ⚠️ NO ACTIVE SUBSCRIPTION`);
        console.log('');
      }
    });

    logger.info('Freemium assignment completed', {
      total: allUsers.length,
      assigned: successCount,
      errors: errorCount,
    });
  } catch (error) {
    logger.error('Error assigning Freemium to existing users', { error });
    throw error;
  } finally {
    await prisma.$disconnect();
  }
}

assignFreemiumToExistingUsers()
  .catch((error) => {
    console.error('Failed to assign Freemium:', error);
    process.exit(1);
  });

