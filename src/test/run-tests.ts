#!/usr/bin/env tsx

import { execSync } from 'child_process';
import { createLogger } from '../utils/logger';

const logger = createLogger({ service: 'test-runner' });

async function runTests() {
  try {
    logger.info('Starting test suite...');

    // Run unit tests
    logger.info('Running unit tests...');
    execSync('npm run test -- --testPathPattern="(simple|utils|middleware|service)"', { 
      stdio: 'inherit' 
    });

    // Run integration tests
    logger.info('Running integration tests...');
    execSync('npm run test -- --testPathPattern="(server|health|scrape|agent|integration)"', { 
      stdio: 'inherit' 
    });

    // Run all tests with coverage
    logger.info('Running all tests with coverage...');
    execSync('npm run test:coverage', { 
      stdio: 'inherit' 
    });

    logger.info('All tests completed successfully!');
  } catch (error) {
    logger.error('Test suite failed:', error);
    process.exit(1);
  }
}

runTests();
