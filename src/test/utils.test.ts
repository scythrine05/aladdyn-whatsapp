import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { createLogger } from '../utils/logger';
import { validateEnv } from '../utils/validation';
import { 
  verify2FASchema, 
  paginationSchema,
  emailSchema,
  passwordSchema,
  createUserSchema,
  loginSchema
} from '../utils/validation';

describe('Utility Functions', () => {
  describe('Logger', () => {
    it('should create logger with service name', () => {
      const logger = createLogger({ service: 'test-service' });
      
      expect(logger).toHaveProperty('info');
      expect(logger).toHaveProperty('error');
      expect(logger).toHaveProperty('warn');
      expect(logger).toHaveProperty('debug');
      expect(typeof logger.info).toBe('function');
      expect(typeof logger.error).toBe('function');
      expect(typeof logger.warn).toBe('function');
      expect(typeof logger.debug).toBe('function');
    });

    it('should log messages with proper format', () => {
      const logger = createLogger({ service: 'test-service' });
      
      // The logger should not throw errors
      expect(() => {
        logger.info('Test message', { testData: 'value' });
      }).not.toThrow();
    });

    it('should handle different log levels', () => {
      const logger = createLogger({ service: 'test-service' });

      // All log levels should work without throwing errors
      expect(() => {
        logger.info('Info message');
        logger.warn('Warning message');
        logger.error('Error message');
        logger.debug('Debug message');
      }).not.toThrow();
    });
  });

  describe('Environment Validation', () => {
    it('should validate required environment variables', () => {
      // Set up test environment
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
      process.env.NODE_ENV = 'test';

      const env = validateEnv();

      expect(env).toHaveProperty('DATABASE_URL');
      expect(env).toHaveProperty('NODE_ENV');
    });

    it('should throw error for missing required variables', () => {
      // Mock process.exit to prevent test from exiting
      const originalExit = process.exit;
      const mockExit = jest.fn() as any;
      process.exit = mockExit;

      // Clear required environment variables
      delete process.env.DATABASE_URL;

      expect(() => validateEnv()).toThrow();
      expect(mockExit).toHaveBeenCalledWith(1);

      // Restore process.exit
      process.exit = originalExit;
    });

    it('should provide default values for optional variables', () => {
      // Set up minimal environment
      process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test_db';
      process.env.NODE_ENV = 'test';

      const env = validateEnv();

      expect(env.PORT).toBeDefined();
      expect(env.NODE_ENV).toBe('test');
    });
  });

  describe('Validation Schemas', () => {
    describe('2FA Schema', () => {
      it('should validate valid 2FA token', () => {
        const validToken = { token: '123456' };
        const result = verify2FASchema.safeParse(validToken);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.token).toBe('123456');
        }
      });

      it('should reject invalid 2FA token format', () => {
        const invalidToken = { token: '12345' }; // Too short
        const result = verify2FASchema.safeParse(invalidToken);
        
        expect(result.success).toBe(false);
      });

      it('should reject non-numeric 2FA token', () => {
        const invalidToken = { token: 'abcde' }; // Too short
        const result = verify2FASchema.safeParse(invalidToken);
        
        expect(result.success).toBe(false);
      });

      it('should reject missing token', () => {
        const invalidToken = {};
        const result = verify2FASchema.safeParse(invalidToken);
        
        expect(result.success).toBe(false);
      });
    });

    describe('Pagination Schema', () => {
      it('should validate valid pagination parameters', () => {
        const validPagination = { page: 1, limit: 10 };
        const result = paginationSchema.safeParse(validPagination);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.page).toBe(1);
          expect(result.data.limit).toBe(10);
        }
      });

      it('should provide default values for missing parameters', () => {
        const partialPagination = { page: 2 };
        const result = paginationSchema.safeParse(partialPagination);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.page).toBe(2);
          expect(result.data.limit).toBe(10); // Default limit
        }
      });

      it('should reject invalid page number', () => {
        const invalidPagination = { page: -1, limit: 10 };
        const result = paginationSchema.safeParse(invalidPagination);
        
        expect(result.success).toBe(false);
      });

      it('should reject invalid limit', () => {
        const invalidPagination = { page: 1, limit: 0 };
        const result = paginationSchema.safeParse(invalidPagination);
        
        expect(result.success).toBe(false);
      });

      it('should handle empty object', () => {
        const emptyPagination = {};
        const result = paginationSchema.safeParse(emptyPagination);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.page).toBe(1); // Default page
          expect(result.data.limit).toBe(10); // Default limit
        }
      });
    });

    describe('Email Schema', () => {
      it('should validate valid email', () => {
        const validEmail = 'test@example.com';
        const result = emailSchema.safeParse(validEmail);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe('test@example.com');
        }
      });

      it('should reject invalid email', () => {
        const invalidEmail = 'not-an-email';
        const result = emailSchema.safeParse(invalidEmail);
        
        expect(result.success).toBe(false);
      });

      it('should reject empty email', () => {
        const invalidEmail = '';
        const result = emailSchema.safeParse(invalidEmail);
        
        expect(result.success).toBe(false);
      });
    });

    describe('Password Schema', () => {
      it('should validate valid password', () => {
        const validPassword = 'Password123!';
        const result = passwordSchema.safeParse(validPassword);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe('Password123!');
        }
      });

      it('should reject weak password', () => {
        const weakPassword = 'password';
        const result = passwordSchema.safeParse(weakPassword);
        
        expect(result.success).toBe(false);
      });

      it('should reject short password', () => {
        const shortPassword = 'Pass1!';
        const result = passwordSchema.safeParse(shortPassword);
        
        expect(result.success).toBe(false);
      });
    });

    describe('User Creation Schema', () => {
      it('should validate valid user data', () => {
        const validUser = {
          email: 'test@example.com',
          password: 'Password123!',
          name: 'Test User'
        };
        const result = createUserSchema.safeParse(validUser);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.email).toBe('test@example.com');
          expect(result.data.name).toBe('Test User');
        }
      });

      it('should reject invalid user data', () => {
        const invalidUser = {
          email: 'not-an-email',
          password: 'weak',
          name: 'Test User'
        };
        const result = createUserSchema.safeParse(invalidUser);
        
        expect(result.success).toBe(false);
      });
    });

    describe('Login Schema', () => {
      it('should validate valid login data', () => {
        const validLogin = {
          email: 'test@example.com',
          password: 'Password123!'
        };
        const result = loginSchema.safeParse(validLogin);
        
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data.email).toBe('test@example.com');
        }
      });

      it('should reject invalid login data', () => {
        const invalidLogin = {
          email: 'not-an-email',
          password: 'weak'
        };
        const result = loginSchema.safeParse(invalidLogin);
        
        expect(result.success).toBe(false);
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle logger errors gracefully', () => {
      const logger = createLogger({ service: 'test-service' });
      
      // This should not throw an error
      expect(() => {
        logger.info('Test message', { circular: {} });
      }).not.toThrow();
    });

    it('should handle validation errors with detailed messages', () => {
      const invalidEmail = 'not-an-email';
      const result = emailSchema.safeParse(invalidEmail);
      
      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.issues).toBeDefined();
        expect(result.error.issues.length).toBeGreaterThan(0);
        expect(result.error.issues[0]).toHaveProperty('message');
      }
    });
  });

  describe('Performance', () => {
    it('should validate schemas quickly', () => {
      const startTime = Date.now();
      
      for (let i = 0; i < 1000; i++) {
        const validEmail = 'test@example.com';
        emailSchema.safeParse(validEmail);
      }
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });

    it('should create loggers quickly', () => {
      const startTime = Date.now();
      
      for (let i = 0; i < 1000; i++) {
        createLogger({ service: `test-service-${i}` });
      }
      
      const duration = Date.now() - startTime;
      expect(duration).toBeLessThan(1000); // Should complete within 1 second
    });
  });
});