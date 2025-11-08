export interface User {
  id: string;
  email: string;
  name?: string;
  image?: string;
  emailVerified: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthUser {
  id: string;
  email: string;
  name?: string;
  image?: string;
  emailVerified: boolean;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface LogContext {
  userId?: string;
  requestId?: string;
  ip?: string;
  userAgent?: string;
  [key: string]: any;
}

export interface RateLimitConfig {
  windowMs: number;
  max: number;
  message?: string;
  standardHeaders?: boolean;
  legacyHeaders?: boolean;
}

export interface CacheConfig {
  ttl: number;
  key: string;
}

export interface RBACRole {
  id: string;
  name: string;
  permissions: string[];
}

export interface RBACPermission {
  id: string;
  name: string;
  resource: string;
  action: string;
}

export interface AuditLog {
  id: string;
  userId?: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, any>;
  ip?: string;
  userAgent?: string;
  timestamp: Date;
}

export interface TwoFactorSecret {
  secret: string;
  qrCodeUrl: string;
  backupCodes: string[];
}

export interface HealthCheck {
  status: 'healthy' | 'unhealthy';
  timestamp: string;
  uptime: number;
  services: {
    database: 'up' | 'down';
    auth: 'up' | 'down';
  };
}

export interface Genie {
  id: string;
  websiteId: string;
  websiteUrl: string;
  name?: string;
  type: 'onboarding' | 'normal';
  stage: 1 | 2 | 3 | 4 | 5;
  website_type: 'enterprise' | 'E-commerce';
  status: string;
  createdAt: Date;
  updatedAt: Date;
  userId?: string;
}

export interface Prompt {
  id: string;
  genieId: string;
  value: string;
  is_template: boolean;
  website_type: 'enterprise' | 'E-commerce';
  createdAt: Date;
  updatedAt: Date;
}

export interface Quality {
  id: string;
  promptId: string;
  value: string;
  is_template: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface Styling {
  id: string;
  genieId: string;
  value: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface WhatsAppAccount {
  id: string;
  userId: string;
  accessToken: string;
  businessAccountId: string;
  phoneNumberId: string;
  phoneNumber?: string;
  verifiedName?: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}
