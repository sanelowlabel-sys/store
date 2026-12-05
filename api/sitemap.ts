import type { IncomingMessage, ServerResponse } from 'http';

export const SHOPIFY_API_VERSION = '2026-10';
export const DEFAULT_SITE_URL = 'https://shop.sanelowmusiclabel.co.za';
const REQUIRED_STORE_DOMAIN = 'sx71id-uy.myshopify.com';

function expandIpv6Words(rawIpv6: string): number[] | null {
  const ipv6 = rawIpv6.toLowerCase();
  if (!ipv6 || ipv6.includes('%')) return null;

  const doubleColonParts = ipv6.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseSide = (side: string): number[] | null => {
    if (!side) return [];
    const tokens = side.split(':');
    const words: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) return null;
      if (token.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const octets = token.split('.');
        if (octets.length !== 4 || octets.some((o) => !/^\d{1,3}$/.test(o) || Number(o) > 255)) {
          return null;
        }
        words.push((Number(octets[0]) << 8) | Number(octets[1]));
        words.push((Number(octets[2]) << 8) | Number(octets[3]));
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        words.push(parseInt(token, 16));
      }
    }
    return words;
  };

  if (doubleColonParts.length === 1) {
    const words = parseSide(doubleColonParts[0]);
    return words && words.length === 8 ? words : null;
  }

  const left = parseSide(doubleColonParts[0]);
  const right = parseSide(doubleColonParts[1]);
  if (!left || !right) return null;
  const missing = 8 - (left.length + right.length);
  if (missing < 1) return null;
  return [...left, ...Array(missing).fill(0), ...right];
}

function isDisallowedPrivateOrLocalIpv4(a: number, b: number, c: number): boolean {
  if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 0 && c === 0) return true;
  if (a === 192 && b === 168) return true;
  if (a === 198 && (b === 18 || b === 19)) return true;
  return false;
}

function isDisallowedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host) return true;
  if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
    return true;
  }

  if (host.startsWith('[') && host.endsWith(']')) {
    const words = expandIpv6Words(host.slice(1, -1));
    if (!words) return true;
    const isAllZero = words.every((w) => w === 0);
    const isLoopback = words.slice(0, 7).every((w) => w === 0) && words[7] === 1;
    if (isAllZero || isLoopback) return true;
    // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast)
    if ((words[0] & 0xfe00) === 0xfc00) return true;
    if ((words[0] & 0xffc0) === 0xfe80) return true;
    if ((words[0] & 0xff00) === 0xff00) return true;
    // IPv4-mapped ::ffff:a.b.c.d
    if (
      words[0] === 0 &&
      words[1] === 0 &&
      words[2] === 0 &&
      words[3] === 0 &&
      words[4] === 0 &&
      words[5] === 0xffff
    ) {
      const a = (words[6] >> 8) & 0xff;
      const b = words[6] & 0xff;
      const c = (words[7] >> 8) & 0xff;
      return isDisallowedPrivateOrLocalIpv4(a, b, c);
    }
    return false;
  }

  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    const octets = host.split('.').map(Number);
    if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) return true;
    return isDisallowedPrivateOrLocalIpv4(octets[0], octets[1], octets[2]);
  }

  if (host.length > 253) return true;
  const labels = host.split('.');
  if (labels.length < 2) return true;
  return !labels.every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label));
}

export function validateSeoOrigin(rawOrigin: unknown): string | null {
  if (typeof rawOrigin !== 'string') return null;
  if (/[\u0000-\u001F\u007F]/.test(rawOrigin)) return null;

  const trimmed = rawOrigin.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
    return null;
  }

  const afterScheme = trimmed.slice(trimmed.indexOf('://') + 3);
  const authority = afterScheme.split(/[/?#]/)[0] || '';
  if (!authority || authority.includes('@') || authority.includes('\\')) {
    return null;
  }

  if (trimmed.includes('?') || trimmed.includes('#')) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null;
  }
  if (parsed.username !== '' || parsed.password !== '') {
    return null;
  }
  if (parsed.pathname !== '/' || parsed.search !== '' || parsed.hash !== '') {
    return null;
  }
  if (isDisallowedHostname(parsed.hostname)) {
    return null;
  }

  return parsed.origin;
}

