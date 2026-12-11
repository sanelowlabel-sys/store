import type { IncomingMessage, ServerResponse } from 'http';
import { parse } from 'url';
import fs from 'fs';
import path from 'path';
import { GALLERY_COPY, GALLERY_ITEMS } from '../src/data/gallery-data';

// Pinned Stable Shopify Storefront API Version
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

export function getRobotsDirective(host?: string): { metaTag: string; headerValue: string } {
  if (isPreviewDeployment(host)) {
    return {
      metaTag: '<meta name="robots" content="noindex, nofollow" />',
      headerValue: 'noindex, nofollow',
    };
  }
  return {
    metaTag: '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />',
    headerValue: 'index, follow',
  };
}

export function stripHtml(html?: string): string {
  if (!html) return '';
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function escapeHtml(str?: string | null): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeXml(str?: string | null): string {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function serializeJsonLd(data: any): string {
  return JSON.stringify(data, null, 2)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

export function generateOrganizationSchema(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${baseUrl}/#organization`,
    name: 'Sanelow Merchant Store',
    url: baseUrl,
    logo: `${baseUrl}/sanelow-logo.jpg`,
    email: 'merch@sanelowmusiclabel.co.za',
    contactPoint: [
      {
        '@type': 'ContactPoint',
        email: 'merch@sanelowmusiclabel.co.za',
        contactType: 'customer service',
        availableLanguage: ['en'],
      },
    ],
    sameAs: [
      'https://sanelowmusiclabel.co.za',
    ],
  };
}

export function generateWebSiteSchema(baseUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${baseUrl}/#website`,
    name: 'Sanelow Merchant Store',
    url: baseUrl,
    publisher: {
      '@id': `${baseUrl}/#organization`,
    },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${baseUrl}/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

export function generateBreadcrumbSchema(items: { name: string; url: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

export function generateProductSchema(productNode: any, baseUrl: string) {
  const cleanDesc = stripHtml(productNode.description || productNode.descriptionHtml || 'Official Sanelow merchandise piece.');
  const canonicalUrl = `${baseUrl}/products/${productNode.handle}`;
  const images: string[] = (productNode.images?.edges || [])
    .map((e: any) => e.node?.url)
    .filter(Boolean);

  const fallbackImage = `${baseUrl}/sanelow-logo.jpg`;
  const productImages = images.length > 0 ? images : [fallbackImage];

  const variants = productNode.variants?.edges?.map((e: any) => e.node) || [];
  const options = productNode.options || [];

  const variesByList: string[] = [];
  for (const opt of options) {
    const optName = (opt.name || '').toLowerCase();
    if (['size', 'sizes'].includes(optName)) {
      variesByList.push('https://schema.org/size');
    } else if (['color', 'colour', 'colors', 'colours'].includes(optName)) {
      variesByList.push('https://schema.org/color');
    }
  }

  const brandObj = productNode.vendor && productNode.vendor.trim()
    ? {
        '@type': 'Brand',
        name: productNode.vendor.trim(),
      }
    : undefined;

  if (variants.length <= 1) {
    const singleVar = variants[0];
    const offer: Record<string, any> = {
      '@type': 'Offer',
      url: singleVar?.id ? `${canonicalUrl}?variant=${encodeURIComponent(singleVar.id)}` : canonicalUrl,
      price: singleVar?.price?.amount || productNode.priceRange?.minVariantPrice?.amount || '0.00',
      priceCurrency: singleVar?.price?.currencyCode || productNode.priceRange?.minVariantPrice?.currencyCode || 'ZAR',
      availability: singleVar
        ? (singleVar.availableForSale ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock')
        : (productNode.availableForSale ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock'),
      itemCondition: 'https://schema.org/NewCondition',
    };

    if (singleVar?.sku && singleVar.sku.trim()) {
      offer.sku = singleVar.sku.trim();
    }

    const singleSchema: Record<string, any> = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: productNode.title,
      description: cleanDesc,
      url: canonicalUrl,
      image: productImages,
      offers: offer,
    };

    if (brandObj) singleSchema.brand = brandObj;
    if (singleVar?.sku && singleVar.sku.trim()) singleSchema.sku = singleVar.sku.trim();

    return singleSchema;
  }

  const hasVariant = variants.map((v: any) => {
    const variantUrl = `${canonicalUrl}?variant=${encodeURIComponent(v.id)}`;
    const variantImg = v.image?.url || productImages[0];
    const variantOffer: Record<string, any> = {
      '@type': 'Offer',
      url: variantUrl,
      price: v.price?.amount || '0.00',
      priceCurrency: v.price?.currencyCode || 'ZAR',
      availability: v.availableForSale
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
    };

    if (v.sku && v.sku.trim()) {
      variantOffer.sku = v.sku.trim();
    }

    const variantProduct: Record<string, any> = {
      '@type': 'Product',
      name: `${productNode.title} - ${v.title}`,
      description: cleanDesc,
      image: variantImg,
      url: variantUrl,
      offers: variantOffer,
    };

    if (v.sku && v.sku.trim()) {
      variantProduct.sku = v.sku.trim();
    }

    if (brandObj) {
      variantProduct.brand = brandObj;
    }

    if (v.selectedOptions && Array.isArray(v.selectedOptions)) {
      for (const so of v.selectedOptions) {
        const nameLower = (so.name || '').toLowerCase();
        if (['size', 'sizes'].includes(nameLower)) {
          variantProduct.size = so.value;
        } else if (['color', 'colour', 'colors', 'colours'].includes(nameLower)) {
          variantProduct.color = so.value;
        }
      }
    }

    return variantProduct;
  });

  const productGroupSchema: Record<string, any> = {
    '@context': 'https://schema.org',
    '@type': 'ProductGroup',
    name: productNode.title,
    description: cleanDesc,
    url: canonicalUrl,
    productGroupID: productNode.id || productNode.handle,
    image: productImages,
    hasVariant,
  };

  if (variesByList.length > 0) {
    productGroupSchema.variesBy = variesByList;
  }

  if (brandObj) {
    productGroupSchema.brand = brandObj;
  }

  return productGroupSchema;
}

export function generateCollectionSchema(collectionNode: any, baseUrl: string) {
  const canonicalUrl = `${baseUrl}/collections/${collectionNode.handle}`;
  const cleanDesc = stripHtml(collectionNode.description || 'Curated Sanelow Merch Collection');
  const products = collectionNode.products?.edges?.map((e: any) => e.node) || [];

  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: collectionNode.title,
    description: cleanDesc,
    url: canonicalUrl,
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: products.map((prod: any, index: number) => ({
        '@type': 'ListItem',
        position: index + 1,
        url: `${baseUrl}/products/${prod.handle}`,
        name: prod.title,
      })),
    },
  };
}

let cachedAssets: { scriptTag: string; styleTag: string } | null = null;

export function getProductionAssetTags(): { scriptTag: string; styleTag: string } {
  if (cachedAssets) return cachedAssets;

  try {
    const distHtmlPath = path.join(process.cwd(), 'dist', 'index.html');
    if (fs.existsSync(distHtmlPath)) {
      const html = fs.readFileSync(distHtmlPath, 'utf8');
      const scriptMatch = html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
      const styleMatch = html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);

      if (scriptMatch && styleMatch) {
        cachedAssets = {
          scriptTag: `<script type="module" crossorigin src="${scriptMatch[1]}"></script>`,
          styleTag: `<link rel="stylesheet" crossorigin href="${styleMatch[1]}">`,
        };
        return cachedAssets;
      }
    }
  } catch {
    // If not found, use development fallback
  }

  return {
    scriptTag: '<script type="module" src="/src/main.tsx"></script>',
    styleTag: '',
  };
}

export interface RenderHtmlOptions {
  title: string;
  description: string;
  canonicalUrl?: string;
  forceNoIndex?: boolean;
  ogType?: 'website' | 'product';
  ogImage?: string;
  host?: string;
  jsonLd?: Record<string, any>[];
  bodyHtml: string;
  initialData?: any;
}

export function renderFullHtmlDocument(options: RenderHtmlOptions): string {
  const {
    title,
    description,
    canonicalUrl,
    forceNoIndex = false,
    ogType = 'website',
    ogImage,
    host,
    jsonLd = [],
    bodyHtml,
    initialData,
  } = options;
  const resolvedOgImage = ogImage ?? `${getBaseUrl(host)}/sanelow-logo.jpg`;

  const robotsMeta = forceNoIndex
    ? '<meta name="robots" content="noindex, nofollow" />'
    : getRobotsDirective(host).metaTag;
  const cleanTitle = escapeHtml(title);
  const cleanDesc = escapeHtml(description);
  const cleanCanonical = canonicalUrl ? escapeHtml(canonicalUrl) : '';
  const cleanOgImage = escapeHtml(resolvedOgImage);
  const canonicalMetaTag = cleanCanonical
    ? `\n    <link rel="canonical" href="${cleanCanonical}" />`
    : '';
  const ogUrlMetaTag = cleanCanonical
    ? `\n    <meta property="og:url" content="${cleanCanonical}" />`
    : '';

  const jsonLdScripts = jsonLd
    .map((data) => `    <script type="application/ld+json">\n${serializeJsonLd(data)}\n    </script>`)
    .join('\n');

  const initialDataScript = initialData
    ? `    <script>window.__INITIAL_DATA__ = ${JSON.stringify(initialData).replace(/</g, '\\u003c')};</script>`
    : '';

  const { scriptTag, styleTag } = getProductionAssetTags();

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${cleanTitle}</title>
    <meta name="description" content="${cleanDesc}" />${canonicalMetaTag}
    ${robotsMeta}
    
    <!-- OpenGraph Social Sharing -->
    <meta property="og:site_name" content="Sanelow Merchant Store" />
    <meta property="og:type" content="${ogType}" />
    <meta property="og:title" content="${cleanTitle}" />
    <meta property="og:description" content="${cleanDesc}" />${ogUrlMetaTag}
    <meta property="og:image" content="${cleanOgImage}" />
    
    <!-- Twitter Cards -->
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${cleanTitle}" />
    <meta name="twitter:description" content="${cleanDesc}" />
    <meta name="twitter:image" content="${cleanOgImage}" />

    <!-- Favicon & Brand Theme -->
    <link rel="icon" type="image/jpeg" href="/sanelow-logo.jpg" />
    <meta name="theme-color" content="#dc2626" />

    <!-- Google Fonts -->
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;600;700&display=swap" rel="stylesheet">
    
    <!-- Production CSS Bundle -->
    ${styleTag}

    <!-- Structured Data (JSON-LD) -->
${jsonLdScripts}

${initialDataScript}
  </head>
  <body class="bg-white text-black font-sans antialiased selection:bg-red-600 selection:text-white">
    <div id="root">${bodyHtml}</div>
    ${scriptTag}
  </body>
</html>`;
}

const GET_PRODUCT_BY_HANDLE_QUERY = `
  query GetProductByHandle($handle: String!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
    product(handle: $handle) {
      id
      handle
      title
      description
      descriptionHtml
      productType
      vendor
      availableForSale
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
        maxVariantPrice {
          amount
          currencyCode
        }
      }
      options {
        id
        name
        values
      }
      images(first: 10) {
        edges {
          node {
            url
            altText
            width
            height
          }
        }
      }
      variants(first: 50) {
        edges {
          node {
            id
            title
            sku
            availableForSale
            price {
              amount
              currencyCode
            }
            selectedOptions {
              name
              value
            }
            image {
              url
              altText
              width
              height
            }
          }
        }
      }
    }
  }
`;

const GET_COLLECTION_BY_HANDLE_QUERY = `
  query GetCollectionByHandle($handle: String!, $country: CountryCode, $language: LanguageCode) @inContext(country: $country, language: $language) {
    collection(handle: $handle) {
      id
      handle
      title
      description
      image {
        url
        altText
        width
        height
      }
      products(first: 50) {
        edges {
          node {
            id
            handle
            title
            description
            productType
            vendor
            availableForSale
            priceRange {
              minVariantPrice {
                amount
                currencyCode
              }
            }
            images(first: 2) {
              edges {
                node {
                  url
                  altText
                }
              }
            }
          }
        }
      }
    }
  }
`;

// Direct execution of Shopify Storefront API queries for server-side rendering
async function executeShopifyQuery(operationName: string, variables: Record<string, any>) {
  const query = operationName === 'GetProductByHandle'
    ? GET_PRODUCT_BY_HANDLE_QUERY
    : operationName === 'GetCollectionByHandle'
    ? GET_COLLECTION_BY_HANDLE_QUERY
    : null;

  if (!query) throw new Error(`Unknown server operation: ${operationName}`);

  const privateToken = process.env.SHOPIFY_STOREFRONT_PRIVATE_TOKEN;
  const publicToken = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

  if (!privateToken && !publicToken) {
    return { configured: false, data: null };
  }

  const endpoint = `https://${REQUIRED_STORE_DOMAIN}/api/${SHOPIFY_API_VERSION}/graphql.json`;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  if (privateToken) {
    headers['Shopify-Storefront-Private-Token'] = privateToken;
  } else if (publicToken) {
    headers['X-Shopify-Storefront-Access-Token'] = publicToken;
  }

  const varsWithContext = {
    country: 'ZA',
    language: 'EN',
    ...variables,
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables: varsWithContext }),
  });

  if (!res.ok) {
    return { configured: true, data: null, status: res.status };
  }

  const json = await res.json();
  const isJsonObject = Boolean(json && typeof json === 'object' && !Array.isArray(json));
  return {
    configured: true,
    data: isJsonObject ? json.data : null,
    errors: isJsonObject ? json.errors : undefined,
  };
}

