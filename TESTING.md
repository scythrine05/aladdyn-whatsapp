# Testing Guide

This document provides a comprehensive guide to the testing setup for the web-server project.

## Test Structure

The test suite is organized into several categories:

### Unit Tests
- **`simple.test.ts`** - Basic functionality tests
- **`utils.test.ts`** - Utility functions and validation schemas
- **`middleware.test.ts`** - Middleware components (rate limiting, CORS, etc.)
- **`service.test.ts`** - Service layer tests (auth, audit, 2FA, etc.)

### Integration Tests
- **`server.test.ts`** - Server integration and API endpoints
- **`health.test.ts`** - Health check endpoints
- **`scrape.test.ts`** - Web scraping functionality
- **`agent.test.ts`** - AI agent functionality
- **`integration.test.ts`** - End-to-end integration tests

### Test Helpers
- **`test-helpers.ts`** - Utility functions for test setup and cleanup
- **`run-tests.ts`** - Test runner script
- **`setup.ts`** - Global test setup and teardown

## Running Tests

### All Tests
```bash
npm test
```

### Unit Tests Only
```bash
npm run test:unit
```

### Integration Tests Only
```bash
npm run test:integration
```

### Watch Mode
```bash
npm run test:watch
```

### Coverage Report
```bash
npm run test:coverage
```

### CI Mode
```bash
npm run test:ci
```

### Custom Test Runner
```bash
npm run test:all
```

## Test Configuration

### Jest Configuration
The project uses Jest with the following configuration:
- **Preset**: `ts-jest` for TypeScript support
- **Environment**: Node.js
- **Test Match**: `**/*.test.ts` files
- **Coverage**: HTML and LCOV reports
- **Setup**: Global test setup in `src/test/setup.ts`

### Environment Variables
Tests use the following environment variables:
- `NODE_ENV=test`
- `DATABASE_URL` - Test database connection

## Test Categories

### 1. Unit Tests

#### Simple Tests (`simple.test.ts`)
- Basic Jest functionality
- Environment setup validation

#### Utility Tests (`utils.test.ts`)
- Logger functionality
- Environment validation
- Zod schema validation
- Error handling

#### Middleware Tests (`middleware.test.ts`)
- Request logging
- Rate limiting
- CORS handling
- Security headers
- Error handling
- Request size limiting

#### Service Tests (`service.test.ts`)
- Authentication service
- Two-factor authentication
- Audit logging
- RBAC (Role-Based Access Control)
- Vector store operations

### 2. Integration Tests

#### Server Tests (`server.test.ts`)
- API endpoint functionality
- Health checks
- Documentation endpoints
- Protected routes
- Error handling
- CORS and security

#### Health Tests (`health.test.ts`)
- Basic health status
- Detailed health information
- Prometheus metrics
- Error handling

#### Scrape Tests (`scrape.test.ts`)
- Web scraping functionality
- URL validation
- Content extraction
- Link processing
- Error handling
- Performance testing

#### Agent Tests (`agent.test.ts`)
- Data storage
- Chat functionality
- Vector operations
- Error handling
- Performance testing

#### Integration Tests (`integration.test.ts`)
- Complete workflows
- Authentication flows
- Error recovery
- Database operations
- Performance and load testing
- Data consistency
- Security integration

## Mocking

The test suite uses comprehensive mocking for external services:

### Puppeteer
- Mocked for web scraping tests
- Simulates page content and navigation

### OpenAI
- Mocked for AI functionality
- Simulates embeddings and chat completions

### AstraDB
- Mocked for vector store operations
- Simulates database operations

### External APIs
- All external API calls are mocked
- Ensures tests run independently

## Test Data Management

### Setup and Teardown
- Global setup creates test database connection
- Each test cleans up its own data
- Test helpers provide utility functions

### Test Users
- Created for each test that needs them
- Automatically cleaned up after tests
- Use unique email addresses

### Test Roles and Permissions
- Created for RBAC testing
- Automatically cleaned up
- Use unique names to avoid conflicts

## Coverage

The test suite aims for high coverage:
- **Statements**: > 90%
- **Branches**: > 85%
- **Functions**: > 90%
- **Lines**: > 90%

Coverage reports are generated in:
- `coverage/` directory
- HTML format for detailed viewing
- LCOV format for CI integration

## Best Practices

### Test Organization
- One test file per component
- Descriptive test names
- Group related tests with `describe`
- Use `beforeAll`/`afterAll` for setup/teardown

### Test Data
- Use test helpers for data creation
- Clean up after each test
- Use unique identifiers to avoid conflicts
- Mock external dependencies

### Assertions
- Use specific assertions
- Test both success and error cases
- Verify response structure and content
- Test edge cases and boundary conditions

### Performance
- Test response times
- Test under load
- Monitor memory usage
- Test concurrent operations

## Debugging Tests

### Running Individual Tests
```bash
npm test -- --testNamePattern="specific test name"
```

### Running Tests in Specific File
```bash
npm test -- src/test/specific.test.ts
```

### Debug Mode
```bash
npm test -- --detectOpenHandles --forceExit
```

### Verbose Output
```bash
npm test -- --verbose
```

## CI/CD Integration

The test suite is designed for CI/CD integration:

### GitHub Actions
```yaml
- name: Run Tests
  run: npm run test:ci
```

### Environment Variables
- Set test database URL
- Configure test environment
- Set up external service mocks

### Coverage Reporting
- Generate coverage reports
- Upload to coverage services
- Set coverage thresholds

## Troubleshooting

### Common Issues

1. **Database Connection Errors**
   - Ensure test database is running
   - Check `TEST_DATABASE_URL` environment variable
   - Verify database permissions

2. **Port Already in Use**
   - Tests use different ports
   - Check for running processes
   - Use `pkill` to stop processes

3. **Mock Issues**
   - Ensure mocks are properly configured
   - Check mock implementations
   - Verify mock call expectations

4. **Timeout Issues**
   - Increase Jest timeout
   - Check for hanging promises
   - Verify cleanup in `afterAll`

### Debug Commands
```bash
# Run specific test with debug output
npm test -- --testNamePattern="test name" --verbose

# Run tests with coverage and debug
npm run test:coverage -- --verbose

# Check for memory leaks
npm test -- --detectLeaks
```

## Contributing

When adding new tests:

1. Follow the existing test structure
2. Use descriptive test names
3. Include both positive and negative test cases
4. Mock external dependencies
5. Clean up test data
6. Update this documentation if needed

## Resources

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Supertest Documentation](https://github.com/visionmedia/supertest)
- [Prisma Testing Guide](https://www.prisma.io/docs/guides/testing)
- [TypeScript Jest Setup](https://jestjs.io/docs/getting-started#using-typescript)
- 
