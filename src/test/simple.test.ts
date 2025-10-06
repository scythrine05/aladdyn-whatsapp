import { describe, it, expect } from '@jest/globals';

describe('Simple Test', () => {
  it('should work with Jest', () => {
    expect(1 + 1).toBe(2);
  });

  it('should have proper environment setup', () => {
    expect(process.env.NODE_ENV).toBe('test');
    expect(process.env.DATABASE_URL).toBeDefined();
  });
});
