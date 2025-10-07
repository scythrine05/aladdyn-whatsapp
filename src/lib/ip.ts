import path from 'path';
import { browserName, detectOS } from 'detect-browser';
import isLocalhost from 'is-localhost-ip';
import ipaddr from 'ipaddr.js';
import maxmind from 'maxmind';
import {
  DESKTOP_OS,
  DESKTOP_SCREEN_WIDTH,
  IP_ADDRESS_HEADERS,
  LAPTOP_SCREEN_WIDTH,
  MOBILE_OS,
  MOBILE_SCREEN_WIDTH,
} from './constants';
import { safeDecodeURIComponent } from './url';

const MAXMIND = 'maxmind';

const PROVIDER_HEADERS = [
  // Cloudflare headers
  {
    countryHeader: 'cf-ipcountry',
    regionHeader: 'cf-region-code',
    cityHeader: 'cf-ipcity',
  },
  // Vercel headers
  {
    countryHeader: 'x-vercel-ip-country',
    regionHeader: 'x-vercel-ip-country-region',
    cityHeader: 'x-vercel-ip-city',
  },
  // CloudFront headers
  {
    countryHeader: 'cloudfront-viewer-country',
    regionHeader: 'cloudfront-viewer-country-region',
    cityHeader: 'cloudfront-viewer-city',
  },
];

export function getIpAddress(headers: Headers) {
  const customHeader = process.env.CLIENT_IP_HEADER;

  if (customHeader && headers.get(customHeader)) {
    return headers.get(customHeader);
  }

  const header = IP_ADDRESS_HEADERS.find(name => {
    return headers.get(name);
  });

  if (!header) {
    return null;
  }

  const ip = headers.get(header);

  if (!ip) {
    return null;
  }

  if (header === 'x-forwarded-for') {
    return ip?.split(',')?.[0]?.trim();
  }

  if (header === 'forwarded') {
    const match = ip.match(/for=(\[?[0-9a-fA-F:.]+\]?)/);

    if (match) {
      return match[1];
    }
  }

  return ip;
}

export function getDevice(screen: string, os: string) {
  if (!screen) return 'unknown';

  const [width] = screen.split('x');
  
  if (!width) return 'unknown';

  const widthNum = +width;

  if (DESKTOP_OS.includes(os)) {
    if (os === 'Chrome OS' || widthNum < DESKTOP_SCREEN_WIDTH) {
      return 'laptop';
    }
    return 'desktop';
  } else if (MOBILE_OS.includes(os)) {
    if (os === 'Amazon OS' || widthNum > MOBILE_SCREEN_WIDTH) {
      return 'tablet';
    }
    return 'mobile';
  }

  if (widthNum >= DESKTOP_SCREEN_WIDTH) {
    return 'desktop';
  } else if (widthNum >= LAPTOP_SCREEN_WIDTH) {
    return 'laptop';
  } else if (widthNum >= MOBILE_SCREEN_WIDTH) {
    return 'tablet';
  } else {
    return 'mobile';
  }
}

function getRegionCode(country: string, region: string) {
  if (!country || !region) {
    return undefined;
  }

  return region.includes('-') ? region : `${country}-${region}`;
}

function decodeHeader(s: string | undefined | null): string | undefined | null {
  if (s === undefined || s === null) {
    return s;
  }

  return Buffer.from(s, 'latin1').toString('utf-8');
}

function removePortFromIP(ip: string | null | undefined): string | null {
  if (!ip) {
    return null;
  }
  
  const split = ip.split(":");

  // Assuming ip is a valid IPv4/IPv6 address, 3 colons is the minumum for IPv6
  const ipv4 = split.length - 1 < 3;
  return ipv4 ? (split[0] || null) : ip;
}

export async function getLocation(ip: string | null | undefined = '', headers: Headers, hasPayloadIP: boolean) {
  // Handle null/undefined IP
  if (!ip) {
    return undefined;
  }
  
  // Ignore local ips
  if (await isLocalhost(ip)) {
    return undefined;
  }

  if (!hasPayloadIP && !process.env.SKIP_LOCATION_HEADERS) {
    for (const provider of PROVIDER_HEADERS) {
      const countryHeader = headers.get(provider.countryHeader);
      if (countryHeader) {
        const country = decodeHeader(countryHeader);
        const region = decodeHeader(headers.get(provider.regionHeader));
        const city = decodeHeader(headers.get(provider.cityHeader));

        return {
          country: country || undefined,
          region: getRegionCode(country || '', region || ''),
          city: city || undefined,
        };
      }
    }
  }

  // Database lookup
  const globalWithMaxmind = global as any;
  
  if (!globalWithMaxmind[MAXMIND]) {
    const dir = path.join(process.cwd(), 'geo');

    globalWithMaxmind[MAXMIND] = await maxmind.open(
      process.env.GEOLITE_DB_PATH || path.resolve(dir, 'GeoLite2-City.mmdb'),
    );
  }

  // When the client IP is extracted from headers, sometimes the value includes a port
  const cleanIp = removePortFromIP(ip);
  
  if (!cleanIp) {
    return undefined;
  }
  
  const result = globalWithMaxmind[MAXMIND].get(cleanIp);

  if (result) {
    const country = result.country?.iso_code ?? result?.registered_country?.iso_code;
    const region = result.subdivisions?.[0]?.iso_code;
    const city = result.city?.names?.en;

    return {
      country,
      region: getRegionCode(country || '', region || ''),
      city,
    };
  }
  
  return undefined;
}

export async function getClientInfo(request: Request, payload: Record<string, any>) {
  const userAgent = payload?.userAgent || request.headers.get('user-agent');
  const ip = payload?.ip || getIpAddress(request.headers);
  const location = await getLocation(ip, request.headers, !!payload?.ip);
  const country = safeDecodeURIComponent(location?.country);
  const region = safeDecodeURIComponent(location?.region);
  const city = safeDecodeURIComponent(location?.city);
  const browser = browserName(userAgent);
  const os = detectOS(userAgent) as string;
  const device = getDevice(payload?.screen, os);

  return { userAgent, browser, os, ip, country, region, city, device };
}

export function hasBlockedIp(clientIp: string) {
  const ignoreIps = process.env.IGNORE_IP;

  if (ignoreIps) {
    const ips: string[] = [];

    if (ignoreIps) {
      ips.push(...ignoreIps.split(',').map(n => n.trim()));
    }

    const blocked = ips.find(ip => {
      if (ip === clientIp) {
        return true;
      }

      // CIDR notation
      if (ip.indexOf('/') > 0) {
        const addr = ipaddr.parse(clientIp);
        const range = ipaddr.parseCIDR(ip);

        if (addr.kind() === range[0].kind() && addr.match(range)) {
          return true;
        }
      }
      
      return false;
    });
    
    return !!blocked;
  }

  return false;
}