export function isPreviewDeployment(host?: string): boolean {
  if (process.env.VERCEL_ENV) {
    return process.env.VERCEL_ENV === 'preview' || process.env.VERCEL_ENV === 'development';
  }

  if (host) {
    const cleanHost = host.toLowerCase().split(':')[0];
    if (cleanHost === 'localhost' || cleanHost === '127.0.0.1') {
      return true;
    }
    if (cleanHost.includes('-git-') || cleanHost.includes('preview') || cleanHost.includes('ais-dev')) {
      return true;
    }
  }

  return false;
}

export function getBaseUrl(host?: string): string {
  if (isPreviewDeployment(host)) {
    return DEFAULT_SITE_URL;
  }
  const envUrl =
    process.env.SITE_URL && process.env.SITE_URL.trim()
      ? process.env.SITE_URL
      : process.env.VITE_SITE_URL;
  return validateSeoOrigin(envUrl) || DEFAULT_SITE_URL;
}

export function escapeXml(str: string): string {
  if (!str) return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface SitemapItem {
  handle: string;
  updatedAt?: string;
}

type FetchCatalogueResult =
  | { ok: true; items: SitemapItem[] }
  | { ok: false; statusCode: number; message: string };

export const MAX_PRODUCT_PAGES = 50; // Safety guard for up to 5,000 products
export const MAX_COLLECTION_PAGES = 25; // Safety guard for up to 2,500 collections
const UPSTREAM_TIMEOUT_MS = 10000;

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function formatValidSitemapDate(rawDate: unknown): string | undefined {
  if (typeof rawDate !== 'string') return undefined;
  const trimmed = rawDate.trim();
  if (!trimmed) return undefined;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    if (!isValidCalendarDate(year, month, day)) return undefined;
    return `${dateOnlyMatch[1]}-${dateOnlyMatch[2]}-${dateOnlyMatch[3]}`;
  }

  const isoTimestampMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?(Z|([+-])(\d{2}):(\d{2}))$/i.exec(
      trimmed
    );
  if (!isoTimestampMatch) return undefined;

  const year = Number(isoTimestampMatch[1]);
  const month = Number(isoTimestampMatch[2]);
  const day = Number(isoTimestampMatch[3]);
  const hour = Number(isoTimestampMatch[4]);
  const minute = Number(isoTimestampMatch[5]);
  const second = Number(isoTimestampMatch[6]);

  if (!isValidCalendarDate(year, month, day)) return undefined;
  if (hour > 23 || minute > 59 || second > 59) return undefined;

  if (isoTimestampMatch[8]) {
    const offHour = Number(isoTimestampMatch[9]);
    const offMin = Number(isoTimestampMatch[10]);
    if (offHour > 23 || offMin > 59) return undefined;
  }

  const parsedMs = Date.parse(trimmed);
  if (!Number.isFinite(parsedMs)) return undefined;

  return new Date(parsedMs).toISOString().slice(0, 10);
}

