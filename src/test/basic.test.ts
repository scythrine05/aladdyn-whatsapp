import { describe, it, expect } from '@jest/globals';

describe('Basic Functionality Tests', () => {
  it('should run basic tests without server imports', () => {
    expect(1 + 1).toBe(2);
  });

  it('should handle async operations', async () => {
    const result = await Promise.resolve('test');
    expect(result).toBe('test');
  });

  it('should work with arrays', () => {
    const arr = [1, 2, 3];
    expect(arr).toHaveLength(3);
    expect(arr).toContain(2);
  });

  it('should work with objects', () => {
    const obj = { name: 'test', value: 42 };
    expect(obj).toHaveProperty('name', 'test');
    expect(obj).toHaveProperty('value', 42);
  });

  it('should handle custom matchers', () => {
    expect([200, 201, 204]).toContain(200);
    expect([400, 404, 500]).toContain(404);
  });
});