type ShopifyResourceResolution<T = Record<string, any>> =
  | { status: 'ok'; resource: T }
  | { status: 'not-found' }
  | { status: 'unavailable' };

function resolveShopifyResource<T = Record<string, any>>(
  result: {
    configured?: boolean;
    data?: unknown;
    status?: number;
    errors?: unknown;
  },
  field: 'product' | 'collection'
): ShopifyResourceResolution<T> {
  if (!result.configured) return { status: 'unavailable' };
  if (typeof result.status === 'number' && result.status > 0) {
    return { status: 'unavailable' };
  }
  if (Array.isArray(result.errors) ? result.errors.length > 0 : Boolean(result.errors)) {
    return { status: 'unavailable' };
  }
  if (!result.data || typeof result.data !== 'object' || Array.isArray(result.data)) {
    return { status: 'unavailable' };
  }
  if (!Object.prototype.hasOwnProperty.call(result.data, field)) {
    return { status: 'unavailable' };
  }

  const value = (result.data as Record<string, unknown>)[field];
  if (value === null) {
    return { status: 'not-found' };
  }
  if (typeof value !== 'object' || Array.isArray(value)) {
    return { status: 'unavailable' };
  }

  return { status: 'ok', resource: value as T };
}

function sendTemporaryUnavailableResponse(
  res: ServerResponse,
  host: string | undefined,
  resourceType: 'product' | 'collection'
) {
  res.statusCode = 503;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');

  const unavailableHtml = `
    <main class="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center" aria-labelledby="temporarily-unavailable-heading">
      <section class="max-w-md w-full space-y-5">
        <span class="inline-block px-3 py-1 bg-amber-50 text-amber-800 font-mono text-xs font-bold rounded-lg border border-amber-200">503 — Temporarily Unavailable</span>
        <h1 id="temporarily-unavailable-heading" class="text-2xl sm:text-3xl font-extrabold tracking-tight">Temporarily Unavailable</h1>
        <p class="text-sm text-zinc-600 leading-relaxed">
          This ${resourceType} page is temporarily unavailable while catalogue data cannot be retrieved. Please try again shortly or return to the storefront.
        </p>
        <div class="pt-2">
          <a href="/" class="inline-block px-5 py-2.5 rounded-xl bg-black hover:bg-zinc-800 text-white font-semibold text-xs uppercase tracking-wider transition-colors">
            Return to Storefront
          </a>
        </div>
      </section>
    </main>
  `;

  res.end(
    renderFullHtmlDocument({
      title: 'Temporarily Unavailable | Sanelow Merchant Store',
      description:
        'This storefront page is temporarily unavailable. Please try again shortly.',
      forceNoIndex: true,
      host,
      bodyHtml: unavailableHtml,
    })
  );
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const parsedUrl = parse(req.url || '/', true);
    const host = req.headers.host || '';
    const baseUrl = getBaseUrl(host);
    const query = parsedUrl.query;

    const rawType = typeof query.type === 'string' ? query.type.trim() : '';
    const rawHandle = typeof query.handle === 'string' ? query.handle.trim() : '';

    let type = rawType;
    let handle = rawHandle;

    const pathname = parsedUrl.pathname || '/';
    if (!type) {
      const productMatch = pathname.match(/^\/products\/([a-zA-Z0-9_\-]+)\/?$/);
      if (productMatch) {
        type = 'product';
        handle = productMatch[1];
      } else {
        const collectionMatch = pathname.match(/^\/collections\/([a-zA-Z0-9_\-]+)\/?$/);
        if (collectionMatch) {
          type = 'collection';
          handle = collectionMatch[1];
        } else if (/^\/(?:gallery|lookbook)\/?$/.test(pathname)) {
          type = 'gallery';
        } else if (pathname === '/' || pathname === '/api/render') {
          type = 'home';
        } else {
          type = 'not-found';
        }
      }
    }

    const robots = getRobotsDirective(host);
    const hasValidHandle = /^[a-zA-Z0-9_\-]+$/.test(handle);

    // 1. PRODUCT PAGE SSR
    if (type === 'product' && hasValidHandle) {
      try {
        const result = await executeShopifyQuery('GetProductByHandle', { handle });
        const resolution = resolveShopifyResource(result, 'product');

        if (resolution.status === 'unavailable') {
          sendTemporaryUnavailableResponse(res, host, 'product');
          return;
        }

        // Real HTTP 404 only for explicit product: null without upstream errors
        if (resolution.status === 'not-found') {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');

          const notFoundHtml = `
            <main class="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center" aria-labelledby="piece-not-found-heading">
              <div class="max-w-md w-full space-y-6">
                <span class="inline-block px-3 py-1 bg-red-100 text-red-600 font-mono text-xs font-bold rounded-full">HTTP 404</span>
                <h1 id="piece-not-found-heading" class="text-3xl font-black uppercase tracking-tight">Piece Not Found</h1>
                <p class="text-sm text-zinc-600 leading-relaxed">
                  The product requested ("${escapeHtml(handle)}") is not currently available in the active archive or does not exist on Shopify.
                </p>
                <div class="pt-4">
                  <a href="/" class="inline-block px-6 py-3 rounded-xl bg-black hover:bg-zinc-800 text-white font-bold text-xs uppercase tracking-wider transition-colors">
                    Return to Archive Storefront
                  </a>
                </div>
              </div>
            </main>
          `;

          const fullDoc = renderFullHtmlDocument({
            title: 'Piece Not Found | Sanelow Merchant Store',
            description: 'The requested product is not available in the Sanelow catalogue.',
            forceNoIndex: true,
            host,
            bodyHtml: notFoundHtml,
          });

          res.end(fullDoc);
          return;
        }

        const product = resolution.resource;

        // Found Product -> Render 200 with truthful metadata & JSON-LD
        const title = `${product.title} | Sanelow Merchant Store`;
        const description = stripHtml(product.description || 'Authentic Sanelow merchandise piece.');
        const canonicalUrl = `${baseUrl}/products/${product.handle}`;
        const primaryImage = product.images?.edges?.[0]?.node?.url || `${baseUrl}/sanelow-logo.jpg`;

        const productJsonLd = generateProductSchema(product, baseUrl);
        const breadcrumbsJsonLd = generateBreadcrumbSchema([
          { name: 'Home', url: `${baseUrl}/` },
          { name: 'Merch Catalogue', url: `${baseUrl}/#catalog` },
          { name: product.title, url: canonicalUrl },
        ]);

        const minPrice = product.priceRange?.minVariantPrice?.amount || '0.00';
        const currency = product.priceRange?.minVariantPrice?.currencyCode || 'ZAR';

        const bodyHtml = `
          <article class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
            <nav aria-label="Breadcrumb" class="mb-6 text-xs font-mono text-zinc-500">
              <ol class="flex items-center gap-2">
                <li><a href="/" class="hover:text-black">Home</a></li>
                <li>/</li>
                <li><a href="/#catalog" class="hover:text-black">Merch</a></li>
                <li>/</li>
                <li class="text-black font-bold" aria-current="page">${escapeHtml(product.title)}</li>
              </ol>
            </nav>
            <div class="grid grid-cols-1 lg:grid-cols-2 gap-12">
              <div class="relative aspect-[4/5] bg-zinc-100 rounded-2xl overflow-hidden border border-zinc-200">
                <img src="${escapeHtml(primaryImage)}" alt="${escapeHtml(product.title)}" class="w-full h-full object-cover" width="800" height="1000" />
              </div>
              <div class="space-y-6">
                <div>
                  <span class="text-xs font-mono font-bold text-red-600 uppercase tracking-wider">${escapeHtml(product.productType || 'Exclusive Piece')}</span>
                  <h1 class="text-3xl sm:text-4xl font-black text-black tracking-tight mt-1">${escapeHtml(product.title)}</h1>
                  <p class="text-2xl font-black text-black mt-3">${escapeHtml(currency)} ${escapeHtml(minPrice)}</p>
                </div>
                <div class="prose text-sm text-zinc-600 leading-relaxed">
                  <p>${escapeHtml(description)}</p>
                </div>
                <div class="pt-4">
                  <span class="inline-block px-3 py-1 rounded-full text-xs font-mono font-semibold ${product.availableForSale ? 'bg-emerald-100 text-emerald-800' : 'bg-zinc-200 text-zinc-700'}">
                    ${product.availableForSale ? 'In stock' : 'Unavailable'}
                  </span>
                </div>
              </div>
            </div>
          </article>
        `;

        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Robots-Tag', robots.headerValue);

        const fullDoc = renderFullHtmlDocument({
          title,
          description,
          canonicalUrl,
          ogType: 'product',
          ogImage: primaryImage,
          host,
          jsonLd: [productJsonLd, breadcrumbsJsonLd],
          bodyHtml,
          initialData: { type: 'product', product },
        });

        res.end(fullDoc);
        return;
      } catch {
        sendTemporaryUnavailableResponse(res, host, 'product');
        return;
      }
    }

    // 2. COLLECTION PAGE SSR
    if (type === 'collection' && hasValidHandle) {
      try {
        const result = await executeShopifyQuery('GetCollectionByHandle', { handle });
        const resolution = resolveShopifyResource(result, 'collection');

        if (resolution.status === 'unavailable') {
          sendTemporaryUnavailableResponse(res, host, 'collection');
          return;
        }

        // Real HTTP 404 only for explicit collection: null without upstream errors
        if (resolution.status === 'not-found') {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('X-Robots-Tag', 'noindex, nofollow');

          const notFoundHtml = `
            <main class="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center" aria-labelledby="collection-not-found-heading">
              <div class="max-w-md w-full space-y-6">
                <span class="inline-block px-3 py-1 bg-red-100 text-red-600 font-mono text-xs font-bold rounded-full">HTTP 404</span>
                <h1 id="collection-not-found-heading" class="text-3xl font-black uppercase tracking-tight">Collection Not Found</h1>
                <p class="text-sm text-zinc-600 leading-relaxed">
                  The collection requested ("${escapeHtml(handle)}") is not currently available or does not exist on Shopify.
                </p>
                <div class="pt-4">
                  <a href="/" class="inline-block px-6 py-3 rounded-xl bg-black hover:bg-zinc-800 text-white font-bold text-xs uppercase tracking-wider transition-colors">
                    Return to Storefront
                  </a>
                </div>
              </div>
            </main>
          `;

          const fullDoc = renderFullHtmlDocument({
            title: 'Collection Not Found | Sanelow Merchant Store',
            description: 'The requested collection does not exist.',
            forceNoIndex: true,
            host,
            bodyHtml: notFoundHtml,
          });

          res.end(fullDoc);
          return;
        }

        const collection = resolution.resource;

        const title = `${collection.title} | Sanelow Merchant Store`;
        const description = stripHtml(collection.description || 'Exclusive Sanelow collection pieces.');
        const canonicalUrl = `${baseUrl}/collections/${collection.handle}`;
        const primaryImage = collection.image?.url || `${baseUrl}/sanelow-logo.jpg`;

        const collectionJsonLd = generateCollectionSchema(collection, baseUrl);
        const breadcrumbsJsonLd = generateBreadcrumbSchema([
          { name: 'Home', url: `${baseUrl}/` },
          { name: 'Collections', url: `${baseUrl}/#catalog` },
          { name: collection.title, url: canonicalUrl },
        ]);

        const products = collection.products?.edges?.map((e: any) => e.node) || [];
        const hideVisibleHeading =
          String(collection.handle || handle).trim().toLowerCase() === 'sanelow-merch-group';
        const rawCollectionDescription = stripHtml(collection.description || '');
        const collectionHeaderHtml = hideVisibleHeading
          ? rawCollectionDescription
            ? `<div class="border-b border-zinc-200 pb-6 mb-8">
              <h1 class="sr-only">${escapeHtml(collection.title)}</h1>
              <p class="text-sm text-zinc-600 max-w-2xl">${escapeHtml(rawCollectionDescription)}</p>
            </div>`
            : `<h1 class="sr-only">${escapeHtml(collection.title)}</h1>`
          : `<div class="border-b border-zinc-200 pb-8 mb-8">
              <h1 class="text-3xl sm:text-4xl font-black text-black tracking-tight">${escapeHtml(collection.title)}</h1>
              <p class="text-sm text-zinc-600 mt-2 max-w-2xl">${escapeHtml(description)}</p>
            </div>`;

        const bodyHtml = `
          <section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
            <nav aria-label="Breadcrumb" class="mb-6 text-xs font-mono text-zinc-500">
              <ol class="flex items-center gap-2">
                <li><a href="/" class="hover:text-black">Home</a></li>
                <li>/</li>
                <li><a href="/#catalog" class="hover:text-black">Collections</a></li>
                <li>/</li>
                <li class="text-black font-bold" aria-current="page">${escapeHtml(collection.title)}</li>
              </ol>
            </nav>
            ${collectionHeaderHtml}
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              ${products
                .map(
                  (prod: any) => `
                <div class="rounded-2xl border border-zinc-200 p-4 flex flex-col justify-between">
                  <a href="/products/${escapeHtml(prod.handle)}" class="group block">
                    <div class="aspect-[4/5] bg-zinc-100 rounded-xl overflow-hidden mb-3">
                      <img src="${escapeHtml(prod.images?.edges?.[0]?.node?.url || primaryImage)}" alt="${escapeHtml(prod.title)}" class="w-full h-full object-cover group-hover:scale-105 transition-transform" loading="lazy" />
                    </div>
                    <h2 class="text-sm font-black text-black group-hover:text-red-600 transition-colors">${escapeHtml(prod.title)}</h2>
                  </a>
                  <p class="text-xs font-mono font-bold mt-2">${escapeHtml(prod.priceRange?.minVariantPrice?.currencyCode || 'ZAR')} ${escapeHtml(prod.priceRange?.minVariantPrice?.amount || '0.00')}</p>
                </div>
              `
                )
                .join('')}
            </div>
          </section>
        `;

        res.statusCode = 200;
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('X-Robots-Tag', robots.headerValue);

        const fullDoc = renderFullHtmlDocument({
          title,
          description,
          canonicalUrl,
          ogImage: primaryImage,
          host,
          jsonLd: [collectionJsonLd, breadcrumbsJsonLd],
          bodyHtml,
          initialData: { type: 'collection', collection },
        });

        res.end(fullDoc);
        return;
      } catch {
        sendTemporaryUnavailableResponse(res, host, 'collection');
        return;
      }
    }

    // 3. GALLERY PAGE SSR (/gallery & /lookbook alias)
    if (type === 'gallery' || (!rawType && /^\/(?:gallery|lookbook)\/?$/.test(pathname))) {
      const title = GALLERY_COPY.pageTitle;
      const description = GALLERY_COPY.metaDescription;
      const canonicalUrl = `${baseUrl}/gallery`;
      const primaryImage = `${baseUrl}/sanelow-logo.jpg`;

      const breadcrumbsJsonLd = generateBreadcrumbSchema([
        { name: 'Home', url: `${baseUrl}/` },
        { name: 'Gallery', url: canonicalUrl },
      ]);

      const gallerySummaryCards = GALLERY_ITEMS.map((item) => {
        const lookLabel = escapeHtml(item.title);
        const garmentLinksHtml = item.garments
          .map((garment) => {
            const roleText = escapeHtml(`${garment.roleLabel} · ${garment.colourway}`);
            const garmentTitle = escapeHtml(garment.title);
            const handle = escapeHtml(garment.handle);
            return `
              <li>
                <a href="/products/${handle}" class="flex items-start justify-between gap-2.5 rounded-xl border border-zinc-200 bg-stone-50 px-3 py-2 hover:border-slate-900 hover:bg-white text-left">
                  <span class="min-w-0">
                    <span class="block text-[10px] font-mono uppercase tracking-wider text-zinc-500">${roleText}</span>
                    <span class="block text-xs font-bold text-black leading-snug mt-0.5">${garmentTitle}</span>
                  </span>
                </a>
              </li>`;
          })
          .join('');
        return `
          <article class="bg-white rounded-2xl border border-zinc-200 p-4 flex flex-col gap-3">
            <div class="flex items-center justify-between gap-2">
              <span class="text-[11px] font-mono uppercase tracking-wider text-zinc-500">${lookLabel}</span>
              <span class="text-[11px] font-mono text-zinc-500">Styled together</span>
            </div>
            <ul class="space-y-2">
              ${garmentLinksHtml}
            </ul>
          </article>`;
      }).join('');

      const bodyHtml = `
        <div class="min-h-screen bg-stone-50 text-slate-900">
          <header class="bg-white border-b border-zinc-200 py-10 sm:py-14">
            <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <nav aria-label="Breadcrumb" class="mb-4 text-xs font-mono text-zinc-500">
                <ol class="flex items-center gap-2">
                  <li><a href="/" class="hover:text-red-600">Sanelow Store</a></li>
                  <li aria-hidden="true">/</li>
                  <li class="text-black font-semibold" aria-current="page">Gallery</li>
                </ol>
              </nav>
              <div class="max-w-2xl space-y-2.5">
                <h1 class="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">${escapeHtml(GALLERY_COPY.heading)}</h1>
                <p class="text-base sm:text-lg text-slate-700 leading-relaxed">${escapeHtml(GALLERY_COPY.subtitle)}</p>
                <p class="text-xs text-slate-500 leading-relaxed pt-0.5">${escapeHtml(GALLERY_COPY.discreetNote)}</p>
              </div>
            </div>
          </header>
          <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
            <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8">
              ${gallerySummaryCards}
            </div>
          </main>
        </div>
      `;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', robots.headerValue);

      const fullDoc = renderFullHtmlDocument({
        title,
        description,
        canonicalUrl,
        ogImage: primaryImage,
        host,
        jsonLd: [breadcrumbsJsonLd],
        bodyHtml,
        initialData: { type: 'gallery' },
      });

      res.end(fullDoc);
      return;
    }

    // 4. EXPLICIT HOME PAGE SSR ONLY
    if (type === 'home') {
      const defaultTitle = 'Sanelow Merchant Store | Official Streetwear & Merch';
      const defaultDesc =
        'Official Sanelow merchandise store. Exclusive heavyweight hoodies, graphic tees, outerwear and accessories crafted in South Africa.';
      const defaultCanonical = baseUrl;

      res.statusCode = 200;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', robots.headerValue);

      const fullDoc = renderFullHtmlDocument({
        title: defaultTitle,
        description: defaultDesc,
        canonicalUrl: defaultCanonical,
        host,
        jsonLd: [
          generateOrganizationSchema(baseUrl),
          generateWebSiteSchema(baseUrl),
        ],
        bodyHtml: '<div id="app-loading-placeholder"></div>',
      });

      res.end(fullDoc);
      return;
    }

    // 5. TRUTHFUL 404 NOT FOUND FOR UNSUPPORTED ROUTES & UNKNOWN RENDER TYPES
    res.statusCode = 404;
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');

    const notFoundBodyHtml = `
      <main class="min-h-screen bg-white text-black flex flex-col items-center justify-center p-6 text-center" aria-labelledby="page-not-found-heading">
        <section class="max-w-md w-full space-y-5">
          <span class="inline-block px-3 py-1 bg-red-50 text-red-600 font-mono text-xs font-bold rounded-lg border border-red-200">404 — Not Found</span>
          <h1 id="page-not-found-heading" class="text-2xl sm:text-3xl font-extrabold tracking-tight">Page Not Found</h1>
          <p class="text-sm text-zinc-600 leading-relaxed">
            The page requested does not exist on the Sanelow Merchant Store or may have moved.
          </p>
          <div class="pt-2">
            <a href="/" class="inline-block px-5 py-2.5 rounded-xl bg-black hover:bg-zinc-800 text-white font-semibold text-xs uppercase tracking-wider transition-colors">
              Return to Storefront
            </a>
          </div>
        </section>
      </main>
    `;

    const notFoundDoc = renderFullHtmlDocument({
      title: 'Page Not Found | Sanelow Merchant Store',
      description: 'The requested page does not exist on the Sanelow Merchant Store.',
      forceNoIndex: true,
      host,
      bodyHtml: notFoundBodyHtml,
      initialData: { type: 'not-found' },
    });

    res.end(notFoundDoc);
  } catch (err: any) {
    try {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.end('<!doctype html><html><body><h1>Internal Server Error</h1></body></html>');
    } catch {
      // Ignore if response already finalized
    }
  }
}