async function fetchPaginatedCatalogue(
  headers: Record<string, string>,
  connectionKey: 'products' | 'collections',
  query: string,
  maxPages: number
): Promise<FetchCatalogueResult> {
  const endpoint = `https://${REQUIRED_STORE_DOMAIN}/api/${SHOPIFY_API_VERSION}/graphql.json`;
  const items: SitemapItem[] = [];
  let cursor: string | null = null;
  let hasNextPage = true;
  let pageCount = 0;

  while (hasNextPage && pageCount < maxPages) {
    pageCount++;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
    let abortListener: (() => void) | null = null;

    let res: Response;
    let json: any;
    try {
      try {
        res = await fetch(endpoint, {
          method: 'POST',
          headers,
          body: JSON.stringify({ query, variables: { cursor } }),
          signal: controller.signal,
        });
      } catch {
        return controller.signal.aborted
          ? {
              ok: false,
              statusCode: 504,
              message: 'Sitemap unavailable: storefront catalogue request timed out.',
            }
          : {
              ok: false,
              statusCode: 502,
              message: 'Sitemap unavailable: failed to reach storefront catalogue.',
            };
      }

      if (!res.ok) {
        if (res.body && !res.body.locked) {
          void res.body.cancel().catch(() => {});
        }
        return {
          ok: false,
          statusCode: 502,
          message: 'Sitemap unavailable: storefront catalogue returned an error.',
        };
      }

      try {
        const jsonPromise = res.json();
        jsonPromise.catch(() => {});

        const abortPromise = new Promise<never>((_resolve, reject) => {
          if (controller.signal.aborted) {
            reject(new Error('Sitemap upstream request aborted'));
            return;
          }
          abortListener = () => {
            reject(new Error('Sitemap upstream request aborted'));
          };
          controller.signal.addEventListener('abort', abortListener, { once: true });
        });

        json = await Promise.race([jsonPromise, abortPromise]);
      } catch {
        if (controller.signal.aborted) {
          if (res.body && !res.body.locked) {
            void res.body.cancel().catch(() => {});
          }
          return {
            ok: false,
            statusCode: 504,
            message: 'Sitemap unavailable: storefront catalogue request timed out.',
          };
        }
        return {
          ok: false,
          statusCode: 502,
          message: 'Sitemap unavailable: malformed storefront catalogue response.',
        };
      }
    } finally {
      if (abortListener) {
        controller.signal.removeEventListener('abort', abortListener);
      }
      clearTimeout(timeoutId);
    }

    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return {
        ok: false,
        statusCode: 502,
        message: 'Sitemap unavailable: malformed storefront catalogue payload.',
      };
    }

    if (Array.isArray(json.errors) && json.errors.length > 0) {
      return {
        ok: false,
        statusCode: 502,
        message: 'Sitemap unavailable: storefront catalogue query failed.',
      };
    }

    const pageData = json.data?.[connectionKey];
    if (!pageData || typeof pageData !== 'object' || Array.isArray(pageData)) {
      return {
        ok: false,
        statusCode: 502,
        message: 'Sitemap unavailable: missing catalogue connection in storefront response.',
      };
    }

    if (!Array.isArray(pageData.edges)) {
      return {
        ok: false,
        statusCode: 502,
        message: 'Sitemap unavailable: malformed catalogue edges in storefront response.',
      };
    }

    for (const edge of pageData.edges) {
      if (!edge || typeof edge !== 'object' || !edge.node || typeof edge.node !== 'object') {
        return {
          ok: false,
          statusCode: 502,
          message: 'Sitemap unavailable: malformed catalogue entry in storefront response.',
        };
      }

      const handle = typeof edge.node.handle === 'string' ? edge.node.handle.trim() : '';
      if (!handle) {
        return {
          ok: false,
          statusCode: 502,
          message: 'Sitemap unavailable: missing item handle in storefront response.',
        };
      }

      items.push({
        handle,
        updatedAt: typeof edge.node.updatedAt === 'string' ? edge.node.updatedAt : undefined,
      });
    }

    const pageInfo = pageData.pageInfo;
    if (
      !pageInfo ||
      typeof pageInfo !== 'object' ||
      typeof pageInfo.hasNextPage !== 'boolean'
    ) {
      return {
        ok: false,
        statusCode: 502,
        message: 'Sitemap unavailable: malformed pagination metadata in storefront response.',
      };
    }

    hasNextPage = pageInfo.hasNextPage;
    if (hasNextPage) {
      const endCursor = typeof pageInfo.endCursor === 'string' ? pageInfo.endCursor.trim() : '';
      if (!endCursor) {
        return {
          ok: false,
          statusCode: 502,
          message: 'Sitemap unavailable: incomplete pagination cursor from storefront.',
        };
      }
      cursor = endCursor;
    } else {
      cursor = null;
    }
  }

  if (hasNextPage) {
    return {
      ok: false,
      statusCode: 503,
      message: 'Sitemap unavailable: catalogue exceeded pagination limit before completion.',
    };
  }

  return { ok: true, items };
}

/**
 * Paginates through all published products in the Shopify Storefront API
 * using cursor-based pagination.
 */
async function fetchAllProducts(headers: Record<string, string>): Promise<FetchCatalogueResult> {
  const query = `
    query SitemapProducts($cursor: String) @inContext(country: ZA) {
      products(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            handle
            updatedAt
          }
        }
      }
    }
  `;

  return fetchPaginatedCatalogue(headers, 'products', query, MAX_PRODUCT_PAGES);
}

