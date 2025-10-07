import { Request, Response } from 'express';
import { getClientInfo } from '../lib/ip';
import {
  isBot,
  generateVisitorId,
  generateSessionId,
  generateVisitId,
} from '../utils/visitor';

/**
 * Get client information with visitor tracking
 * @route GET /api/whoami
 */
export const whoami = async (req: Request, res: Response): Promise<void> => {
  try {
    const payload = req.body || {};
    
    // Convert Express Request to standard Request-like object for getClientInfo
    const requestLike = {
      headers: {
        get: (name: string) => req.get(name) || null,
      },
    } as any;
    
    // Get client info
    const { ip, userAgent, device, browser, os, country, region, city } = await getClientInfo(
      requestLike,
      payload,
    );

    // Bot check
    if (!process.env.DISABLE_BOT_CHECK && isBot(userAgent)) {
      res.status(200).json({ 
        beep: 'boop',
        message: 'Bot detected'
      });
      return;
    }

    // Generate visitor tracking IDs
    const visitorId = generateVisitorId(ip, userAgent, {
      screen: payload.screen,
      language: payload.language || req.get('accept-language'),
    });

    // Generate session ID (resets monthly)
    const websiteId = process.env.WEBSITE_ID || 'default';
    const sessionId = generateSessionId(websiteId, visitorId);

    // Generate visit ID (resets hourly)
    const visitId = generateVisitId(sessionId);

    // Timestamp
    const timestamp = Math.floor(Date.now() / 1000);

    res.status(200).json({
      success: true,
      data: {
        visitorId,
        sessionId,
        visitId,
        timestamp,
        location: country && region && city ? {
          country,
          region,
          city,
        } : undefined,
        client: {
          device,
          browser,
          os,
        },
      },
    });
  } catch (error: any) {
    console.error('Error getting client info:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get client information',
      message: error.message,
    });
  }
};
