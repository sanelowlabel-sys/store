import {
  Product,
  ShopifyCart,
  ShopifyCartLine,
  ShopifyVariant,
  Category,
  ProductColor,
  ShopifyCollection,
  CustomerAccountOrder,
  CustomerProfile,
  CustomerSession,
  CustomerOrdersPage,
  OrderMoney,
  ConnectionCompleteness,
} from '../types';

export const SHOPIFY_STORE_DOMAIN =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_SHOPIFY_STORE_DOMAIN) ||
  (typeof process !== 'undefined' && (process.env?.SHOPIFY_STORE_DOMAIN || process.env?.VITE_SHOPIFY_STORE_DOMAIN)) ||
  'sx71id-uy.myshopify.com';

// Configurable Shopify Hosted Customer Account URL (from Shopify Admin -> Settings -> Customer accounts)
// Do NOT invent or infer an account URL from the storefront domain.
export const SHOPIFY_CUSTOMER_ACCOUNT_URL: string = (
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_SHOPIFY_CUSTOMER_ACCOUNT_URL || import.meta.env?.SHOPIFY_CUSTOMER_ACCOUNT_URL)) ||
  (typeof process !== 'undefined' && (process.env?.SHOPIFY_CUSTOMER_ACCOUNT_URL || process.env?.VITE_SHOPIFY_CUSTOMER_ACCOUNT_URL)) ||
  ''
).trim();

// Feature flag controlling custom Customer Account API dashboard rollout
export const ENABLE_CUSTOM_CUSTOMER_ACCOUNTS: boolean = (
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS || import.meta.env?.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS)) ||
  (typeof process !== 'undefined' && (process.env?.ENABLE_CUSTOM_CUSTOMER_ACCOUNTS || process.env?.VITE_ENABLE_CUSTOM_CUSTOMER_ACCOUNTS)) ||
  'false'
).toString() === 'true';

export const SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID: string = (
  (typeof import.meta !== 'undefined' && (import.meta.env?.VITE_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || import.meta.env?.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID)) ||
  (typeof process !== 'undefined' && (process.env?.SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID || process.env?.VITE_SHOPIFY_CUSTOMER_ACCOUNT_CLIENT_ID)) ||
  ''
).trim();

export const DEFAULT_COUNTRY = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEFAULT_COUNTRY_CODE) ||
  (typeof process !== 'undefined' && (process.env?.DEFAULT_COUNTRY_CODE || process.env?.VITE_DEFAULT_COUNTRY_CODE)) ||
  'ZA'
).toUpperCase();

export const DEFAULT_CURRENCY =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEFAULT_CURRENCY) ||
  (typeof process !== 'undefined' && (process.env?.DEFAULT_CURRENCY || process.env?.VITE_DEFAULT_CURRENCY)) ||
  'USD';

// Centralized customer-facing store contact email
export const STORE_CONTACT_EMAIL = 'merch@sanelowmusiclabel.co.za';

const CART_STORAGE_KEY = 'sanelow_shopify_cart_id';

