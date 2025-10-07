import crypto from 'crypto';

/**
 * Generate a hash from a string using SHA256
 */
export function hash(...args: string[]): string {
  return crypto.createHash('sha256').update(args.join('')).digest('hex');
}

/**
 * Generate a UUID v5 from namespace and data
 */
export function uuid(...args: any[]): string {
  const data = args.join('');
  return crypto.createHash('sha1').update(data).digest('hex').substring(0, 36);
}

/**
 * Get the start of the current month
 */
export function startOfMonth(date: Date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1, 0, 0, 0, 0);
}

/**
 * Get the start of the current hour
 */
export function startOfHour(date: Date = new Date()): Date {
  const d = new Date(date);
  d.setMinutes(0, 0, 0);
  return d;
}

/**
 * Get the start of the current day
 */
export function startOfDay(date: Date = new Date()): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Check if user agent is a bot
 */
export function isBot(userAgent: string | null | undefined): boolean {
  if (!userAgent) return false;
  
  const botPatterns = [
    /bot/i,
    /crawler/i,
    /spider/i,
    /crawling/i,
    /google/i,
    /baidu/i,
    /bing/i,
    /msn/i,
    /duckduckgo/i,
    /teoma/i,
    /slurp/i,
    /yandex/i,
    /headless/i,
    /phantom/i,
    /selenium/i,
    /puppeteer/i,
    /curl/i,
    /wget/i,
    /http/i,
    /axios/i,
    /fetch/i,
  ];
  
  return botPatterns.some(pattern => pattern.test(userAgent));
}

/**
 * Generate a visitor fingerprint ID
 */
export function generateVisitorId(
  ip: string | null | undefined,
  userAgent: string | null | undefined,
  additionalData?: Record<string, any>
): string {
  const data = [
    ip || 'unknown',
    userAgent || 'unknown',
    additionalData?.screen || '',
    additionalData?.language || '',
  ];
  
  return uuid(...data);
}

/**
 * Generate a session ID based on visitor data and time salt
 */
export function generateSessionId(
  websiteId: string,
  visitorId: string,
  date: Date = new Date()
): string {
  const sessionSalt = hash(startOfMonth(date).toUTCString());
  return uuid(websiteId, visitorId, sessionSalt);
}

/**
 * Generate a visit ID based on session and time salt
 */
export function generateVisitId(
  sessionId: string,
  date: Date = new Date()
): string {
  const visitSalt = hash(startOfHour(date).toUTCString());
  return uuid(sessionId, visitSalt);
}