/**
 * Paginates through all published collections in the Shopify Storefront API
 * using cursor-based pagination.
 */
async function fetchAllCollections(headers: Record<string, string>): Promise<FetchCatalogueResult> {
  const query = `
    query SitemapCollections($cursor: String) @inContext(country: ZA) {
      collections(first: 100, after: $cursor) {
        pageInfo {
          hasNextPage
          endCursor
        }
        edges {
          node {
            handle
            updatedAt
          }
        }
      }
    }
  `;

  return fetchPaginatedCatalogue(headers, 'collections', query, MAX_COLLECTION_PAGES);
}

function sendSitemapError(
  res: ServerResponse,
  statusCode: number,
  message: string,
  isPreview: boolean
) {
  if (res.headersSent) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  if (isPreview) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  res.end(message);
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const host = typeof req.headers?.host === 'string' ? req.headers.host : '';
  const isPreview = isPreviewDeployment(host);

  try {
    const baseUrl = getBaseUrl(host);
    const privateToken = (process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN || '').trim();
    const publicToken = (process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN || '').trim();

    if (
      privateToken.startsWith('shpat_') ||
      privateToken.startsWith('shpca_') ||
      publicToken.startsWith('shpat_') ||
      publicToken.startsWith('shpca_')
    ) {
      sendSitemapError(
        res,
        500,
        'Sitemap unavailable: storefront configuration is invalid.',
        isPreview
      );
      return;
    }

    if (!privateToken && !publicToken) {
      sendSitemapError(
        res,
        503,
        'Sitemap unavailable: storefront credentials are not configured.',
        isPreview
      );
      return;
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    };

    if (privateToken) {
      headers['Shopify-Storefront-Private-Token'] = privateToken;
    } else {
      headers['X-Shopify-Storefront-Access-Token'] = publicToken;
    }

    // Concurrently paginate products and collections
    const [productsResult, collectionsResult] = await Promise.all([
      fetchAllProducts(headers),
      fetchAllCollections(headers),
    ]);

    if (productsResult.ok === false) {
      sendSitemapError(res, productsResult.statusCode, productsResult.message, isPreview);
      return;
    }

    if (collectionsResult.ok === false) {
      sendSitemapError(res, collectionsResult.statusCode, collectionsResult.message, isPreview);
      return;
    }

    const products = productsResult.items;
    const collections = collectionsResult.items;

    const urls: { loc: string; lastmod?: string; changefreq: string; priority: string }[] = [
      {
        loc: `${baseUrl}/`,
        changefreq: 'daily',
        priority: '1.0',
      },
    ];

    for (const c of collections) {
      if (c.handle) {
        const lastmod = formatValidSitemapDate(c.updatedAt);
        urls.push({
          loc: `${baseUrl}/collections/${encodeURIComponent(c.handle)}`,
          ...(lastmod ? { lastmod } : {}),
          changefreq: 'weekly',
          priority: '0.8',
        });
      }
    }

    for (const p of products) {
      if (p.handle) {
        const lastmod = formatValidSitemapDate(p.updatedAt);
        urls.push({
          loc: `${baseUrl}/products/${encodeURIComponent(p.handle)}`,
          ...(lastmod ? { lastmod } : {}),
          changefreq: 'weekly',
          priority: '0.9',
        });
      }
    }

    // Construct XML with XML entity escaping to avoid XML syntax corruption
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map((u) => {
    const lines = [
      '  <url>',
      `    <loc>${escapeXml(u.loc)}</loc>`,
      ...(u.lastmod ? [`    <lastmod>${escapeXml(u.lastmod)}</lastmod>`] : []),
      `    <changefreq>${escapeXml(u.changefreq)}</changefreq>`,
      `    <priority>${escapeXml(u.priority)}</priority>`,
      '  </url>',
    ];
    return lines.join('\n');
  })
  .join('\n')}
</urlset>`;

    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400'
    );
    if (isPreview) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    res.end(xml);
  } catch (err: any) {
    console.error('[Sitemap Handler Error]:', err);
    sendSitemapError(res, 500, 'Sitemap unavailable: internal error.', isPreview);
  }
}