// Clean currency formatter using native Intl with South Africa context and explicit USD display
export function formatPrice(amount: number | string, currency: string = DEFAULT_CURRENCY): string {
  const num = typeof amount === 'string' ? parseFloat(amount) : amount;
  const curr = (currency || DEFAULT_CURRENCY).toUpperCase();
  if (isNaN(num)) return `${curr} 0.00`;

  try {
    if (curr === 'USD') {
      const formatted = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(num);
      return `${formatted} USD`;
    }
    return new Intl.NumberFormat(curr === 'ZAR' ? 'en-ZA' : 'en-US', {
      style: 'currency',
      currency: curr,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch {
    if (curr === 'USD') {
      return `$${num.toFixed(2)} USD`;
    }
    if (curr === 'ZAR') {
      return `R ${num.toFixed(2)}`;
    }
    return `${curr} ${num.toFixed(2)}`;
  }
}

let customShopifyFetch: any = null;

export function setCustomShopifyFetchForTest(fn: any) {
  customShopifyFetch = fn;
}

// Low-level caller: routes operations exclusively through the secure /api/shopify serverless proxy.
// The browser sends { operation, variables } - never raw GraphQL queries.
export async function shopifyFetch<T>({
  operation,
  variables = {},
}: {
  operation: string;
  variables?: Record<string, unknown>;
}): Promise<{ data?: T; errors?: any[]; configured: boolean; message?: string }> {
  if (customShopifyFetch) {
    return customShopifyFetch({ operation, variables });
  }

  try {
    const proxyResponse = await fetch('/api/shopify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ operation, variables }),
    });

    if (proxyResponse.status === 503) {
      const errJson = await proxyResponse.json().catch(() => ({}));
      return {
        configured: false,
        message:
          errJson.message ||
          'Shopify Storefront Access Token is not configured on the server. Please add SHOPIFY_STOREFRONT_ACCESS_TOKEN in Vercel.',
      };
    }

    if (!proxyResponse.ok) {
      const errJson = await proxyResponse.json().catch(() => ({}));
      return {
        configured: true,
        errors: [{ message: errJson.message || `Proxy error: HTTP ${proxyResponse.status}` }],
      };
    }

    const result = await proxyResponse.json();
    return { data: result.data, errors: result.errors, configured: true };
  } catch (err: any) {
    return {
      configured: false,
      message: err?.message || 'Failed to connect to the /api/shopify proxy endpoint.',
    };
  }
}

// Helper: infer category from tags, productType, and title
function mapCategory(productType: string, tags: string[], title: string): Category {
  const text = `${productType} ${tags.join(' ')} ${title}`.toLowerCase();
  if (text.includes('hoodie') || text.includes('fleece') || text.includes('sweater') || text.includes('crewneck')) {
    return 'hoodies-fleece';
  }
  if (text.includes('tee') || text.includes('t-shirt') || text.includes('top') || text.includes('shirt')) {
    return 'graphic-tees';
  }
  if (text.includes('jacket') || text.includes('coat') || text.includes('outerwear') || text.includes('bomber') || text.includes('windbreaker')) {
    return 'outerwear';
  }
  if (text.includes('hat') || text.includes('cap') || text.includes('beanie') || text.includes('snapback') || text.includes('headwear')) {
    return 'headwear';
  }
  if (text.includes('pant') || text.includes('short') || text.includes('sweatpant') || text.includes('bottom') || text.includes('trouser')) {
    return 'bottoms';
  }
  if (text.includes('bag') || text.includes('tote') || text.includes('accessory') || text.includes('sock') || text.includes('belt')) {
    return 'accessories';
  }
  return 'all';
}

// Clearly defined mapping of fashion & merch colours to accurate hex values
const COLOR_HEX_MAP: Record<string, string> = {
  // Pastel, fashion & seasonal shades
  peppermint: '#a7f3d0',
  'vanilla milkshake': '#fef3c7',
  vanilla: '#fef3c7',
  milkshake: '#fef3c7',
  cream: '#fef08a',
  butter: '#fef08a',
  bone: '#e7e5e4',
  ivory: '#fffff0',
  natural: '#f5f5f4',
  sand: '#d6d3d1',
  'desert sand': '#e7d8c9',
  beige: '#e7e5e4',
  khaki: '#d6d3d1',
  tan: '#d2b48c',
  camel: '#c19a6b',

  // Monochromes & neutrals
  black: '#18181b',
  'jet black': '#09090b',
  white: '#ffffff',
  'arctic white': '#ffffff',
  'pure white': '#ffffff',
  'off white': '#fafaf9',
  'off-white': '#fafaf9',
  grey: '#71717a',
  gray: '#71717a',
  'heather grey': '#94a3b8',
  'heather gray': '#94a3b8',
  'light grey': '#e2e8f0',
  'light gray': '#e2e8f0',
  'dark grey': '#3f3f46',
  'dark gray': '#3f3f46',
  charcoal: '#334155',
  anthracite: '#334155',

  // Reds, pinks & purples
  red: '#dc2626',
  crimson: '#be123c',
  ruby: '#be123c',
  cherry: '#991b1b',
  cardinal: '#991b1b',
  scarlet: '#dc2626',
  maroon: '#881337',
  burgundy: '#831843',
  wine: '#701a75',
  pink: '#ec4899',
  'light pink': '#fbcfe8',
  'baby pink': '#fce7f3',
  'dusty rose': '#fda4af',
  rose: '#f43f5e',
  magenta: '#d946ef',
  fuchsia: '#c026d3',
  purple: '#9333ea',
  violet: '#7c3aed',
  lavender: '#c084fc',
  lilac: '#d8b4fe',
  plum: '#581c87',

  // Blues & cyans
  blue: '#2563eb',
  'royal blue': '#1d4ed8',
  navy: '#1e3a8a',
  'navy blue': '#1e3a8a',
  'midnight blue': '#0f172a',
  'sky blue': '#38bdf8',
  'light blue': '#7dd3fc',
  'baby blue': '#bae6fd',
  'powder blue': '#bae6fd',
  'ice blue': '#e0f2fe',
  cyan: '#06b6d4',
  teal: '#0d9488',
  turquoise: '#14b8a6',
  aqua: '#22d3ee',

  // Greens
  green: '#16a34a',
  'forest green': '#14532d',
  'dark green': '#14532d',
  emerald: '#059669',
  mint: '#6ee7b7',
  sage: '#84a98c',
  'sage green': '#84a98c',
  olive: '#4d7c0f',
  'olive green': '#4d7c0f',
  'army green': '#3f4f2c',
  'khaki green': '#575f4a',
  'moss green': '#4a5d43',
  lime: '#84cc16',

  // Yellows, oranges & browns
  yellow: '#eab308',
  'sun yellow': '#facc15',
  mustard: '#ca8a04',
  gold: '#eab308',
  orange: '#ea580c',
  'burnt orange': '#c2410c',
  peach: '#fed7aa',
  coral: '#fb7185',
  salmon: '#fda4af',
  amber: '#d97706',
  rust: '#b45309',
  copper: '#b45309',
  brown: '#78350f',
  chocolate: '#451a03',
  mocha: '#5c3d2e',
  coffee: '#4a3728',
  caramel: '#b45309',
  bronze: '#78350f',
};

const SORTED_COLOR_KEYS = Object.keys(COLOR_HEX_MAP).sort((a, b) => b.length - a.length);

/**
 * Resolves color name to a clearly defined hex code.
 * Returns null for unknown colors rather than an inaccurate fallback hex.
 */
export function resolveColorSwatchHex(colorName: string): string | null {
  if (!colorName || typeof colorName !== 'string') return null;
  const lower = colorName.trim().toLowerCase();
  if (!lower) return null;

  // 1. Exact match
  if (COLOR_HEX_MAP[lower]) {
    return COLOR_HEX_MAP[lower];
  }

  // 2. Keyword/substring match (e.g. "Heather Mint" -> "mint", "Dark Navy" -> "navy")
  for (const key of SORTED_COLOR_KEYS) {
    const regex = new RegExp(`\\b${key}\\b`, 'i');
    if (regex.test(lower)) {
      return COLOR_HEX_MAP[key];
    }
  }

  // Unknown colour: return null so UI can render readable text rather than inaccurate black
  return null;
}

// Map Shopify GraphQL node to clean Product
export function transformShopifyProduct(node: any): Product {
  const variantsTruncated = Boolean(node.variants?.pageInfo?.hasNextPage);
  const variants: ShopifyVariant[] = (node.variants?.edges || []).map((e: any) => ({
    id: e.node.id,
    title: e.node.title,
    availableForSale: Boolean(e.node.availableForSale),
    sku: e.node.sku || '',
    price: e.node.price,
    compareAtPrice: e.node.compareAtPrice,
    selectedOptions: e.node.selectedOptions || [],
    image: e.node.image,
  }));

  const images: string[] = (node.images?.edges || []).map((e: any) => e.node.url);
  if (images.length === 0) {
    images.push('https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=800&q=80');
  }

  const options = (node.options || []).map((opt: any) => ({
    id: opt.id,
    name: opt.name,
    values: opt.values || [],
    optionValues: opt.optionValues || [],
  }));

  // Extract Sizes and Colors from options
  const sizeOption = options.find((o: any) =>
    ['size', 'sizes', 'size (mens)', 'size (womens)'].includes(o.name.toLowerCase())
  );
  const colorOption = options.find((o: any) =>
    ['color', 'colour', 'colorway'].includes(o.name.toLowerCase())
  );

  const sizes = sizeOption ? sizeOption.values : variants.map((v) => v.title).slice(0, 7);
  const colors: ProductColor[] = colorOption
    ? colorOption.values.map((val: string) => {
        const optionVal = (colorOption as any).optionValues?.find(
          (ov: any) => ov.name?.toLowerCase() === val.toLowerCase()
        );
        const shopifySwatchColor = optionVal?.swatch?.color || null;
        const shopifySwatchImg = optionVal?.swatch?.image?.previewImage?.url || null;
        const resolvedHex = shopifySwatchColor || resolveColorSwatchHex(val);

        return {
          name: val,
          hex: resolvedHex,
          hasSwatch: Boolean(resolvedHex || shopifySwatchImg),
          swatchImage: shopifySwatchImg,
          inStock: variants.some((v) =>
            v.selectedOptions.some(
              (so: any) =>
                so.name.toLowerCase() === colorOption.name.toLowerCase() &&
                so.value.toLowerCase() === val.toLowerCase() &&
                v.availableForSale
            )
          ),
        };
      })
    : [];

  const minPrice = parseFloat(node.priceRange?.minVariantPrice?.amount || '0');
  const currencyCode = node.priceRange?.minVariantPrice?.currencyCode || DEFAULT_CURRENCY;
  const comparePrice = node.compareAtPriceRange?.minVariantPrice?.amount
    ? parseFloat(node.compareAtPriceRange.minVariantPrice.amount)
    : undefined;

  const discountPercent =
    comparePrice && comparePrice > minPrice
      ? Math.round(((comparePrice - minPrice) / comparePrice) * 100)
      : 0;

  const tags: string[] = node.tags || [];
  const collections: string[] = (node.collections?.edges || []).map((e: any) => e.node.title);

  // Derive badge ONLY from real tags/data
  let badge: Product['badge'] = undefined;
  if (tags.some((t: string) => t.toLowerCase() === 'limited drop' || t.toLowerCase() === 'limited-drop')) {
    badge = 'LIMITED DROP';
  } else if (tags.some((t: string) => t.toLowerCase() === 'bestseller')) {
    badge = 'BESTSELLER';
  } else if (tags.some((t: string) => t.toLowerCase() === 'pre-order' || t.toLowerCase() === 'preorder')) {
    badge = 'PRE-ORDER';
  }

  // Derive features ONLY from real specifications
  const features: string[] = [];
  if (tags.some((t: string) => t.toLowerCase().includes('heavyweight'))) {
    features.push('Heavyweight premium construction');
  }
  if (tags.some((t: string) => t.toLowerCase().includes('oversized'))) {
    features.push('Oversized streetwear drape');
  }

  return {
    id: node.id,
    shopifyId: node.id,
    handle: node.handle || '',
    title: node.title || '',
    tagline: tags.find((t: string) => t.startsWith('tagline:'))?.replace('tagline:', '') || 'Official Sanelow Merch',
    category: mapCategory(node.productType || '', tags, node.title || ''),
    dropCollection: collections[0] || "Summer '26 Drop",
    sku: variants[0]?.sku || '',
    priceAmount: minPrice,
    compareAtPriceAmount: comparePrice,
    currencyCode,
    priceUSD: minPrice,
    compareAtPriceUSD: comparePrice || minPrice,
    discountPercent,
    availableForSale: Boolean(node.availableForSale),
    totalVariantsCount: variants.length,
    variantsTruncated,
    badge,
    isPreOrder: badge === 'PRE-ORDER',
    description: node.description || 'Authentic Sanelow merchandise piece.',
    descriptionHtml: node.descriptionHtml,
    features,
    fabricSpecs: [],
    sizingDetails: [],
    sizes: sizes.length > 0 ? sizes : ['One Size'],
    colors: colors.length > 0 ? colors : [{ name: 'Original', hex: '#18181b', hasSwatch: true, inStock: true }],
    images,
    variants,
    options,
    tags,
    reviews: [],
  };
}

// Fetch live catalogue using server-owned GetProducts operation with cursor pagination
export async function fetchLiveCatalogue(onBatch?: (products: Product[]) => void): Promise<{
  products: Product[];
  configured: boolean;
  errorMessage?: string;
  isTruncated?: boolean;
  totalFetched?: number;
}> {
  const allProducts: Product[] = [];
  let cursor: string | null = null;
  let hasNextPage = true;
  let pageCount = 0;
  const MAX_PAGES = 10; // Safety guard for up to 1,000 products

  while (hasNextPage && pageCount < MAX_PAGES) {
    pageCount++;
    const variables: Record<string, unknown> = { first: 100 };
    if (cursor) {
      variables.after = cursor;
    }

    const result = await shopifyFetch<{
      products: {
        pageInfo?: { hasNextPage: boolean; endCursor: string | null };
        edges: any[];
      };
    }>({
      operation: 'GetProducts',
      variables,
    });

    if (!result.configured) {
      return {
        products: [],
        configured: false,
        errorMessage: result.message,
        isTruncated: false,
        totalFetched: 0,
      };
    }

    if (result.errors && result.errors.length > 0) {
      return {
        products: allProducts.length > 0 ? allProducts : [],
        configured: true,
        errorMessage: result.errors[0]?.message || 'GraphQL error fetching products',
        isTruncated: false,
        totalFetched: allProducts.length,
      };
    }

    const edges = result.data?.products?.edges || [];
    for (const e of edges) {
      if (e?.node) {
        allProducts.push(transformShopifyProduct(e.node));
      }
    }

    // Immediately deliver available products so user can interact without blocking on subsequent pages
    if (onBatch && allProducts.length > 0) {
      onBatch([...allProducts]);
    }

    const pageInfo = result.data?.products?.pageInfo;
    hasNextPage = Boolean(pageInfo?.hasNextPage);
    cursor = pageInfo?.endCursor || null;

    if (!pageInfo || !cursor) {
      break;
    }
  }

  const isTruncated = Boolean(hasNextPage && pageCount >= MAX_PAGES);

  return {
    products: allProducts,
    configured: true,
    isTruncated,
    totalFetched: allProducts.length,
  };
}

// Fetch single product by handle
export async function fetchProductByHandle(handle: string): Promise<{
  product: Product | null;
  configured: boolean;
  errorMessage?: string;
  variantsIncomplete?: boolean;
  incompleteReason?: string;
}> {
  const result = await shopifyFetch<{ product: any }>({
    operation: 'GetProductByHandle',
    variables: { handle },
  });

  if (!result.configured) {
    return {
      product: null,
      configured: false,
      errorMessage: result.message,
    };
  }

  if (result.errors && result.errors.length > 0) {
    return {
      product: null,
      configured: true,
      errorMessage: result.errors[0]?.message || 'Error fetching product',
    };
  }

  const raw = result.data?.product;
  if (!raw) {
    return {
      product: null,
      configured: true,
    };
  }

  // Paginate variants so every purchasable option can be selected in the storefront
  let hasMoreVariants = Boolean(raw.variants?.pageInfo?.hasNextPage);
  let variantsCursor = raw.variants?.pageInfo?.endCursor;
  let variantPageCount = 0;
  const MAX_VARIANT_PAGES = 10; // Supports up to 2,500 variants per product
  const seenCursors = new Set<string>();
  let variantsIncomplete = false;
  let incompleteReason: string | undefined = undefined;
  let paginationErrorMessage: string | undefined = undefined;

  while (hasMoreVariants) {
    // 1. Detect missing or empty cursor while hasNextPage is true
    if (!variantsCursor || typeof variantsCursor !== 'string' || !variantsCursor.trim()) {
      variantsIncomplete = true;
      incompleteReason = 'Shopify indicated hasNextPage: true but provided a missing or empty endCursor.';
      break;
    }

    // 2. Detect repeated cursor while hasNextPage is true
    if (seenCursors.has(variantsCursor)) {
      variantsIncomplete = true;
      incompleteReason = `Repeated pagination cursor detected (${variantsCursor}) while hasNextPage is true.`;
      break;
    }
    seenCursors.add(variantsCursor);

    // 3. Safety limit check
    if (variantPageCount >= MAX_VARIANT_PAGES) {
      variantsIncomplete = true;
      incompleteReason = `Safety limit reached (${MAX_VARIANT_PAGES * 250} variants) while more variants exist.`;
      break;
    }

    variantPageCount++;
    const nextPage = await shopifyFetch<{ product: any }>({
      operation: 'GetProductByHandle',
      variables: { handle, variantsCursor },
    });

    // Check configured on every pagination request
    if (!nextPage.configured) {
      variantsIncomplete = true;
      incompleteReason = nextPage.message || 'Storefront unconfigured during variant pagination';
      paginationErrorMessage = incompleteReason;
      break;
    }

    // Check GraphQL errors on every pagination request
    if (nextPage.errors && nextPage.errors.length > 0) {
      variantsIncomplete = true;
      incompleteReason = nextPage.errors[0]?.message || 'GraphQL error during variant pagination';
      paginationErrorMessage = incompleteReason;
      break;
    }

    // Check missing product or variants data on every pagination request
    const nextRaw = nextPage.data?.product;
    if (!nextRaw || !nextRaw.variants) {
      variantsIncomplete = true;
      incompleteReason = 'Missing product or variants data on subsequent pagination page';
      paginationErrorMessage = incompleteReason;
      break;
    }

    const nextEdges = nextRaw.variants.edges;
    if (Array.isArray(nextEdges) && nextEdges.length > 0) {
      if (!Array.isArray(raw.variants.edges)) {
        raw.variants.edges = [];
      }
      raw.variants.edges.push(...nextEdges);
    }

    hasMoreVariants = Boolean(nextRaw.variants.pageInfo?.hasNextPage);
    variantsCursor = nextRaw.variants.pageInfo?.endCursor;
  }

  if (raw.variants?.pageInfo) {
    raw.variants.pageInfo.hasNextPage = hasMoreVariants;
  }

  const transformed = transformShopifyProduct(raw);
  if (variantsIncomplete) {
    transformed.variantsIncomplete = true;
    transformed.variantsTruncated = true;
    transformed.incompleteVariantsReason = incompleteReason;
  }

  return {
    product: transformed,
    configured: true,
    errorMessage: paginationErrorMessage,
    variantsIncomplete,
    incompleteReason,
  };
}

// Fetch genuine collections
export async function fetchCollections(): Promise<{
  collections: ShopifyCollection[];
  configured: boolean;
  errorMessage?: string;
}> {
  const result = await shopifyFetch<{ collections: { edges: any[] } }>({
    operation: 'GetCollections',
    variables: { first: 50 },
  });

  if (!result.configured) {
    return {
      collections: [],
      configured: false,
      errorMessage: result.message,
    };
  }

  if (result.errors && result.errors.length > 0) {
    return {
      collections: [],
      configured: true,
      errorMessage: result.errors[0]?.message || 'Error fetching collections',
    };
  }

  const collections: ShopifyCollection[] = (result.data?.collections?.edges || []).map((e: any) => ({
    id: e.node.id,
    title: e.node.title,
    handle: e.node.handle,
    description: e.node.description || '',
    image: e.node.image,
    products: (e.node.products?.edges || []).map((pe: any) => transformShopifyProduct(pe.node)),
  }));

  return {
    collections,
    configured: true,
  };
}

// Fetch collection by handle
export async function fetchCollectionByHandle(handle: string): Promise<{
  collection: ShopifyCollection | null;
  configured: boolean;
  errorMessage?: string;
}> {
  const result = await shopifyFetch<{ collection: any }>({
    operation: 'GetCollectionByHandle',
    variables: { handle },
  });

  if (!result.configured) {
    return {
      collection: null,
      configured: false,
      errorMessage: result.message,
    };
  }

  if (result.errors && result.errors.length > 0) {
    return {
      collection: null,
      configured: true,
      errorMessage: result.errors[0]?.message || 'Error fetching collection',
    };
  }

  const raw = result.data?.collection;
  if (!raw) {
    return {
      collection: null,
      configured: true,
    };
  }

  const collection: ShopifyCollection = {
    id: raw.id,
    title: raw.title,
    handle: raw.handle,
    description: raw.description || '',
    image: raw.image,
    products: (raw.products?.edges || []).map((pe: any) => transformShopifyProduct(pe.node)),
  };

  return {
    collection,
    configured: true,
  };
}

// Transform raw Shopify Cart response to clean ShopifyCart
function transformCart(rawCart: any): ShopifyCart {
  const lines: ShopifyCartLine[] = (rawCart.lines?.edges || []).map((e: any) => e.node);
  return {
    id: rawCart.id,
    checkoutUrl: rawCart.checkoutUrl,
    totalQuantity: rawCart.totalQuantity || 0,
    cost: rawCart.cost,
    discountCodes: rawCart.discountCodes || [],
    lines,
  };
}

/**
 * Detects whether the application is running inside an embedded preview (e.g. iframe).
 * In an embedded preview, direct navigation inside the iframe leads to "[store].myshopify.com refused to connect"
 * because Shopify checkout frames are blocked with X-Frame-Options: DENY.
 */
export function isEmbeddedPreview(): boolean {
  if (typeof window === 'undefined') return false;

  // Test-runner override hook
  if ((window as any).__MOCK_EMBEDDED_PREVIEW__ !== undefined) {
    return Boolean((window as any).__MOCK_EMBEDDED_PREVIEW__);
  }

  // URL query parameter check (?embedded=true / ?embedded=false)
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('embedded') === 'true') return true;
    if (params.get('embedded') === 'false') return false;
  } catch {
    // Ignore URL parsing errors
  }

  try {
    if (window.self !== window.top) {
      return true;
    }
  } catch {
    // Cross-origin iframe throws error accessing window.top, which indicates embedding
    return true;
  }

  return false;
}

