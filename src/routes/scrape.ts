import express from 'express';
import { PuppeteerWebBaseLoader } from '@langchain/community/document_loaders/web/puppeteer';
import puppeteer, { Browser, Page } from 'puppeteer';
import { createLogger } from '../utils/logger.js';

const router = express.Router();
const logger = createLogger({ service: 'scrape' });

// Browser pool for better performance
let browserPool: Browser[] = [];
const MAX_BROWSERS = 3;
const BROWSER_POOL_SIZE = 2;

// Simple in-memory cache
const cache = new Map<string, { data: any; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

// Initialize browser pool
async function initializeBrowserPool() {
  try {
    for (let i = 0; i < BROWSER_POOL_SIZE; i++) {
      const browser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-accelerated-2d-canvas',
          '--no-first-run',
          '--no-zygote',
          '--disable-gpu'
        ],
      });
      browserPool.push(browser);
    }
    logger.info(`Browser pool initialized with ${browserPool.length} browsers`);
  } catch (error) {
    logger.error('Failed to initialize browser pool:', error);
  }
}

// Get available browser from pool
async function getBrowser(): Promise<Browser> {
  if (browserPool.length > 0) {
    return browserPool.pop()!;
  }
  
  // Create new browser if pool is empty
  return await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--no-first-run',
      '--no-zygote',
      '--disable-gpu'
    ],
  });
}

// Return browser to pool
function returnBrowser(browser: Browser) {
  if (browserPool.length < MAX_BROWSERS && !browser.isConnected()) {
    browserPool.push(browser);
  } else {
    browser.close();
  }
}

// Initialize browser pool on startup
initializeBrowserPool();

// Graceful shutdown
process.on('SIGINT', async () => {
  logger.info('Shutting down browser pool...');
  for (const browser of browserPool) {
    try {
      await browser.close();
    } catch (error) {
      logger.error('Error closing browser:', error);
    }
  }
  process.exit(0);
});

process.on('SIGTERM', async () => {
  logger.info('Shutting down browser pool...');
  for (const browser of browserPool) {
    try {
      await browser.close();
    } catch (error) {
      logger.error('Error closing browser:', error);
    }
  }
  process.exit(0);
});

/**
 * @swagger
 * /api/scrape:
 *   post:
 *     summary: Scrape a webpage and extract content and links
 *     tags: [Scraping]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - url
 *             properties:
 *               url:
 *                 type: string
 *                 description: The URL to scrape
 *                 example: https://example.com
 *     responses:
 *       200:
 *         description: Successfully scraped the webpage
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 content:
 *                   type: string
 *                   description: Extracted text content from the page
 *                 internalLinks:
 *                   type: array
 *                   items:
 *                     type: string
 *                   description: List of internal links found on the page
 *                 externalLinks:
 *                   type: array
 *                   items:
 *                     type: string
 *                   description: List of external links found on the page
 *       400:
 *         description: URL is required
 *       500:
 *         description: Failed to scrape URL
 */
// Fast scraping function using browser pool
async function scrapeWithPool(url: string): Promise<{ content: string; internalLinks: string[]; externalLinks: string[] }> {
  const browser = await getBrowser();
  let page: Page | null = null;
  
  try {
    page = await browser.newPage();
    
    // Set faster timeout and disable unnecessary resources
    await page.setRequestInterception(true);
    page.on('request', (req: any) => {
      const resourceType = req.resourceType();
      if (['stylesheet', 'font', 'image', 'media'].includes(resourceType)) {
        req.abort();
      } else {
        req.continue();
      }
    });

    // Navigate with shorter timeout
    await page.goto(url, {
      waitUntil: 'domcontentloaded',
      timeout: 10000, // Reduced from 30s to 10s
    });

    // Extract content and links in one go
    const result = await page.evaluate(() => {
      // Get text content
      const textContent = document.body.innerText || document.body.textContent || '';
      
      // Extract links
      const links = Array.from(document.querySelectorAll('a[href]'))
        .map(link => link.getAttribute('href'))
        .filter(href => href && !href.startsWith('#') && !href.startsWith('javascript:') && !href.startsWith('mailto:') && !href.startsWith('tel:'));

      return {
        content: textContent,
        links: links
      };
    });

    return {
      content: result.content.slice(0, 5000),
      internalLinks: [],
      externalLinks: []
    };

  } catch (error) {
    logger.error(`Scraping error for ${url}:`, error);
    throw error;
  } finally {
    if (page) {
      await page.close();
    }
    returnBrowser(browser);
  }
}

router.post('/', async (req, res) => {
  try {
    const { url } = req.body;

    if (!url) {
      logger.warn('Scrape request without URL');
      return res.status(400).json({ error: 'URL is required' });
    }

    // Check cache first
    const cacheKey = url;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
      logger.info(`Cache hit for URL: ${url}`);
      return res.json(cached.data);
    }

    const startTime = Date.now();
    logger.info(`Starting scrape for URL: ${url}`);

    // Try fast scraping first
    let result;
    try {
      result = await scrapeWithPool(url);
    } catch (error) {
      logger.warn(`Fast scraping failed for ${url}, falling back to LangChain:`, error);
      
      // Fallback to original method if fast scraping fails
      const loader = new PuppeteerWebBaseLoader(url, {
        launchOptions: {
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
        },
        gotoOptions: {
          waitUntil: 'domcontentloaded',
          timeout: 15000, // Reduced from 30s
        },
        evaluate: async (page, browser) => {
          const result = await page.evaluate(() => document.body.innerHTML);
          await browser.close();
          return result;
        },
      });

      const docs = await loader.load();
      const html = docs[0]?.pageContent || '';
      
      // Extract text content (remove HTML tags)
      const textContent = html
        .replace(/<[^>]*>?/gm, '')
        .replace(/\s+/g, ' ')
        .trim();

      result = {
        content: textContent.slice(0, 5000),
        internalLinks: [],
        externalLinks: []
      };
    }

    // Cache the result
    cache.set(cacheKey, {
      data: result,
      timestamp: Date.now()
    });

    // Clean up old cache entries
    if (cache.size > 100) {
      const now = Date.now();
      for (const [key, value] of cache.entries()) {
        if (now - value.timestamp > CACHE_TTL) {
          cache.delete(key);
        }
      }
    }

    logger.info(`Successfully scraped ${url} in ${Date.now() - startTime}ms`);

    return res.json(result);
  } catch (error) {
    logger.error('Scraping error:', error);
    return res.status(500).json({
      error: 'Failed to scrape URL',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;

