import { Request, Response } from 'express';
import { getClientInfo } from '../lib/ip';

/**
 * Get client information (IP, location, device, browser, OS)
 * @route GET /api/whoami
 */
export const whoami = async (req: Request, res: Response) => {
  try {
    const payload = req.body || {};
    
    // Convert Express Request to standard Request-like object for getClientInfo
    const requestLike = {
      headers: {
        get: (name: string) => {
          const value = req.get(name);
          return value || null;
        },
      },
    } as any;
    
    // Get IP from Express request if not in headers
    const expressIp = req.ip || req.socket.remoteAddress;
    
    const { ip, userAgent, device, browser, os, country, region, city } = await getClientInfo(
      requestLike,
      payload,
    );

    res.status(200).json({
      success: true,
      data: {
        ip: ip || expressIp || 'unknown',
        userAgent,
        device,
        browser,
        os,
        country,
        region,
        city,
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