/**
 * Fetches the current state of an existing Shopify cart by ID to revalidate
 * lines, availability, totals, and checkoutUrl directly from Shopify.
 */
export async function getShopifyCart(cartId: string): Promise<ShopifyCart | null> {
  const res = await shopifyFetch<{ cart: any }>({
    operation: 'GetCart',
    variables: { cartId },
  });

  if (res.data?.cart) {
    return transformCart(res.data.cart);
  }
  return null;
}

function isPlainObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasTopLevelCartErrors(res: { errors?: unknown }): boolean {
  return res.errors !== undefined;
}

function isUsableRawCartLine(node: unknown): node is Record<string, unknown> {
  if (!isPlainObjectRecord(node)) {
    return false;
  }
  if (typeof node.id !== 'string' || node.id.trim().length === 0) {
    return false;
  }
  if (
    typeof node.quantity !== 'number' ||
    !Number.isFinite(node.quantity) ||
    node.quantity < 0
  ) {
    return false;
  }
  if (!isPlainObjectRecord(node.merchandise)) {
    return false;
  }
  if (typeof node.merchandise.id !== 'string' || node.merchandise.id.trim().length === 0) {
    return false;
  }
  if (!isPlainObjectRecord(node.merchandise.product)) {
    return false;
  }
  if (
    node.merchandise.selectedOptions !== undefined &&
    !Array.isArray(node.merchandise.selectedOptions)
  ) {
    return false;
  }
  return true;
}

function isUsableRawCart(rawCart: unknown): rawCart is Record<string, unknown> {
  if (!isPlainObjectRecord(rawCart)) {
    return false;
  }
  if (typeof rawCart.id !== 'string' || rawCart.id.trim().length === 0) {
    return false;
  }
  if (!isPlainObjectRecord(rawCart.lines) || !Array.isArray(rawCart.lines.edges)) {
    return false;
  }
  for (const edge of rawCart.lines.edges) {
    if (!isPlainObjectRecord(edge) || !isUsableRawCartLine(edge.node)) {
      return false;
    }
  }
  return true;
}

function readSavedCartIdFromStorage():
  | { ok: true; cartId: string | null }
  | { ok: false } {
  try {
    if (
      typeof localStorage === 'undefined' ||
      localStorage === null ||
      typeof localStorage.getItem !== 'function'
    ) {
      return { ok: false };
    }
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (raw === null || raw === undefined) {
      return { ok: true, cartId: null };
    }
    if (typeof raw !== 'string') {
      return { ok: false };
    }
    const trimmed = raw.trim();
    return { ok: true, cartId: trimmed.length > 0 ? trimmed : null };
  } catch {
    return { ok: false };
  }
}

function removeSavedCartIdFromStorage(): boolean {
  try {
    if (
      typeof localStorage === 'undefined' ||
      localStorage === null ||
      typeof localStorage.removeItem !== 'function'
    ) {
      return false;
    }
    localStorage.removeItem(CART_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}

function writeSavedCartIdToStorage(cartId: string): boolean {
  try {
    if (
      typeof localStorage === 'undefined' ||
      localStorage === null ||
      typeof localStorage.setItem !== 'function'
    ) {
      return false;
    }
    localStorage.setItem(CART_STORAGE_KEY, cartId);
    return true;
  } catch {
    return false;
  }
}

// Get or Create Cart with local storage persistence and confirmed-expiry-only recovery
export async function getOrCreateShopifyCart(): Promise<ShopifyCart | null> {
  const saved = readSavedCartIdFromStorage();
  if (!saved.ok) {
    return null;
  }

  const existingCartId = saved.cartId;

  if (existingCartId) {
    let res: { data?: any; errors?: any[]; configured: boolean; message?: string };
    try {
      res = await shopifyFetch<{ cart: any }>({
        operation: 'GetCart',
        variables: { cartId: existingCartId },
      });
    } catch {
      return null;
    }

    if (
      !res ||
      res.configured !== true ||
      hasTopLevelCartErrors(res) ||
      !isPlainObjectRecord(res.data) ||
      !Object.prototype.hasOwnProperty.call(res.data, 'cart')
    ) {
      // Transient, configuration, GraphQL, or malformed response: keep saved cart ID and do not create a replacement
      return null;
    }

    if (res.data.cart !== null) {
      if (!isUsableRawCart(res.data.cart)) {
        return null;
      }
      return transformCart(res.data.cart);
    }

    // Confirmed expiry on Shopify side: successful, error-free GetCart with explicit data.cart: null
    if (!removeSavedCartIdFromStorage()) {
      return null;
    }
  }

  // Create new cart using server-owned CartCreate operation
  let createRes: { data?: any; errors?: any[]; configured: boolean; message?: string };
  try {
    createRes = await shopifyFetch<{ cartCreate: { cart: any; userErrors: any[] } }>({
      operation: 'CartCreate',
      variables: {
        input: {
          buyerIdentity: { countryCode: 'ZA' },
        },
      },
    });
  } catch {
    return null;
  }

  if (
    !createRes ||
    createRes.configured !== true ||
    hasTopLevelCartErrors(createRes) ||
    !isPlainObjectRecord(createRes.data) ||
    !isPlainObjectRecord(createRes.data.cartCreate)
  ) {
    return null;
  }

  const cartCreate = createRes.data.cartCreate;
  if (
    cartCreate.userErrors !== undefined &&
    (!Array.isArray(cartCreate.userErrors) || cartCreate.userErrors.length > 0)
  ) {
    return null;
  }

  if (!isUsableRawCart(cartCreate.cart)) {
    return null;
  }

  const newCart = transformCart(cartCreate.cart);
  if (!writeSavedCartIdToStorage(newCart.id)) {
    return null;
  }
  return newCart;
}

// Add lines to Shopify cart
export async function addLinesToCart(
  cartId: string,
  lines: Array<{ merchandiseId: string; quantity: number }>
): Promise<{ cart: ShopifyCart | null; userErrors: any[] }> {
  const res = await shopifyFetch<{ cartLinesAdd: { cart: any; userErrors: any[] } }>({
    operation: 'CartLinesAdd',
    variables: { cartId, lines },
  });

  const cart = res.data?.cartLinesAdd?.cart ? transformCart(res.data.cartLinesAdd.cart) : null;
  const userErrors = res.data?.cartLinesAdd?.userErrors || [];
  return { cart, userErrors };
}

// Update line quantity in Shopify cart
export async function updateLineInCart(
  cartId: string,
  lineId: string,
  quantity: number
): Promise<{ cart: ShopifyCart | null; userErrors: any[] }> {
  const res = await shopifyFetch<{ cartLinesUpdate: { cart: any; userErrors: any[] } }>({
    operation: 'CartLinesUpdate',
    variables: {
      cartId,
      lines: [{ id: lineId, quantity }],
    },
  });

  const cart = res.data?.cartLinesUpdate?.cart ? transformCart(res.data.cartLinesUpdate.cart) : null;
  const userErrors = res.data?.cartLinesUpdate?.userErrors || [];
  return { cart, userErrors };
}

// Remove line from Shopify cart
export async function removeLineFromCart(
  cartId: string,
  lineId: string
): Promise<{ cart: ShopifyCart | null; userErrors: any[] }> {
  const res = await shopifyFetch<{ cartLinesRemove: { cart: any; userErrors: any[] } }>({
    operation: 'CartLinesRemove',
    variables: {
      cartId,
      lineIds: [lineId],
    },
  });

  const cart = res.data?.cartLinesRemove?.cart ? transformCart(res.data.cartLinesRemove.cart) : null;
  const userErrors = res.data?.cartLinesRemove?.userErrors || [];
  return { cart, userErrors };
}

// Apply coupon code via Shopify Storefront Cart
export async function applyDiscountToCart(
  cartId: string,
  codes: string[]
): Promise<{ cart: ShopifyCart | null; userErrors: any[] }> {
  const res = await shopifyFetch<{ cartDiscountCodesUpdate: { cart: any; userErrors: any[] } }>({
    operation: 'CartDiscountCodesUpdate',
    variables: {
      cartId,
      discountCodes: codes,
    },
  });

  const cart = res.data?.cartDiscountCodesUpdate?.cart
    ? transformCart(res.data.cartDiscountCodesUpdate.cart)
    : null;
  const userErrors = res.data?.cartDiscountCodesUpdate?.userErrors || [];
  return { cart, userErrors };
}

// ============================================================================
// Shopify Customer Account API Client Methods
// ============================================================================

export interface OrderMoneyValue {
  amount?: string | number | null;
  currencyCode?: string | null;
}

export interface ParsedOrderMoney {
  amount: string;
  currencyCode: string;
  numericAmount: number;
  formatted: string;
}

const ORDER_SUPPORTED_CURRENCIES: Set<string> | null =
  typeof (Intl as { supportedValuesOf?: (key: string) => string[] }).supportedValuesOf === 'function'
    ? new Set(
        (Intl as { supportedValuesOf: (key: string) => string[] })
          .supportedValuesOf('currency')
          .map((code) => code.toUpperCase())
      )
    : null;

/**
 * Validates an order-specific MoneyV2 value without falling back to DEFAULT_CURRENCY or 0.00.
 * Preserves legitimate zero amounts alongside their explicit ISO currency code.
 */
export function parseOrderMoney(money: OrderMoneyValue | null | undefined): ParsedOrderMoney | null {
  if (!money || typeof money !== 'object' || Array.isArray(money)) return null;

  const rawCurrency =
    typeof money.currencyCode === 'string' ? money.currencyCode.trim().toUpperCase() : '';
  if (!/^[A-Z]{3}$/.test(rawCurrency)) {
    return null;
  }
  if (ORDER_SUPPORTED_CURRENCIES && !ORDER_SUPPORTED_CURRENCIES.has(rawCurrency)) {
    return null;
  }

  let amountStr = '';
  let numericAmount = NaN;

  if (typeof money.amount === 'number') {
    if (!Number.isFinite(money.amount) || money.amount < 0 || Object.is(money.amount, -0)) {
      return null;
    }
    numericAmount = money.amount;
    amountStr = money.amount.toString();
  } else if (typeof money.amount === 'string') {
    const trimmed = money.amount.trim();
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(trimmed)) {
      return null;
    }
    numericAmount = Number(trimmed);
    if (!Number.isFinite(numericAmount) || numericAmount < 0) {
      return null;
    }
    amountStr = trimmed;
  } else {
    return null;
  }

  return {
    amount: amountStr,
    currencyCode: rawCurrency,
    numericAmount,
    formatted: formatPrice(numericAmount, rawCurrency),
  };
}

function normalizeOrderMoney(money: unknown): OrderMoney | null {
  const parsed = parseOrderMoney(money as OrderMoneyValue | null | undefined);
  return parsed ? { amount: parsed.amount, currencyCode: parsed.currencyCode } : null;
}

const ISO_ORDER_DATE_ONLY_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_ORDER_TIMESTAMP_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})[Tt](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(?:([Zz])|([+-])(\d{2}):(\d{2}))$/;

function isValidGregorianCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1) {
    return false;
  }
  const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInMonth = [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  return day <= daysInMonth[month - 1];
}

/**
 * Parses an order date string strictly. Accepts only ISO 8601 date-only (`YYYY-MM-DD`)
 * and ISO 8601 timestamps with `Z` or explicit `±HH:MM` offset.
 * Rejects slash dates, free-form text, impossible calendar dates, and invalid time/offset components before parsing.
 */
export function parseOrderDate(isoDate: unknown): Date | null {
  if (typeof isoDate !== 'string') return null;
  const trimmed = isoDate.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = trimmed.match(ISO_ORDER_DATE_ONLY_REGEX);
  if (dateOnlyMatch) {
    const [, yearStr, monthStr, dayStr] = dateOnlyMatch;
    const year = Number(yearStr);
    const month = Number(monthStr);
    const day = Number(dayStr);
    if (!isValidGregorianCalendarDate(year, month, day)) {
      return null;
    }
    const parsed = new Date(`${yearStr}-${monthStr}-${dayStr}T00:00:00.000Z`);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const timestampMatch = trimmed.match(ISO_ORDER_TIMESTAMP_REGEX);
  if (!timestampMatch) {
    return null;
  }

  const [
    ,
    yearStr,
    monthStr,
    dayStr,
    hourStr,
    minuteStr,
    secondStr,
    fractionStr,
    zuluMarker,
    offsetSign,
    offsetHourStr,
    offsetMinuteStr,
  ] = timestampMatch;

  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!isValidGregorianCalendarDate(year, month, day)) {
    return null;
  }

  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = secondStr !== undefined ? Number(secondStr) : 0;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59) {
    return null;
  }

  let offsetSuffix = 'Z';
  if (!zuluMarker) {
    const offsetHour = Number(offsetHourStr);
    const offsetMinute = Number(offsetMinuteStr);
    if (offsetHour < 0 || offsetHour > 23 || offsetMinute < 0 || offsetMinute > 59) {
      return null;
    }
    offsetSuffix = `${offsetSign}${offsetHourStr}:${offsetMinuteStr}`;
  }

  const normalizedSeconds = secondStr ?? '00';
  const normalizedFraction = fractionStr ? `.${fractionStr.slice(0, 3).padEnd(3, '0')}` : '';
  const canonicalIso = `${yearStr}-${monthStr}-${dayStr}T${hourStr}:${minuteStr}:${normalizedSeconds}${normalizedFraction}${offsetSuffix}`;
  const parsed = new Date(canonicalIso);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function normalizeOrderDateString(value: unknown): string | null {
  const parsed = parseOrderDate(value);
  return parsed ? (value as string).trim() : null;
}

/**
 * Validate external courier tracking URLs using strict allowlist rules:
 * - Reject non-strings and ASCII control characters before trimming or parsing.
 * - Accept only explicit absolute http:// or https:// URLs with a valid hostname.
 * - Reject relative URLs, protocol-relative URLs, embedded credentials, and unsafe schemes.
 * Note: Syntactic validation does not verify carrier identity, destination safety, or live tracking availability.
 */
export function validateSafeTrackingUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  if (/[\u0000-\u001F\u007F]/.test(rawUrl)) return null;

  const trimmed = rawUrl.trim();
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

  const host = parsed.hostname;
  if (!host) return null;

  const isIpv6 = host.startsWith('[') && host.endsWith(']');
  const isIpv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host);
  const isLocalhost = host.toLowerCase() === 'localhost';

  if (!isIpv6 && !isIpv4 && !isLocalhost) {
    if (host.length > 253) return null;
    const labels = host.split('.');
    if (labels.length < 2) return null;
    const validDnsHost = labels.every((label) =>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)
    );
    if (!validDnsHost) return null;
  }

  return parsed.href;
}

function normalizeOrderStatus(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().toUpperCase();
  return trimmed || null;
}

function normalizeOrderQuantity(value: unknown): number | null {
  if (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    Number.isInteger(value) &&
    value >= 0 &&
    !Object.is(value, -0)
  ) {
    return value;
  }
  return null;
}

function resolveNestedConnectionCompleteness(
  connection: any,
  skippedEdgeCount: number,
  fallbackHasMore?: unknown
): ConnectionCompleteness {
  if (
    !connection ||
    typeof connection !== 'object' ||
    Array.isArray(connection) ||
    !Array.isArray(connection.edges)
  ) {
    return 'unavailable';
  }
  if (skippedEdgeCount > 0) {
    return 'partial';
  }
  const rawPageInfo = connection.pageInfo;
  if (rawPageInfo !== undefined) {
    if (
      rawPageInfo &&
      typeof rawPageInfo === 'object' &&
      !Array.isArray(rawPageInfo) &&
      typeof rawPageInfo.hasNextPage === 'boolean'
    ) {
      return rawPageInfo.hasNextPage ? 'has_more' : 'complete';
    }
    return 'unknown';
  }
  if (typeof fallbackHasMore === 'boolean') {
    return fallbackHasMore ? 'has_more' : 'complete';
  }
  return 'unknown';
}

function isValidNestedEdge(edge: any): boolean {
  return Boolean(
    edge &&
      typeof edge === 'object' &&
      !Array.isArray(edge) &&
      edge.node &&
      typeof edge.node === 'object' &&
      !Array.isArray(edge.node)
  );
}

function isValidTopLevelOrderEdge(edge: any): boolean {
  return Boolean(
    edge &&
      typeof edge === 'object' &&
      !Array.isArray(edge) &&
      edge.node &&
      typeof edge.node === 'object' &&
      !Array.isArray(edge.node) &&
      typeof edge.node.id === 'string' &&
      edge.node.id.trim().length > 0
  );
}

export function transformCustomerOrder(node: any): CustomerAccountOrder {
  if (!node || typeof node !== 'object' || Array.isArray(node)) {
    return {
      id: '',
      name: null,
      number: undefined,
      processedAt: null,
      financialStatus: null,
      fulfillmentStatus: null,
      totalPrice: null,
      subtotal: null,
      totalTax: null,
      totalShipping: null,
      lineItems: [],
      lineItemsCompleteness: 'unavailable',
      fulfillments: [],
      fulfillmentsCompleteness: 'unavailable',
    };
  }

  const rawLineEdges = Array.isArray(node.lineItems?.edges) ? node.lineItems.edges : null;
  let skippedLineEdges = 0;
  const lineItems = (rawLineEdges || [])
    .filter((e: any) => {
      const valid = isValidNestedEdge(e);
      if (!valid) skippedLineEdges++;
      return valid;
    })
    .map((e: any) => {
      const lineNode = e.node;
      const rawTitle = typeof lineNode.title === 'string' ? lineNode.title.trim() : '';
      const rawVariantTitle =
        typeof lineNode.variantTitle === 'string' ? lineNode.variantTitle.trim() : '';
      const rawImgUrl = typeof lineNode.image?.url === 'string' ? lineNode.image.url.trim() : '';
      const rawAltText =
        typeof lineNode.image?.altText === 'string' ? lineNode.image.altText.trim() : '';

      return {
        id: typeof lineNode.id === 'string' ? lineNode.id.trim() : '',
        title: rawTitle || null,
        quantity: normalizeOrderQuantity(lineNode.quantity),
        variantTitle: rawVariantTitle || null,
        price: normalizeOrderMoney(lineNode.price),
        totalDiscount:
          lineNode.totalDiscount === undefined ? undefined : normalizeOrderMoney(lineNode.totalDiscount),
        image: rawImgUrl ? { url: rawImgUrl, altText: rawAltText || null } : null,
      };
    });

  const lineItemsCompleteness = resolveNestedConnectionCompleteness(
    node.lineItems,
    skippedLineEdges,
    node.hasMoreLineItems
  );

  const rawFulfillmentEdges = Array.isArray(node.fulfillments?.edges)
    ? node.fulfillments.edges
    : null;
  let skippedFulfillmentEdges = 0;
  const fulfillments = (rawFulfillmentEdges || [])
    .filter((e: any) => {
      const valid = isValidNestedEdge(e);
      if (!valid) skippedFulfillmentEdges++;
      return valid;
    })
    .map((e: any) => {
      const fulNode = e.node;
      const rawTracking = Array.isArray(fulNode.trackingInformation)
        ? fulNode.trackingInformation
        : [];
      return {
        id: typeof fulNode.id === 'string' ? fulNode.id.trim() : '',
        status: normalizeOrderStatus(fulNode.status),
        latestShipmentStatus: normalizeOrderStatus(fulNode.latestShipmentStatus),
        estimatedDeliveryAt: normalizeOrderDateString(fulNode.estimatedDeliveryAt),
        trackingInformation: rawTracking
          .filter((t: any) => Boolean(t && typeof t === 'object' && !Array.isArray(t)))
          .map((t: any) => ({
            company: typeof t.company === 'string' && t.company.trim() ? t.company.trim() : null,
            number: typeof t.number === 'string' && t.number.trim() ? t.number.trim() : null,
            url: validateSafeTrackingUrl(t.url),
          })),
      };
    });

  const fulfillmentsCompleteness = resolveNestedConnectionCompleteness(
    node.fulfillments,
    skippedFulfillmentEdges,
    node.hasMoreFulfillments
  );

  const validNumber =
    typeof node.number === 'number' &&
    Number.isFinite(node.number) &&
    Number.isSafeInteger(node.number) &&
    node.number >= 0 &&
    !Object.is(node.number, -0)
      ? node.number
      : undefined;

  const rawName = typeof node.name === 'string' ? node.name.trim() : '';
  const name = rawName || (validNumber !== undefined ? `#${validNumber}` : null);

  return {
    id: typeof node.id === 'string' ? node.id.trim() : '',
    name,
    number: validNumber,
    processedAt: normalizeOrderDateString(node.processedAt),
    financialStatus: normalizeOrderStatus(node.financialStatus),
    fulfillmentStatus: normalizeOrderStatus(node.fulfillmentStatus),
    totalPrice: normalizeOrderMoney(node.totalPrice),
    subtotal: node.subtotal === undefined ? undefined : normalizeOrderMoney(node.subtotal),
    totalTax: node.totalTax === undefined ? undefined : normalizeOrderMoney(node.totalTax),
    totalShipping:
      node.totalShipping === undefined ? undefined : normalizeOrderMoney(node.totalShipping),
    lineItems,
    lineItemsCompleteness,
    fulfillments,
    fulfillmentsCompleteness,
  };
}

export function transformCustomerProfile(raw: any): CustomerProfile {
  const rawAddressEdges = Array.isArray(raw?.addresses?.edges) ? raw.addresses.edges : [];
  return {
    id: typeof raw?.id === 'string' ? raw.id : '',
    firstName: raw?.firstName || null,
    lastName: raw?.lastName || null,
    displayName:
      raw?.displayName ||
      (raw?.firstName ? `${raw.firstName} ${raw.lastName || ''}`.trim() : 'Customer'),
    emailAddress: raw?.emailAddress || null,
    phoneNumber: raw?.phoneNumber || null,
    defaultAddress: raw?.defaultAddress || null,
    addresses: rawAddressEdges
      .filter((e: any) => isValidNestedEdge(e))
      .map((e: any) => e.node),
  };
}

// Fetch session and auth status from server
export async function fetchCustomerSession(): Promise<CustomerSession> {
  const res = await fetch('/api/auth?action=session', {
    method: 'GET',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Session request failed: HTTP ${res.status}`);
  }
  return await res.json();
}

export interface CustomerDashboardDataResult {
  profile: CustomerProfile | null;
  orders: CustomerAccountOrder[];
  hasMoreOrders?: boolean | null;
  ordersCompleteness?: ConnectionCompleteness;
  error?: string;
  sessionExpired?: boolean;
}

// Fetch dashboard customer data (profile + first 10 orders)
export async function fetchCustomerDashboardData(): Promise<CustomerDashboardDataResult> {
  try {
    const res = await fetch('/api/customer?action=dashboard', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        sessionExpired: true,
      };
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: err.message || 'Failed to load customer dashboard.',
      };
    }

    let json: any;
    try {
      json = await res.json();
    } catch {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: 'Invalid response received from customer dashboard service.',
      };
    }

    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: 'Malformed response received from customer dashboard service.',
      };
    }

    if (Array.isArray(json.errors) && json.errors.length > 0) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: json.errors[0]?.message || 'Customer dashboard query returned errors.',
      };
    }

    const rawCustomer = json.data?.customer;
    if (!rawCustomer || typeof rawCustomer !== 'object' || Array.isArray(rawCustomer)) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: 'No customer data returned.',
      };
    }

    const rawOrders = rawCustomer.orders;
    if (
      !rawOrders ||
      typeof rawOrders !== 'object' ||
      Array.isArray(rawOrders) ||
      !Array.isArray(rawOrders.edges)
    ) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: 'Customer orders data is missing or malformed.',
      };
    }

    let invalidOrderEdges = 0;
    const orders: CustomerAccountOrder[] = [];
    for (const edge of rawOrders.edges) {
      if (isValidTopLevelOrderEdge(edge)) {
        orders.push(transformCustomerOrder(edge.node));
      } else {
        invalidOrderEdges++;
      }
    }

    if (rawOrders.edges.length > 0 && orders.length === 0 && invalidOrderEdges > 0) {
      return {
        profile: null,
        orders: [],
        hasMoreOrders: null,
        ordersCompleteness: 'unavailable',
        error: 'Customer orders data contained invalid order records.',
      };
    }

    let hasMoreOrders: boolean | null = null;
    const rawPageInfo = rawOrders.pageInfo;
    if (rawPageInfo !== undefined) {
      if (
        rawPageInfo &&
        typeof rawPageInfo === 'object' &&
        !Array.isArray(rawPageInfo) &&
        typeof rawPageInfo.hasNextPage === 'boolean'
      ) {
        hasMoreOrders = rawPageInfo.hasNextPage;
      }
    } else if (typeof json.hasMoreOrders === 'boolean') {
      hasMoreOrders = json.hasMoreOrders;
    }

    const ordersCompleteness: ConnectionCompleteness =
      invalidOrderEdges > 0
        ? 'partial'
        : hasMoreOrders === true
        ? 'has_more'
        : hasMoreOrders === false
        ? 'complete'
        : 'unknown';

    const profile = transformCustomerProfile(rawCustomer);
    return { profile, orders, hasMoreOrders, ordersCompleteness };
  } catch (err: any) {
    return {
      profile: null,
      orders: [],
      hasMoreOrders: null,
      ordersCompleteness: 'unavailable',
      error: err?.message || 'Error communicating with server.',
    };
  }
}

// Fetch paginated customer orders
export async function fetchCustomerOrdersList(
  cursor?: string,
  direction?: 'next' | 'prev'
): Promise<CustomerOrdersPage & { error?: string; sessionExpired?: boolean }> {
  const unavailablePageInfo = {
    hasNextPage: false,
    hasPreviousPage: false,
    startCursor: null,
    endCursor: null,
  };

  try {
    const params = new URLSearchParams({ action: 'orders' });
    if (cursor) params.set('cursor', cursor);
    if (direction) params.set('direction', direction);

    const res = await fetch(`/api/customer?${params.toString()}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        sessionExpired: true,
      };
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: err.message || 'Failed to load orders.',
      };
    }

    let json: any;
    try {
      json = await res.json();
    } catch {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: 'Invalid response received from orders service.',
      };
    }

    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: 'Malformed response received from orders service.',
      };
    }

    if (Array.isArray(json.errors) && json.errors.length > 0) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: json.errors[0]?.message || 'Orders query returned errors.',
      };
    }

    const rawCustomer = json.data?.customer;
    if (!rawCustomer || typeof rawCustomer !== 'object' || Array.isArray(rawCustomer)) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: 'No customer data returned.',
      };
    }

    const rawOrders = rawCustomer.orders;
    if (
      !rawOrders ||
      typeof rawOrders !== 'object' ||
      Array.isArray(rawOrders) ||
      !Array.isArray(rawOrders.edges)
    ) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: 'Customer orders data is missing or malformed.',
      };
    }

    let invalidOrderEdges = 0;
    const orders: CustomerAccountOrder[] = [];
    for (const edge of rawOrders.edges) {
      if (isValidTopLevelOrderEdge(edge)) {
        orders.push(transformCustomerOrder(edge.node));
      } else {
        invalidOrderEdges++;
      }
    }

    if (rawOrders.edges.length > 0 && orders.length === 0 && invalidOrderEdges > 0) {
      return {
        orders: [],
        pageInfo: unavailablePageInfo,
        ordersCompleteness: 'unavailable',
        error: 'Customer orders data contained invalid order records.',
      };
    }

    const rawPageInfo = rawOrders.pageInfo;
    const isValidPageInfoObj = Boolean(
      rawPageInfo && typeof rawPageInfo === 'object' && !Array.isArray(rawPageInfo)
    );
    const hasNextBool = isValidPageInfoObj && typeof rawPageInfo.hasNextPage === 'boolean';
    const hasPrevBool = isValidPageInfoObj && typeof rawPageInfo.hasPreviousPage === 'boolean';

    const startCursor =
      isValidPageInfoObj && typeof rawPageInfo.startCursor === 'string' && rawPageInfo.startCursor.trim()
        ? rawPageInfo.startCursor.trim()
        : null;
    const endCursor =
      isValidPageInfoObj && typeof rawPageInfo.endCursor === 'string' && rawPageInfo.endCursor.trim()
        ? rawPageInfo.endCursor.trim()
        : null;

    const hasNextPage = hasNextBool ? Boolean(rawPageInfo.hasNextPage) : false;
    const hasPreviousPage = hasPrevBool ? Boolean(rawPageInfo.hasPreviousPage) : false;

    const ordersCompleteness: ConnectionCompleteness =
      invalidOrderEdges > 0
        ? 'partial'
        : !hasNextBool || !hasPrevBool
        ? 'unknown'
        : hasNextPage
        ? 'has_more'
        : 'complete';

    return {
      orders,
      pageInfo: {
        hasNextPage,
        hasPreviousPage,
        startCursor,
        endCursor,
      },
      ordersCompleteness,
    };
  } catch (err: any) {
    return {
      orders: [],
      pageInfo: unavailablePageInfo,
      ordersCompleteness: 'unavailable',
      error: err?.message || 'Error connecting to orders service.',
    };
  }
}

// Fetch customer profile & addresses
export async function fetchCustomerProfileData(): Promise<{
  profile: CustomerProfile | null;
  error?: string;
  sessionExpired?: boolean;
}> {
  try {
    const res = await fetch('/api/customer?action=profile', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });

    if (res.status === 401) {
      return { profile: null, sessionExpired: true };
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { profile: null, error: err.message || 'Failed to load profile.' };
    }

    const json = await res.json();
    const rawCustomer = json.data?.customer;
    if (!rawCustomer) {
      return { profile: null, error: 'Customer profile not found.' };
    }

    return { profile: transformCustomerProfile(rawCustomer) };
  } catch (err: any) {
    return { profile: null, error: err?.message || 'Error communicating with profile service.' };
  }
}

export type LocalDeletionStatus = 'confirmed_deleted' | 'failed' | 'no_target_supplied';
export type HostedLogoutStatus = 'redirect_prepared' | 'unavailable' | 'fallback_url' | 'not_attempted';

export interface LogoutCustomerResult {
  success: boolean;
  logoutUrl?: string;
  error?: string;
  errorCode?: string;
  localSessionInvalidated?: boolean;
  localDeletionStatus?: LocalDeletionStatus;
  hostedLogoutCompleted?: boolean;
  hostedLogoutStatus?: HostedLogoutStatus;
  hostedAccountUrl?: string;
}

const VALID_LOCAL_DELETION_STATUSES = new Set<LocalDeletionStatus>([
  'confirmed_deleted',
  'failed',
  'no_target_supplied',
]);

const VALID_HOSTED_LOGOUT_STATUSES = new Set<HostedLogoutStatus>([
  'redirect_prepared',
  'unavailable',
  'fallback_url',
  'not_attempted',
]);

function extractStructuredLogoutFields(
  payload: unknown
): Omit<LogoutCustomerResult, 'success' | 'logoutUrl' | 'error'> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return {};
  }
  const obj = payload as Record<string, unknown>;
  const fields: Omit<LogoutCustomerResult, 'success' | 'logoutUrl' | 'error'> = {};

  if (typeof obj.error === 'string' && obj.error.trim()) {
    fields.errorCode = obj.error.trim();
  }
  if (typeof obj.localSessionInvalidated === 'boolean') {
    fields.localSessionInvalidated = obj.localSessionInvalidated;
  }
  if (
    typeof obj.localDeletionStatus === 'string' &&
    VALID_LOCAL_DELETION_STATUSES.has(obj.localDeletionStatus as LocalDeletionStatus)
  ) {
    fields.localDeletionStatus = obj.localDeletionStatus as LocalDeletionStatus;
  }
  if (typeof obj.hostedLogoutCompleted === 'boolean') {
    fields.hostedLogoutCompleted = obj.hostedLogoutCompleted;
  }
  if (
    typeof obj.hostedLogoutStatus === 'string' &&
    VALID_HOSTED_LOGOUT_STATUSES.has(obj.hostedLogoutStatus as HostedLogoutStatus)
  ) {
    fields.hostedLogoutStatus = obj.hostedLogoutStatus as HostedLogoutStatus;
  }
  if (typeof obj.hostedAccountUrl === 'string' && obj.hostedAccountUrl.trim()) {
    const trimmedUrl = obj.hostedAccountUrl.trim();
    if (trimmedUrl.startsWith('https://')) {
      fields.hostedAccountUrl = trimmedUrl;
    }
  }

  return fields;
}

// Log customer out
export async function logoutCustomer(): Promise<LogoutCustomerResult> {
  try {
    const res = await fetch('/api/auth?action=logout', {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'x-requested-with': 'XMLHttpRequest',
      },
    });

    if (!res.ok) {
      let errMessage = `Logout failed: HTTP ${res.status}`;
      let structuredFields: Omit<LogoutCustomerResult, 'success' | 'logoutUrl' | 'error'> = {};
      try {
        const errData = await res.json();
        structuredFields = extractStructuredLogoutFields(errData);
        if (errData && typeof errData === 'object' && (errData.message || errData.error)) {
          errMessage = errData.message || errData.error;
        }
      } catch {
        // Response was not JSON
      }
      return {
        success: false,
        error: errMessage,
        ...structuredFields,
      };
    }

    let data: any;
    try {
      data = await res.json();
    } catch {
      return {
        success: false,
        error: 'Invalid response format received from logout service.',
      };
    }

    const structuredFields = extractStructuredLogoutFields(data);

    if (!data || typeof data !== 'object' || data.success !== true) {
      return {
        success: false,
        error:
          (data && typeof data === 'object' && (data.message || data.error)) ||
          'Logout service did not confirm session termination.',
        ...structuredFields,
      };
    }

    const logoutUrl = typeof data.logoutUrl === 'string' && data.logoutUrl.trim() ? data.logoutUrl.trim() : '/account';
    return {
      success: true,
      logoutUrl,
      ...structuredFields,
    };
  } catch (err: any) {
    return {
      success: false,
      error: err?.message || 'Network error during sign out.',
    };
  }
}

export {
  type WishlistScope,
  type WishlistState,
  type WishlistTransitionResult,
  type WishlistAction,
  type WishlistListener,
  type WishlistStorageAdapter,
  GUEST_WISHLIST_STORAGE_KEY,
  getWishlistStorageKey,
  loadWishlistForScope,
  saveWishlistForScope,
  getWishlistNotificationMessage,
  applyWishlistToggle,
  wishlistReducer,
  executeWishlistToggle,
  WishlistCoordinator,
  createWishlistCoordinator,
  defaultWishlistCoordinator,
} from './wishlist';

import { defaultWishlistCoordinator as _defaultWishlistCoordinator } from './wishlist';
import { createSessionVerificationCoordinator as _createSessionVerificationCoordinator } from './session';

export {
  type SessionVerificationStatus,
  type SessionVerificationTrigger,
  type SessionVerificationState,
  type SessionStateListener,
  type SessionVerificationDependencies,
  type TabReturnTrackerOptions,
  type CrossTabInvalidationReason,
  type CrossTabInvalidationMessage,
  type BrowserSessionSyncEnvironment,
  SESSION_INVALIDATION_CHANNEL_NAME,
  SESSION_INVALIDATION_STORAGE_KEY,
  DEFAULT_REMOTE_LOGOUT_GRACE_MS,
  createLogoutAttemptId,
  SessionVerificationCoordinator,
  createSessionVerificationCoordinator,
  TabReturnTracker,
  parseCrossTabInvalidationMessage,
  broadcastCrossTabSessionInvalidation,
  bindBrowserSessionSync,
} from './session';

export const defaultSessionCoordinator = _createSessionVerificationCoordinator({
  fetchSession: fetchCustomerSession,
  wishlistCoordinator: _defaultWishlistCoordinator,
});

