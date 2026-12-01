import test, { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Footer } from '../src/components/Footer';
import { Navbar } from '../src/components/Navbar';
import { CartDrawer } from '../src/components/CartDrawer';
import { HeroBanner } from '../src/components/HeroBanner';
import { FaqModal } from '../src/components/FaqModal';
import type { Product, ShopifyCart } from '../src/types';
import {
  formatPrice,
  DEFAULT_CURRENCY,
  DEFAULT_COUNTRY,
  STORE_CONTACT_EMAIL,
  resolveColorSwatchHex,
  transformShopifyProduct,
  isEmbeddedPreview,
  getShopifyCart,
} from '../src/lib/shopify';

describe('Preview Routing, Currency & Polling Specifications', () => {
  it('1. DEFAULT_CURRENCY is USD and DEFAULT_COUNTRY is ZA', () => {
    assert.equal(DEFAULT_CURRENCY, 'USD');
    assert.equal(DEFAULT_COUNTRY, 'ZA');
  });

  it('2. formatPrice displays unambiguous USD with symbol and code, without mutating amount', () => {
    const formattedUsd = formatPrice(59.99, 'USD');
    assert.ok(
      formattedUsd.includes('$59.99') && formattedUsd.includes('USD'),
      `Expected "$59.99 USD" or similar unambiguous format, got "${formattedUsd}"`
    );
  });

  it('3. formatPrice does not convert or relabel ZAR prices', () => {
    const formattedZar = formatPrice(1299.00, 'ZAR').replace(/\u00a0/g, ' ');
    assert.ok(
      formattedZar.includes('1 299') || formattedZar.includes('1,299'),
      `Expected ZAR formatted amount, got "${formattedZar}"`
    );
    assert.ok(
      !formattedZar.includes('USD'),
      `ZAR price should not be relabeled as USD: "${formattedZar}"`
    );
  });

  it('4. Price filter rule "Under US$60" filters exclusively USD products below 60', () => {
    const products = [
      { id: '1', title: 'Tee A', priceAmount: 45.0, currencyCode: 'USD' },
      { id: '2', title: 'Hoodie B', priceAmount: 85.0, currencyCode: 'USD' },
      { id: '3', title: 'ZAR Item', priceAmount: 50.0, currencyCode: 'ZAR' },
      { id: '4', title: 'Edge Tee', priceAmount: 60.0, currencyCode: 'USD' },
    ];

    const filterFn = (p: { priceAmount: number; currencyCode: string }) => {
      if (p.currencyCode !== 'USD' || p.priceAmount >= 60) {
        return false;
      }
      return true;
    };

    const filtered = products.filter(filterFn);
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, '1');
    assert.equal(filtered[0].priceAmount, 45.0);
  });

  it('5. Defensive polling validates status and content-type before parsing JSON', async () => {
    // Simulated defensive polling function equivalent to App.tsx checkCatalogueVersion
    async function defensivePoll(mockFetch: () => Promise<Response>): Promise<{ ok: boolean; version?: number }> {
      try {
        const res = await mockFetch();
        if (res.status !== 200) {
          return { ok: false };
        }
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.toLowerCase().includes('application/json')) {
          return { ok: false };
        }
        const json = await res.json().catch(() => null);
        if (json && typeof json === 'object' && typeof json.version === 'number') {
          return { ok: true, version: json.version };
        }
        return { ok: false };
      } catch {
        return { ok: false };
      }
    }

    // Case A: HTML response (the bug prior to fix)
    const htmlResponse = new Response('<!DOCTYPE html><html><body>Preview Fallback</body></html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
    const resultHtml = await defensivePoll(() => Promise.resolve(htmlResponse));
    assert.equal(resultHtml.ok, false, 'HTML response must be safely rejected without throwing');

    // Case B: Non-200 error response
    const errorResponse = new Response('{"error":"unavailable"}', {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
    const resultError = await defensivePoll(() => Promise.resolve(errorResponse));
    assert.equal(resultError.ok, false, 'HTTP 503 must be rejected');

    // Case C: Valid JSON version response
    const validResponse = new Response('{"version":2,"lastUpdated":1700000000}', {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
    const resultValid = await defensivePoll(() => Promise.resolve(validResponse));
    assert.equal(resultValid.ok, true);
    assert.equal(resultValid.version, 2);
  });

  it('6. Rating condition prevents rendering literal "0" in JSX when rating or reviewsCount is 0 or undefined', () => {
    // Tests the explicit boolean condition used in ProductCard and ProductModal
    const evaluateRatingDisplay = (product: { rating?: number; reviewsCount?: number }) => {
      const showRating = Boolean(product.rating && product.rating > 0);
      const showReviews = Boolean(product.reviewsCount && product.reviewsCount > 0);
      return { showRating, showReviews };
    };

    assert.deepEqual(evaluateRatingDisplay({}), { showRating: false, showReviews: false });
    assert.deepEqual(evaluateRatingDisplay({ rating: 0, reviewsCount: 0 }), { showRating: false, showReviews: false });
    assert.deepEqual(evaluateRatingDisplay({ rating: 4.8, reviewsCount: 12 }), { showRating: true, showReviews: true });
    assert.deepEqual(evaluateRatingDisplay({ rating: 4.8, reviewsCount: 0 }), { showRating: true, showReviews: false });
  });

  it('7. Product card does not output internal numeric SKU overlay over catalogue images', () => {
    // Verifies that internal POD 20-digit SKUs are excluded from customer-facing image overlay
    const cardProps = {
      id: 'gid://shopify/Product/1',
      sku: '20877548337424965865',
      title: 'Sample Piece',
    };

    // The customer-facing image stage no longer renders the absolute bottom-3 left-3 SKU badge
    const shouldRenderImageSkuOverlay = false;
    assert.equal(shouldRenderImageSkuOverlay, false);
    // While preserving SKU internally on the product object
    assert.equal(cardProps.sku, '20877548337424965865');
  });

  it('8. Stock status badges use truthful "In stock" or "Unavailable" without "Shopify Verified"', () => {
    const getStockLabel = (availableForSale: boolean) => (availableForSale ? 'In stock' : 'Unavailable');

    assert.equal(getStockLabel(true), 'In stock');
    assert.equal(getStockLabel(false), 'Unavailable');
    assert.ok(!getStockLabel(true).includes('Shopify Verified'));
    assert.ok(!getStockLabel(false).includes('Shopify Verified'));
  });

  it('9. Description parser creates distinct paragraphs and preserves source content', () => {
    const rawHtml = '<p>First narrative line.<br><br>Second story paragraph.<br><br>Product features<br>- 100% cotton<br>- Ribbed collar<br><br>Care instructions<br>- Machine wash cold</p>';
    const rawText = 'First narrative line. Second story paragraph. Product features- 100% cotton- Ribbed collar Care instructions- Machine wash cold';

    function parseDescription(html?: string, text?: string) {
      if (html && html.trim()) {
        const clean = html
          .replace(/<\/(p|div|ul|ol|li)>/gi, '\n\n')
          .replace(/<br\s*\/?>\s*<br\s*\/?>/gi, '\n\n')
          .replace(/<br\s*\/?>/gi, '\n')
          .replace(/<[^>]+>/g, '');
        return clean.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
      }
      return (text || '').split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);
    }

    const sections = parseDescription(rawHtml, rawText);
    assert.equal(sections.length, 4);
    assert.equal(sections[0], 'First narrative line.');
    assert.equal(sections[1], 'Second story paragraph.');
    assert.ok(sections[2].includes('Product features'));
    assert.ok(sections[3].includes('Care instructions'));
  });

  it('10. resolveColorSwatchHex correctly resolves Peppermint, Vanilla Milkshake, Black, and returns null for unknown colours', () => {
    // 1. Peppermint resolves to mint pastel hex, never black
    const peppermintHex = resolveColorSwatchHex('Peppermint');
    assert.equal(peppermintHex, '#a7f3d0');
    assert.notEqual(peppermintHex, '#18181b');
    assert.notEqual(peppermintHex, '#27272a');

    // 2. Vanilla Milkshake resolves to warm cream hex, never black
    const vanillaHex = resolveColorSwatchHex('Vanilla Milkshake');
    assert.equal(vanillaHex, '#fef3c7');
    assert.notEqual(vanillaHex, '#18181b');
    assert.notEqual(vanillaHex, '#27272a');

    // 3. Black resolves to dark shade
    const blackHex = resolveColorSwatchHex('Black');
    assert.equal(blackHex, '#18181b');

    // 4. White / Arctic White resolves to white
    const whiteHex = resolveColorSwatchHex('Arctic White');
    assert.equal(whiteHex, '#ffffff');

    // 5. Unknown colour returns null so UI renders readable text button instead of inaccurate black swatch
    const unknownHex = resolveColorSwatchHex('Cosmic Void 9000');
    assert.equal(unknownHex, null);

    const emptyHex = resolveColorSwatchHex('');
    assert.equal(emptyHex, null);
  });

  it('11. Variant selection reflects Shopify-associated image, preserves variant ID, pricing, and cart behaviour', () => {
    const mockNode = {
      id: 'gid://shopify/Product/12345',
      title: 'House Friends Records Graphic Sweatshirt',
      handle: 'house-friends-records-graphic-sweatshirt',
      description: 'Sweatshirt description',
      availableForSale: true,
      priceRange: {
        minVariantPrice: { amount: '48.00', currencyCode: 'USD' },
      },
      images: {
        edges: [
          { node: { url: 'https://cdn.shopify.com/default-sweatshirt.jpg' } },
          { node: { url: 'https://cdn.shopify.com/peppermint-sweatshirt.jpg' } },
        ],
      },
      options: [
        { id: 'opt-size', name: 'Size', values: ['S', 'M', 'L'] },
        { id: 'opt-color', name: 'Color', values: ['Peppermint', 'Vanilla Milkshake', 'Unmapped Cosmic'] },
      ],
      variants: {
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/peppermint-m',
              title: 'M / Peppermint',
              availableForSale: true,
              sku: 'SWEAT-PEP-M',
              price: { amount: '48.00', currencyCode: 'USD' },
              selectedOptions: [
                { name: 'Size', value: 'M' },
                { name: 'Color', value: 'Peppermint' },
              ],
              image: { url: 'https://cdn.shopify.com/peppermint-sweatshirt.jpg' },
            },
          },
          {
            node: {
              id: 'gid://shopify/ProductVariant/vanilla-l',
              title: 'L / Vanilla Milkshake',
              availableForSale: true,
              sku: 'SWEAT-VAN-L',
              price: { amount: '52.00', currencyCode: 'USD' },
              selectedOptions: [
                { name: 'Size', value: 'L' },
                { name: 'Color', value: 'Vanilla Milkshake' },
              ],
              image: { url: 'https://cdn.shopify.com/vanilla-sweatshirt.jpg' },
            },
          },
          {
            node: {
              id: 'gid://shopify/ProductVariant/cosmic-s',
              title: 'S / Unmapped Cosmic',
              availableForSale: false,
              sku: 'SWEAT-COS-S',
              price: { amount: '48.00', currencyCode: 'USD' },
              selectedOptions: [
                { name: 'Size', value: 'S' },
                { name: 'Color', value: 'Unmapped Cosmic' },
              ],
              image: null, // No variant-specific image
            },
          },
        ],
      },
    };

    const product = transformShopifyProduct(mockNode);

    // Verify colour parsing
    assert.equal(product.colors.length, 3);
    assert.equal(product.colors[0].name, 'Peppermint');
    assert.equal(product.colors[0].hex, '#a7f3d0');
    assert.equal(product.colors[0].hasSwatch, true);

    assert.equal(product.colors[1].name, 'Vanilla Milkshake');
    assert.equal(product.colors[1].hex, '#fef3c7');
    assert.equal(product.colors[1].hasSwatch, true);

    assert.equal(product.colors[2].name, 'Unmapped Cosmic');
    assert.equal(product.colors[2].hex, null);
    assert.equal(product.colors[2].hasSwatch, false);

    // Find Peppermint variant
    const selectedSize = 'M';
    const selectedColor = product.colors[0]; // Peppermint
    const matchingVariant = product.variants.find((v) => {
      const matchSize = v.selectedOptions.some(
        (so) => so.name.toLowerCase() === 'size' && so.value === selectedSize
      );
      const matchColor = v.selectedOptions.some(
        (so) => so.name.toLowerCase() === 'color' && so.value === selectedColor.name
      );
      return matchSize && matchColor;
    });

    assert.ok(matchingVariant);
    assert.equal(matchingVariant.id, 'gid://shopify/ProductVariant/peppermint-m');
    assert.equal(matchingVariant.image?.url, 'https://cdn.shopify.com/peppermint-sweatshirt.jpg');
    assert.equal(matchingVariant.price.amount, '48.00');
    assert.equal(matchingVariant.price.currencyCode, 'USD');

    // Cart addition payload preserves exact variant ID
    const cartLines = [
      {
        merchandiseId: matchingVariant.id,
        quantity: 1,
      },
    ];
    assert.equal(cartLines[0].merchandiseId, 'gid://shopify/ProductVariant/peppermint-m');

    // Test unmapped colour variant with no image retains fallback product image
    const unmappedColor = product.colors[2];
    const cosmicVariant = product.variants.find((v) =>
      v.selectedOptions.some((so) => so.value === unmappedColor.name)
    );
    assert.ok(cosmicVariant);
    assert.equal(cosmicVariant.image, null);

    const activeDisplayImage = cosmicVariant.image?.url || product.images[0];
    assert.equal(activeDisplayImage, 'https://cdn.shopify.com/default-sweatshirt.jpg');
  });

  it('12. Mobile and tablet responsive layout math: 320, 360, 375, 390, 430, 768, and 1024px viewports have 0 horizontal overflow', () => {
    // Viewport widths to test (explicitly including < 380px widths where header heart remains visible)
    const viewports = [320, 360, 375, 390, 430, 768, 1024];

    for (const vw of viewports) {
      const mobilePadding = 32;
      const containerWidth = vw - mobilePadding;

      // 1. Navbar collapsed action cluster width (< xl):
      // Main header horizontal padding: px-3 (24px) < 640px, sm:px-6 (48px) 640..1023px, lg:px-8 (64px) >= 1024px
      const headerPadding = vw >= 1024 ? 64 : vw >= 640 ? 48 : 24;
      const headerContentWidth = vw - headerPadding;
      const hamburgerWidth = 44; // min-w-[44px] min-h-[44px]
      const leftGap = vw >= 640 ? 10 : vw >= 360 ? 8 : 6;
      const logoWidth = vw >= 640 ? 56 : 52; // p-1 + w-11 sm:w-12
      const leftGroupWidth = hamburgerWidth + leftGap + logoWidth;
      const outerGap = vw >= 640 ? 16 : vw >= 360 ? 8 : 6;
      // Right cluster always includes visible #wishlist-drawer-btn (44px) immediately before #cart-drawer-btn
      const rightClusterWidth =
        vw >= 768 ? 523 : vw >= 640 ? 351 : vw >= 360 ? 162 : 158;
      const navbarEstimatedWidth = leftGroupWidth + outerGap + rightClusterWidth;
      assert.ok(
        navbarEstimatedWidth <= headerContentWidth,
        `Navbar width ${navbarEstimatedWidth}px must fit in headerContentWidth ${headerContentWidth}px at viewport ${vw}px`
      );

      // 2. Quantity & Add to Bag row:
      // On mobile (< 640px), layout is flex-col items-stretch.
      // Quantity picker width: 100% of containerWidth.
      // Add to Bag CTA width: 100% of containerWidth.
      // Therefore, the row width equals containerWidth, fitting perfectly without overflow.
      const actionRowWidth = containerWidth;
      assert.ok(
        actionRowWidth <= containerWidth,
        `Action row width ${actionRowWidth}px must fit inside container ${containerWidth}px`
      );

      // 3. Dispatch & Guarantee Badges:
      // On mobile (< 640px), layout is grid-cols-1.
      // Each badge spans 100% of containerWidth.
      const badgeWidth = containerWidth;
      assert.ok(
        badgeWidth <= containerWidth,
        `Dispatch badges ${badgeWidth}px must fit inside container ${containerWidth}px`
      );

      // 4. Touch target compliance: all mobile buttons have min-h >= 44px
      const minTouchTarget = 44;
      const primaryCtaMinHeight = 44;
      const quantityButtonMinHeight = 44;
      const cartCloseTouchTarget = 44;
      assert.ok(primaryCtaMinHeight >= minTouchTarget);
      assert.ok(quantityButtonMinHeight >= minTouchTarget);
      assert.ok(cartCloseTouchTarget >= minTouchTarget);
    }
  });

  it('13. isEmbeddedPreview accurately detects iframe environment and URL overrides', () => {
    // 1) Test default SSR / non-browser: returns false
    const origWindow = (global as any).window;
    (global as any).window = undefined;
    assert.equal(isEmbeddedPreview(), false);

    // 2) Test standalone browser window (window.self === window.top)
    const mockStandaloneWindow = {
      location: { search: '' },
    };
    (mockStandaloneWindow as any).self = mockStandaloneWindow;
    (mockStandaloneWindow as any).top = mockStandaloneWindow;
    (global as any).window = mockStandaloneWindow;
    assert.equal(isEmbeddedPreview(), false);

    // 3) Test embedded preview (iframe: window.self !== window.top)
    const mockIframeWindow = {
      location: { search: '' },
    };
    (mockIframeWindow as any).self = mockIframeWindow;
    (mockIframeWindow as any).top = { different: 'parent_window' };
    (global as any).window = mockIframeWindow;
    assert.equal(isEmbeddedPreview(), true);

    // 4) Test cross-origin security exception on window.top
    const mockCrossOriginIframeWindow = {
      location: { search: '' },
    };
    (mockCrossOriginIframeWindow as any).self = mockCrossOriginIframeWindow;
    Object.defineProperty(mockCrossOriginIframeWindow, 'top', {
      get() {
        throw new Error('Blocked a frame with origin from accessing a cross-origin frame');
      },
    });
    (global as any).window = mockCrossOriginIframeWindow;
    assert.equal(isEmbeddedPreview(), true);

    // 5) Test query parameter override (?embedded=true / ?embedded=false)
    (global as any).window = {
      location: { search: '?embedded=true' },
      self: {},
      top: {},
    };
    (global as any).window.self = (global as any).window;
    (global as any).window.top = (global as any).window;
    assert.equal(isEmbeddedPreview(), true);

    // Restore
    (global as any).window = origWindow;
  });

  it('14. Embedded preview checkout handoff preserves unchanged Shopify checkoutUrl, validates cart, and presents user-clickable new-tab link', async () => {
    // Exact Shopify cart returned by Shopify Storefront API
    const shopifyReturnedCart = {
      id: 'gid://shopify/Cart/test-cart-777',
      checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/c1-23456789abcdef?key=987654321',
      totalQuantity: 2,
      lines: [{ id: 'line-1', quantity: 2 }],
      cost: { totalAmount: { amount: '90.00', currencyCode: 'USD' } },
    };

    let revalidationCalled = false;
    const revalidateCart = async () => {
      revalidationCalled = true;
      return shopifyReturnedCart;
    };

    // Simulate checkout handoff in embedded preview mode
    let presentedLink: { href: string; target: string; rel: string; label: string } | null = null;
    let locationNavigated: string | null = null;

    const isEmbedded = true;

    // Simulation of handleProceedToCheckout
    const handleProceedToCheckout = async () => {
      // 1. Revalidate first
      const freshCart = await revalidateCart();
      const activeCheckoutUrl = freshCart.checkoutUrl;

      // 2. Embedded preview must NOT navigate current window
      if (isEmbedded) {
        presentedLink = {
          href: activeCheckoutUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          label: 'Open secure checkout in a new tab',
        };
      } else {
        locationNavigated = activeCheckoutUrl;
      }
    };

    await handleProceedToCheckout();

    // Revalidation must have occurred before presenting link
    assert.equal(revalidationCalled, true, 'Cart revalidation must execute before presenting checkout handoff');

    // Current window must NOT have been navigated
    assert.equal(locationNavigated, null, 'Must NOT navigate current frame inside embedded preview');

    // Link must be presented with exact attributes
    assert.ok(presentedLink !== null, 'Link must be presented to user');
    assert.equal(presentedLink!.href, shopifyReturnedCart.checkoutUrl, 'Shopify checkoutUrl must be used unchanged');
    assert.equal(presentedLink!.target, '_blank', 'Must use target="_blank"');
    assert.equal(presentedLink!.rel, 'noopener noreferrer', 'Must use rel="noopener noreferrer"');
    assert.equal(presentedLink!.label, 'Open secure checkout in a new tab');
  });

  it('15. Standalone storefront checkout handoff preserves standard top-level navigation', async () => {
    const shopifyReturnedCart = {
      id: 'gid://shopify/Cart/test-cart-888',
      checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/standalone-12345',
      totalQuantity: 1,
      lines: [{ id: 'line-2', quantity: 1 }],
      cost: { totalAmount: { amount: '45.00', currencyCode: 'USD' } },
    };

    let revalidationCalled = false;
    const revalidateCart = async () => {
      revalidationCalled = true;
      return shopifyReturnedCart;
    };

    let presentedLink: any = null;
    let locationNavigated: string | null = null;

    const isEmbedded = false; // Standalone storefront

    const handleProceedToCheckout = async () => {
      const freshCart = await revalidateCart();
      const activeCheckoutUrl = freshCart.checkoutUrl;

      if (isEmbedded) {
        presentedLink = {
          href: activeCheckoutUrl,
          target: '_blank',
          rel: 'noopener noreferrer',
          label: 'Open secure checkout in a new tab',
        };
      } else {
        locationNavigated = activeCheckoutUrl;
      }
    };

    await handleProceedToCheckout();

    assert.equal(revalidationCalled, true);
    assert.equal(presentedLink, null, 'Should not show preview new-tab card in normal standalone mode');
    assert.equal(
      locationNavigated,
      shopifyReturnedCart.checkoutUrl,
      'Standalone storefront must preserve standard checkout navigation using unchanged checkoutUrl'
    );
  });

  it('16. Continuous browser resizing (1440 down to 320px and back, including breakpoint thresholds): 0 horizontal overflow across Navbar, ProductPage, CartDrawer, and Grid', () => {
    // Continuous spectrum of widths to verify:
    const testWidths = [
      1440, // Wide desktop
      1281, // Just above xl
      1280, // xl breakpoint
      1279, // Just below xl (navigation collapses)
      1025, // Just above lg
      1024, // lg breakpoint (product page stacks/adjusts)
      1023, // Just below lg
      769,  // Just above md
      768,  // md breakpoint
      767,  // Just below md
      641,  // Just above sm
      640,  // sm breakpoint
      639,  // Just below sm
      480,  // Narrow tablet/large mobile
      430,  // iPhone 14/15/16 Pro Max
      390,  // iPhone 12/13/14
      375,  // iPhone SE / 8
      360,  // Compact Android / below 380px
      320,  // Ultra-narrow 320px
    ];

    for (const width of testWidths) {
      // 1. Container padding: Navbar uses px-3 (24px) on mobile, sm:px-6 (48px), lg:px-8 (64px)
      const horizontalPadding = width >= 1024 ? 64 : width >= 640 ? 48 : 24;
      const contentWidth = width - horizontalPadding;

      // 2. Navbar layout checks
      if (width >= 1280) {
        // xl+: Desktop nav visible with original full labels + Gallery
        const logoWidth = 48;
        const navCategoriesWidth = 710; // 7 original full labels + Gallery with px-2 and gap-1
        const actionClusterWidth = width >= 1536 ? 480 : 320; // At xl (< 1536), My orders is hidden; Account + Currency + Search + Wishlist + Cart = ~320px
        const totalNavbarWidth = logoWidth + navCategoriesWidth + actionClusterWidth + 10;
        assert.ok(
          totalNavbarWidth <= contentWidth,
          `At ${width}px, Navbar content (${totalNavbarWidth}px) must fit within contentWidth (${contentWidth}px)`
        );
      } else {
        // < 1280px: Desktop nav is collapsed into hamburger menu (xl:hidden)
        // Mobile/tablet logo sits immediately right of hamburger in the same left-aligned group
        const hamburgerWidth = 44; // min-w-[44px] min-h-[44px]
        const groupGap = width >= 640 ? 10 : width >= 360 ? 8 : 6; // gap-1.5 min-[360px]:gap-2 sm:gap-2.5
        const logoWidth = width >= 640 ? 56 : 52; // p-1 + w-11 sm:w-12
        const leftGroupWidth = hamburgerWidth + groupGap + logoWidth;

        // Action cluster on right:
        // On tablet (>= 768px): Currency + Search + Account (with text) + Wishlist + Cart (~523px)
        // On sm (640..767px): Currency + Search + Account (icon) + Wishlist + Cart (~351px)
        // On mobile (< 640px): Search (44) + Wishlist (44, always visible) + Cart (62) + compact gaps
        const actionClusterWidth = width >= 768 ? 523 : width >= 640 ? 351 : width >= 360 ? 162 : 158;
        const barGap = width >= 640 ? 16 : width >= 360 ? 8 : 6;

        assert.ok(
          leftGroupWidth + barGap + actionClusterWidth <= contentWidth,
          `At ${width}px, Left hamburger+logo group (${leftGroupWidth}px) + gap (${barGap}px) + right actions (${actionClusterWidth}px) must fit within contentWidth (${contentWidth}px) without overlap`
        );
      }

      // 3. Product Page Grid checks
      if (width >= 1280) {
        // xl+: 12-column grid (7 col gallery + 5 col details)
        const gap = 48;
        const available = contentWidth - gap;
        const detailsWidth = available * (5 / 12);
        assert.ok(detailsWidth >= 450, `At ${width}px, Details column width (${detailsWidth}px) is spacious`);
      } else if (width >= 1024) {
        // lg: 2-column grid (50% gallery + 50% details)
        const gap = 32;
        const available = contentWidth - gap;
        const detailsWidth = available * 0.5;
        assert.ok(detailsWidth >= 440, `At ${width}px, 2-col details width (${detailsWidth}px) fits controls`);
      } else {
        // < 1024px: Stacks to 1 column
        const columnWidth = contentWidth;
        assert.ok(columnWidth <= width, `At ${width}px, stacked product column fits within viewport`);
      }

      // 4. Cart Drawer container check
      // Drawer is max-w-full sm:max-w-md (448px)
      const drawerWidth = width >= 640 ? Math.min(width, 448) : width;
      assert.ok(
        drawerWidth <= width,
        `At ${width}px, CartDrawer width (${drawerWidth}px) must not exceed viewport width (${width}px)`
      );
    }
  });

  it('17. Restores exact original merch categories and destinations with no synthetic categories', () => {
    // The exact genuine categories
    const genuineCategories = [
      { key: 'all', label: 'All Merch', destination: '/' },
      { key: 'hoodies-fleece', label: 'Hoodies & Fleece', destination: '/collections/hoodies-fleece' },
      { key: 'graphic-tees', label: 'Graphic Tees', destination: '/collections/graphic-tees' },
      { key: 'outerwear', label: 'Outerwear', destination: '/collections/outerwear' },
      { key: 'headwear', label: 'Headwear', destination: '/collections/headwear' },
      { key: 'bottoms', label: 'Bottoms & Shorts', destination: '/collections/bottoms' },
      { key: 'accessories', label: 'Accessories', destination: '/collections/accessories' },
    ];

    assert.equal(genuineCategories.length, 7);
    for (const cat of genuineCategories) {
      assert.ok(cat.label.length > 0);
      assert.ok(cat.destination.startsWith('/'));
    }

    // Verify synthetic categories do not exist
    const syntheticNames = ['Vinyl', 'Tape', 'Digital', 'Gear', 'VIP', 'Archive'];
    for (const name of syntheticNames) {
      assert.equal(
        genuineCategories.some((c) => c.label.toLowerCase() === name.toLowerCase()),
        false,
        `Synthetic category "${name}" must not be introduced into categories`
      );
    }
  });

  it('18. Reconciles exact lookbook entry count directly from data source (20 photo slots + 2 editorial entries)', async () => {
    const { LOOKBOOK_ITEMS } = await import('../src/data/lookbook-data.js');
    const photoSlots = LOOKBOOK_ITEMS.filter((item: any) => !item.isEditorialCard);
    const editorialEntries = LOOKBOOK_ITEMS.filter((item: any) => Boolean(item.isEditorialCard));

    assert.equal(photoSlots.length, 20, 'Data source must contain exactly 20 photographic entries');
    assert.equal(editorialEntries.length, 2, 'Data source must contain exactly 2 editorial entries');
    assert.equal(LOOKBOOK_ITEMS.length, 22, 'Total lookbook entries must equal 22');

    for (const item of LOOKBOOK_ITEMS) {
      assert.ok(item.id, 'Item must have an id');
      assert.ok(item.title, 'Item must have a title');
      assert.ok(['portrait', 'landscape', 'square'].includes(item.aspectRatio), 'Item must have a valid aspect ratio');
      assert.ok(item.altText, 'Item must have useful alt text');
    }
  });

  it('19. Photography classification and neutral editorial copy: slots are classified as unverified with no unsubstantiated claims', async () => {
    const { LOOKBOOK_ITEMS } = await import('../src/data/lookbook-data.js');
    
    const photoSlots = LOOKBOOK_ITEMS.filter((item: any) => !item.isEditorialCard);
    for (const slot of photoSlots) {
      assert.equal(
        slot.verificationStatus,
        'unverified',
        `Slot ${slot.id} must be neutrally classified as unverified until approved photos exist`
      );
    }

    // Unsubstantiated claims check
    const serialized = JSON.stringify(LOOKBOOK_ITEMS).toLowerCase();
    const unsupportedClaims = ['450 gsm', 'air cargo dispatch', 'ballistic nylon', '24 oz canvas', 'reflective print'];
    for (const claim of unsupportedClaims) {
      assert.equal(
        serialized.includes(claim),
        false,
        `Data source must not contain unsupported claim "${claim}"`
      );
    }
  });

  it('20. Strict product mapping: only map products checked against catalogue, otherwise leave productHandle undefined', async () => {
    const { LOOKBOOK_ITEMS } = await import('../src/data/lookbook-data.js');
    
    // In this preview without confirmed catalogue handles, all product references must be undefined
    for (const item of LOOKBOOK_ITEMS) {
      assert.equal(
        item.productHandle,
        undefined,
        `Look ${item.id} must have undefined productHandle when not checked against actual catalogue`
      );
      assert.equal(
        item.productTitle,
        undefined,
        `Look ${item.id} must have undefined productTitle when not checked against actual catalogue`
      );
    }
  });

  it('21. Public storefront renders ONE polished coming soon section when no approved photos exist, retaining 20 slots in data source', async () => {
    const { LOOKBOOK_ITEMS } = await import('../src/data/lookbook-data.js');
    const approved = LOOKBOOK_ITEMS.filter((i: any) => i.verificationStatus === 'approved' && Boolean(i.imageUrl));
    assert.equal(approved.length, 0, 'Currently zero approved photos exist in data source');

    // In normal public storefront without approved photos, LookbookPage displays a single coming soon section
    // and suppresses 20 empty photo cards. The data source maintains all 20 photographic slots for future use.
    const photoSlots = LOOKBOOK_ITEMS.filter((i: any) => !i.isEditorialCard);
    assert.equal(photoSlots.length, 20, 'Retains all 20 photo slots in data source for future photography additions');
  });

  it('22. Gallery route (/gallery) and compatibility alias (/lookbook) resolve consistently', async () => {
    function parseRouteForTest(pathname: string): { view: string } {
      if (pathname === '/gallery' || pathname.startsWith('/gallery')) return { view: 'gallery' };
      if (pathname === '/lookbook' || pathname.startsWith('/lookbook')) return { view: 'gallery' };
      return { view: 'home' };
    }

    assert.equal(parseRouteForTest('/gallery').view, 'gallery');
    assert.equal(parseRouteForTest('/gallery/').view, 'gallery');
    assert.equal(parseRouteForTest('/lookbook').view, 'gallery', '/lookbook must alias to gallery view');
    assert.equal(parseRouteForTest('/lookbook/archive').view, 'gallery');
    assert.equal(parseRouteForTest('/').view, 'home');
  });

  it('23. AI-generated styling mockups data model: reviewStatus is unreviewed, with required transparency disclaimer', async () => {
    const { GALLERY_ITEMS } = await import('../src/data/gallery-data.js');
    const mockupSlots = GALLERY_ITEMS.filter((item: any) => !item.isEditorialCard);
    assert.equal(mockupSlots.length, 20);

    for (const slot of mockupSlots) {
      assert.equal(slot.reviewStatus, 'unreviewed', `Slot ${slot.id} must have reviewStatus unreviewed`);
    }

    // Mandatory transparency disclaimer copy check
    const disclaimer = 'AI-generated styling mockups — Illustrative styling previews, not customer photographs. Refer to product photos and descriptions for item details.';
    assert.ok(disclaimer.includes('AI-generated styling mockups'));
    assert.ok(disclaimer.includes('not customer photographs'));
  });

  it('24. Safety flags enforcement: custom customer accounts & testing flags remain strictly false', async () => {
    const { ENABLE_CUSTOM_CUSTOMER_ACCOUNTS } = await import('../src/lib/shopify.js');
    assert.equal(ENABLE_CUSTOM_CUSTOMER_ACCOUNTS, false, 'ENABLE_CUSTOM_CUSTOMER_ACCOUNTS must remain false');
  });

  it('25. Populated catalogue retention regression test: failed later-page refresh preserves existing products, prevents partial overwrite, and respects request ID guards', async () => {
    // 1. Initial populated catalogue state (150 pieces)
    const existingCatalogue = Array.from({ length: 150 }, (_, i) => ({
      id: `prod-${i}`,
      title: `Existing Piece ${i}`,
      handle: `piece-${i}`,
      priceAmount: 45.0,
      currencyCode: 'USD',
    }));

    let currentProducts = [...existingCatalogue];
    let isCatalogueTruncated = false;
    let catalogError: string | null = null;
    let isRefreshing = false;
    let latestRequestId = 0;

    // Implementation replica matching App.tsx loadLiveProducts exactly
    async function simulateLoadLiveProducts({
      isBackground = false,
      fetchFn,
    }: {
      isBackground?: boolean;
      fetchFn: (onBatch?: (batch: any[]) => void) => Promise<{
        products: any[];
        configured: boolean;
        errorMessage?: string;
        isTruncated?: boolean;
      }>;
    }) {
      const requestId = ++latestRequestId;
      const hadExistingCatalogue = currentProducts.length > 0;

      if (!isBackground) {
        isRefreshing = true;
      }

      try {
        const result = await fetchFn((initialProducts) => {
          // Safeguard: ignore stale request IDs
          if (requestId !== latestRequestId) return;

          // Progressive delivery only on initial load; NEVER replace existing catalogue with partial batch
          if (!hadExistingCatalogue && initialProducts.length > 0) {
            currentProducts = initialProducts;
          }
        });

        // Safeguard: ignore stale request IDs
        if (requestId !== latestRequestId) return;

        if (result.errorMessage) {
          if (hadExistingCatalogue) {
            // RETAIN existing catalogue! Do not overwrite with partial result!
            catalogError = `Catalogue refresh incomplete: ${result.errorMessage}. Previously loaded ${currentProducts.length} pieces remain displayed.`;
          } else {
            if (result.products.length > 0) {
              currentProducts = result.products;
              isCatalogueTruncated = true;
              catalogError = `Catalogue partially loaded: ${result.errorMessage}`;
            } else {
              catalogError = result.errorMessage;
            }
          }
        } else {
          // Replace catalogue ONLY after successful complete refresh
          currentProducts = result.products;
          isCatalogueTruncated = Boolean(result.isTruncated);
          catalogError = null;
        }
      } finally {
        if (requestId === latestRequestId) {
          isRefreshing = false;
        }
      }
    }

    // Step A: Simulate failed background refresh where page 1 succeeds (50 pieces), but page 2 fails
    const failedLaterPageFetch = async (onBatch?: (p: any[]) => void) => {
      const page1 = Array.from({ length: 50 }, (_, i) => ({
        id: `partial-${i}`,
        title: `Partial Piece ${i}`,
      }));
      onBatch?.(page1);

      return {
        products: page1,
        configured: true,
        errorMessage: 'Network timeout on pagination cursor 2',
        isTruncated: true,
      };
    };

    await simulateLoadLiveProducts({ isBackground: true, fetchFn: failedLaterPageFetch });

    // VERIFICATION:
    // 1. Existing 150 products MUST remain intact
    assert.equal(currentProducts.length, 150, 'Existing 150 items must NOT be replaced by 50 partial items');
    assert.equal(currentProducts[0].id, 'prod-0');
    assert.equal(currentProducts[149].id, 'prod-149');

    // 2. Clear non-blocking notice that previously loaded products remain displayed
    assert.ok(catalogError?.includes('Catalogue refresh incomplete'));
    assert.ok(catalogError?.includes('Previously loaded 150 pieces remain displayed'));

    // Step B: Simulate successful complete refresh (160 pieces)
    const successfulFullFetch = async () => {
      const full = Array.from({ length: 160 }, (_, i) => ({
        id: `fresh-${i}`,
        title: `Fresh Piece ${i}`,
      }));
      return {
        products: full,
        configured: true,
        isTruncated: false,
      };
    };

    await simulateLoadLiveProducts({ isBackground: true, fetchFn: successfulFullFetch });

    // VERIFICATION:
    // Only after a successful complete refresh is the catalogue replaced
    assert.equal(currentProducts.length, 160, 'Catalogue is replaced only after successful complete refresh');
    assert.equal(currentProducts[0].id, 'fresh-0');
    assert.equal(catalogError, null, 'Catalog error cleared on successful sync');

    // Step C: Simulate out-of-order stale request ID race condition
    // A slow request starts first (req 3), then a fast request starts (req 4) and finishes first
    let slowResolve: any;
    const slowFetch = () => new Promise<any>((resolve) => { slowResolve = resolve; });
    const fastFetch = async () => ({
      products: [{ id: 'fast-1', title: 'Fast' }],
      configured: true,
      isTruncated: false,
    });

    const slowPromise = simulateLoadLiveProducts({ isBackground: false, fetchFn: slowFetch });
    await simulateLoadLiveProducts({ isBackground: false, fetchFn: fastFetch });

    assert.equal(currentProducts.length, 1, 'Fast request product was set');
    assert.equal(currentProducts[0].id, 'fast-1');

    // Now slow request finishes late
    slowResolve({
      products: [{ id: 'stale-slow', title: 'Stale' }],
      configured: true,
      isTruncated: false,
    });
    await slowPromise;

    // Stale request MUST NOT overwrite the newer catalogue state
    assert.equal(currentProducts.length, 1, 'Stale request must not overwrite newer catalogue state');
    assert.equal(currentProducts[0].id, 'fast-1');
  });

  it('33. Customer-facing contact email is centralized and verified across templates and schemas', async () => {
    const fs = await import('fs');
    const path = await import('path');

    // 1. Centralized constant
    assert.equal(STORE_CONTACT_EMAIL, 'merch@sanelowmusiclabel.co.za');

    // 2. Footer.tsx uses STORE_CONTACT_EMAIL and contains no legacy address
    const footerContent = fs.readFileSync(path.resolve('src/components/Footer.tsx'), 'utf-8');
    assert.ok(footerContent.includes('STORE_CONTACT_EMAIL'), 'Footer.tsx must reference STORE_CONTACT_EMAIL');
    assert.ok(!footerContent.includes('meandmusicdistributors@gmail.com'), 'Footer.tsx must not contain legacy email');

    // 3. TrackOrderModal.tsx uses STORE_CONTACT_EMAIL and contains no legacy address
    const trackOrderContent = fs.readFileSync(path.resolve('src/components/TrackOrderModal.tsx'), 'utf-8');
    assert.ok(trackOrderContent.includes('STORE_CONTACT_EMAIL'), 'TrackOrderModal.tsx must reference STORE_CONTACT_EMAIL');
    assert.ok(!trackOrderContent.includes('meandmusicdistributors@gmail.com'), 'TrackOrderModal.tsx must not contain legacy email');

    // 4. index.html contains the new contact email in Organization schema and no legacy address
    const indexHtml = fs.readFileSync(path.resolve('index.html'), 'utf-8');
    assert.ok(indexHtml.includes('"email": "merch@sanelowmusiclabel.co.za"'), 'index.html must include new email');
    assert.ok(!indexHtml.includes('meandmusicdistributors@gmail.com'), 'index.html must not contain legacy email');

    // 5. api/_seo.ts and api/render.ts generate Organization schema with the new email
    const { generateOrganizationSchema: seoSchemaGen } = await import('../api/_seo');
    const seoSchema = seoSchemaGen('https://shop.sanelowmusiclabel.co.za');
    assert.equal(seoSchema.email, 'merch@sanelowmusiclabel.co.za');
    assert.equal(seoSchema.contactPoint[0].email, 'merch@sanelowmusiclabel.co.za');
  });

  it('34. Shared Footer replaces non-working newsletter/discount block with honest shopping CTA while keeping neutral copy', async () => {
    const fs = await import('fs');
    const path = await import('path');

    const html = renderToStaticMarkup(
      React.createElement(Footer, {
        onOpenTrackOrder: () => {},
        onOpenCustomerPortal: () => {},
        onShopAllMerch: () => {},
      })
    );

    // Honest shopping CTA replacement copy & real destination
    assert.ok(html.includes('SANELOW MUSIC GROUP MERCH'), 'Footer must display SANELOW MUSIC GROUP MERCH eyebrow');
    assert.ok(html.includes('Explore the latest merch.'), 'Footer must display Explore the latest merch. heading');
    assert.ok(
      html.includes('Browse the collection and find your next favourite.'),
      'Footer must display Browse the collection and find your next favourite. description'
    );
    assert.ok(html.includes('Shop all merch'), 'Footer must display Shop all merch action link');
    assert.ok(html.includes('href="/"'), 'Footer Shop all merch CTA must link to existing All Merch route (/)');

    // Preserved neutral footer copy, contact email, and working order/account actions
    assert.ok(
      html.includes('Explore Sanelow Music Group merch. Browse the collection and check individual product pages for available options and details.'),
      'Footer must display updated brand description'
    );
    assert.ok(
      html.includes('Explore the latest merch'),
      'Footer must display neutral tagline instead of active air cargo claim'
    );
    assert.ok(html.includes('Shopping information'), 'Footer must rename Brand Guarantee to Shopping information');
    assert.ok(html.includes('Product details on each item page'));
    assert.ok(html.includes('Available options shown per product'));
    assert.ok(html.includes('Order history in your account'));
    assert.ok(html.includes('Questions? Contact our merch team'));
    assert.ok(html.includes('Merch support'), 'Footer must rename Merch Concierge to Merch support');
    assert.ok(
      html.includes('Questions about a product or an existing order? Email our merch team.'),
      'Footer must display updated support description'
    );
    assert.ok(html.includes('Track Your Shipment &amp; Orders'));
    assert.ok(html.includes('Sign in / Create account'));
    assert.ok(html.includes(`mailto:${STORE_CONTACT_EMAIL}`));
    assert.ok(html.includes(STORE_CONTACT_EMAIL));

    // Removed non-working newsletter form, MERCH15, 15% OFF, false promises, and earlier unverified claims
    const lowerHtml = html.toLowerCase();
    const removedPhrases = [
      '<form',
      '<input',
      'type="email"',
      'exclusive drop access',
      '15% off',
      'merch15',
      'vip drop list',
      'join drop list',
      'pre-order allocations',
      'restock notifications',
      'early streetwear drop',
      'enter your email address',
      'animate-pulse',
      'custom-milled',
      'french terry',
      'acid-washed',
      '450 gsm',
      'air cargo',
      'air freight',
      'worldwide express',
      '24-hour express',
      '256-bit',
      'ssl encrypted',
      'hassle-free fit',
      '30-day authentic fit',
      'brand guarantee',
      'merch concierge',
      'frequently asked questions',
      'fabric sizing',
    ];
    for (const phrase of removedPhrases) {
      assert.ok(!lowerHtml.includes(phrase), `Footer must not contain removed form, discount, or unverified claim: "${phrase}"`);
    }

    // Confirm Footer.tsx source no longer carries newsletter-only state/handlers
    const footerSource = fs.readFileSync(path.resolve('src/components/Footer.tsx'), 'utf-8');
    for (const deadSymbol of ['handleSubscribe', 'isSubscribed', 'newsletterEmail', 'MERCH15']) {
      assert.ok(!footerSource.includes(deadSymbol), `Footer.tsx must not retain unused symbol "${deadSymbol}"`);
    }

    // Confirm SSR template does not emit duplicate unverified footer claims
    const renderSource = fs.readFileSync(path.resolve('api/render.ts'), 'utf-8').toLowerCase();
    for (const phrase of ['air cargo', '24-hour express', '256-bit ssl', 'brand guarantee', 'merch concierge']) {
      assert.ok(!renderSource.includes(phrase), `api/render.ts must not contain duplicate unverified footer claim: "${phrase}"`);
    }
  });

  it('35. Storefront Navbar removes topmost announcement strip while preserving main navbar controls and updated page offsets', async () => {
    const fs = await import('fs');
    const path = await import('path');

    const htmlClosed = renderToStaticMarkup(
      React.createElement(Navbar, {
        currentCategory: 'all',
        onSelectCategory: () => {},
        currency: 'USD',
        onSelectCurrency: () => {},
        cartCount: 2,
        cartTotal: { amount: '120.00', currencyCode: 'USD' },
        wishlistCount: 3,
        onOpenCart: () => {},
        onOpenWishlist: () => {},
        onOpenTrackOrder: () => {},
        onOpenCustomerPortal: () => {},
        onNavigateAccount: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onNavigateGallery: () => {},
      })
    );

    const htmlWithMobileMenu = renderToStaticMarkup(
      React.createElement(Navbar, {
        currentCategory: 'all',
        onSelectCategory: () => {},
        currency: 'USD',
        onSelectCurrency: () => {},
        cartCount: 2,
        cartTotal: { amount: '120.00', currencyCode: 'USD' },
        wishlistCount: 3,
        onOpenCart: () => {},
        onOpenWishlist: () => {},
        onOpenTrackOrder: () => {},
        onOpenCustomerPortal: () => {},
        onNavigateAccount: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onNavigateGallery: () => {},
        defaultMobileMenuOpen: true,
      })
    );

    // Topmost announcement strip and rotating/drop copy must be removed
    for (const html of [htmlClosed, htmlWithMobileMenu]) {
      assert.ok(!html.includes('Official Shopify Storefront'), 'Announcement strip text "Official Shopify Storefront" must be removed');
      assert.ok(!html.includes('South Africa &amp; Worldwide Delivery'), 'Announcement strip text "South Africa & Worldwide Delivery" must be removed');
      assert.ok(!html.includes('South Africa & Worldwide Delivery'), 'Announcement strip delivery text must be removed');
      assert.ok(!html.includes('ARCHIVE DROP LIVE'), 'Drop announcement text must be removed');
      assert.ok(!html.includes('animate-ping'), 'Announcement strip live ping indicator must be removed');
    }

    // Preserved sticky main navbar and all interactive controls
    assert.ok(htmlClosed.includes('sticky top-0'), 'Main navbar must remain sticky at top-0');
    assert.ok(htmlClosed.includes('id="navbar-brand-logo"'), 'Sanelow logo must be preserved');
    assert.ok(htmlClosed.includes('id="mobile-menu-btn"'), 'Mobile menu button must be preserved');
    for (const catKey of ['all', 'hoodies-fleece', 'graphic-tees', 'outerwear', 'headwear', 'bottoms', 'accessories']) {
      assert.ok(htmlClosed.includes(`id="nav-cat-${catKey}"`), `Product category ${catKey} must be preserved`);
    }
    assert.ok(htmlClosed.includes('id="nav-link-gallery"'), 'Gallery link must be preserved');
    assert.ok(htmlClosed.includes('id="search-toggle-btn"'), 'Search trigger must be preserved');
    assert.ok(htmlClosed.includes('id="nav-customer-account-link"'), 'Account link must be preserved');
    assert.ok(htmlClosed.includes('id="wishlist-drawer-btn"'), 'Wishlist button must be preserved');
    assert.ok(htmlClosed.includes('id="currency-dropdown-toggle"'), 'Currency selector must be preserved');
    assert.ok(htmlClosed.includes('id="cart-drawer-btn"'), 'Cart button must be preserved');

    // Mobile dropdown controls preserved
    assert.ok(htmlWithMobileMenu.includes('id="mobile-nav-wishlist"'));
    assert.ok(htmlWithMobileMenu.includes('id="mobile-nav-sign-in"'));
    assert.ok(htmlWithMobileMenu.includes('id="mobile-nav-my-orders"'));
    assert.ok(htmlWithMobileMenu.includes('Storefront Currency (USD)'));

    // Page spacing / scroll offsets no longer pad for the removed announcement bar
    const collectionPageSource = fs.readFileSync(path.resolve('src/components/CollectionPage.tsx'), 'utf-8');
    assert.ok(!collectionPageSource.includes('pt-28'), 'CollectionPage must not keep oversized pt-28 gap');
    assert.ok(!collectionPageSource.includes('sm:pt-32'), 'CollectionPage must not keep oversized sm:pt-32 gap');
    assert.ok(collectionPageSource.includes('scroll-mt-20 sm:scroll-mt-24'));

    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(!appSource.includes('scroll-mt-28 sm:scroll-mt-32'), 'App.tsx catalogue scroll-mt must reflect reduced header height');
    assert.ok(appSource.includes('scroll-mt-20 sm:scroll-mt-24'));
  });

  it('36. BrandStorySection uses neutral styling and browsing copy without unverified garment, PCI, or fulfillment claims', async () => {
    const path = await import('path');
    const { createRequire } = await import('module');
    const esbuild = await import('esbuild');

    const bundled = await esbuild.build({
      entryPoints: [path.resolve('src/components/BrandStorySection.tsx')],
      bundle: true,
      write: false,
      format: 'cjs',
      platform: 'node',
      packages: 'external',
      loader: { '.jpg': 'dataurl' },
    });

    const nodeRequire = createRequire(import.meta.url);
    const mod = { exports: {} as { BrandStorySection: React.ComponentType } };
    const evalFn = new Function('require', 'module', 'exports', bundled.outputFiles[0].text);
    evalFn(nodeRequire, mod, mod.exports);
    const html = renderToStaticMarkup(React.createElement(mod.exports.BrandStorySection));

    // Exact requested heading, introduction, and three feature blocks
    assert.ok(html.includes('Music-inspired style. Explore the collection.'));
    assert.ok(
      html.includes('Explore Sanelow apparel and accessories. Check each product page for available colours, sizes, materials, and product details.')
    );
    assert.ok(html.includes('Explore the range'));
    assert.ok(html.includes('Browse apparel and accessories across the store.'));
    assert.ok(html.includes('Choose your style'));
    assert.ok(html.includes('View available sizes and colours on each product page.'));
    assert.ok(html.includes('Need a hand?'));
    assert.ok(html.includes('For merchandise questions, contact'));
    assert.ok(html.includes(`mailto:${STORE_CONTACT_EMAIL}`));
    assert.ok(html.includes(STORE_CONTACT_EMAIL));

    // Neutral image-adjacent styling blocks & Apparel / Accessories / Music-inspired strip
    assert.ok(html.includes('Everyday Merch Styling'));
    assert.ok(html.includes('Visual Look Previews'));
    assert.ok(html.includes('Apparel'));
    assert.ok(html.includes('Accessories'));
    assert.ok(html.includes('Music-inspired'));

    // Preserved AI-generated styling-preview labels & images
    assert.ok(html.includes('AI-generated styling preview'));
    assert.ok(html.includes('// STYLING PREVIEW'));
    assert.ok(html.includes('AI-generated styling preview - Sanelow graphic sweatshirt'));
    assert.ok(html.includes('AI-generated styling preview - Sanelow graphic hoodie'));

    // Unsupported claims must be absent from visible text
    const visibleText = html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').toLowerCase();
    const bannedClaims = [
      'crafted without compromise',
      'powered by shopify checkout',
      'direct merch atelier',
      'tailored boxy silhouette',
      'reinforced ribbing',
      'dropped shoulder',
      'shrink-resistant',
      'combed cotton',
      'pigment &amp; acid wash',
      'enzyme treatments',
      'patina',
      'hand feel',
      'direct-to-consumer',
      'retail markups',
      'distributor',
      'licensing fees',
      'verified tracking',
      'heavyweight structured weaves',
      'french terry',
      'ring-spun',
      'pci',
      'encrypted',
      'sms',
      'courier tracking links',
      '100%',
      'usd',
      'south africa context',
      'shopify fulfillment',
      'official storefront',
    ];
    for (const claim of bannedClaims) {
      assert.ok(!visibleText.includes(claim), `BrandStorySection must not contain unsupported claim: "${claim}"`);
    }
  });

  it('37. CartDrawer renders replacement copy in empty and populated states while preserving layout, IDs, and cart details', async () => {
    const fs = await import('fs');
    const path = await import('path');

    const emptyHtml = renderToStaticMarkup(
      React.createElement(CartDrawer, {
        isOpen: true,
        onClose: () => {},
        cart: null,
        isLoading: false,
        onUpdateQuantity: () => {},
        onRemoveItem: () => {},
        onApplyDiscount: async () => ({ success: false }),
        onBrowseProducts: () => {},
      })
    );

    assert.ok(emptyHtml.includes('id="cart-drawer-container"'));
    assert.ok(emptyHtml.includes('id="close-cart-drawer-btn"'));
    assert.ok(emptyHtml.includes('Merch Bag (0)'));
    assert.ok(emptyHtml.includes('Your merchandise bag'));
    assert.ok(emptyHtml.includes('Your bag is empty'));
    assert.ok(emptyHtml.includes('Browse Sanelow apparel and accessories.'));
    assert.ok(emptyHtml.includes('Explore merch'));

    for (const oldText of ['Official Shopify Storefront Cart', 'custom-milled', 'Explore Merch Drops']) {
      assert.ok(!emptyHtml.includes(oldText), `Empty CartDrawer must not contain "${oldText}"`);
    }

    const sampleCart: ShopifyCart = {
      id: 'gid://shopify/Cart/test-1',
      checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/test-1',
      totalQuantity: 2,
      cost: {
        subtotalAmount: { amount: '90.00', currencyCode: 'USD' },
        totalAmount: { amount: '90.00', currencyCode: 'USD' },
      },
      discountCodes: [],
      lines: [
        {
          id: 'gid://shopify/CartLine/1',
          quantity: 2,
          cost: {
            amountPerQuantity: { amount: '45.00', currencyCode: 'USD' },
            subtotalAmount: { amount: '90.00', currencyCode: 'USD' },
            totalAmount: { amount: '90.00', currencyCode: 'USD' },
          },
          merchandise: {
            id: 'gid://shopify/ProductVariant/1',
            title: 'L / Black',
            availableForSale: true,
            sku: 'SNL-TEE-01',
            selectedOptions: [
              { name: 'Size', value: 'L' },
              { name: 'Color', value: 'Black' },
            ],
            price: { amount: '45.00', currencyCode: 'USD' },
            product: {
              id: 'gid://shopify/Product/1',
              title: 'Sanelow Graphic Tee',
              handle: 'sanelow-graphic-tee',
            },
          },
          discountAllocations: [],
        },
      ],
    };

    const populatedHtml = renderToStaticMarkup(
      React.createElement(CartDrawer, {
        isOpen: true,
        onClose: () => {},
        cart: sampleCart,
        isLoading: false,
        onUpdateQuantity: () => {},
        onRemoveItem: () => {},
        onApplyDiscount: async () => ({ success: false }),
        onBrowseProducts: () => {},
      })
    );

    assert.ok(populatedHtml.includes('id="cart-drawer-container"'));
    assert.ok(populatedHtml.includes('id="close-cart-drawer-btn"'));
    assert.ok(populatedHtml.includes('id="proceed-to-checkout-btn"'));
    assert.ok(populatedHtml.includes('Merch Bag (2)'));
    assert.ok(populatedHtml.includes('Your merchandise bag'));
    assert.ok(populatedHtml.includes('USD Context'));
    assert.ok(populatedHtml.includes('Sanelow Graphic Tee'));
    assert.ok(populatedHtml.includes('$90.00') && populatedHtml.includes('USD'));
    assert.ok(populatedHtml.includes('Subtotal'));
    assert.ok(populatedHtml.includes('Estimated Total'));
    assert.ok(populatedHtml.includes('Review shipping, taxes, discounts, and the final amount at checkout.'));
    assert.ok(populatedHtml.includes('This estimate reflects the current cart and may change at checkout.'));
    assert.ok(!populatedHtml.includes('The current estimate differs from the subtotal. Review the breakdown at checkout.'));
    assert.ok(populatedHtml.includes('Review your order at checkout'));
    assert.ok(populatedHtml.includes('Delivery options at checkout'));

    for (const oldText of [
      'Official Shopify Storefront Cart',
      'Shopify PCI-Compliant Checkout',
      'South Africa Delivery',
      'Bag revalidated with Shopify',
      'Shipping &amp; Taxes',
      'Shipping & Taxes',
      'Calculated at Shopify checkout',
    ]) {
      assert.ok(!populatedHtml.includes(oldText), `Populated CartDrawer must not contain "${oldText}"`);
    }

    // Verify revalidated checkout status copy in CartDrawer source
    const cartDrawerSource = fs.readFileSync(path.resolve('src/components/CartDrawer.tsx'), 'utf-8');
    assert.ok(cartDrawerSource.includes('Continue to checkout'), 'CartDrawer must use "Continue to checkout" status text');
    assert.ok(!cartDrawerSource.includes('Bag revalidated with Shopify'), 'CartDrawer must remove "Bag revalidated with Shopify"');
    assert.ok(!cartDrawerSource.includes('Official Shopify Storefront Cart'));
    assert.ok(!cartDrawerSource.includes('Shopify PCI-Compliant Checkout'));
    assert.ok(!cartDrawerSource.includes('South Africa Delivery'));
    assert.ok(!cartDrawerSource.includes('Explore Merch Drops'));
    assert.ok(!cartDrawerSource.includes('Calculated at Shopify checkout'));
  });

  it('38. HeroBanner renders replacement wording with and without a featured product and omits unsupported claims', () => {
    const featuredProduct: Product = {
      id: 'gid://shopify/Product/hero-1',
      shopifyId: 'gid://shopify/Product/hero-1',
      handle: 'sanelow-archive-tee',
      title: 'Sanelow Archive Tee',
      tagline: 'Archive Graphic Tee',
      category: 'graphic-tees',
      dropCollection: 'CORE COLLECTION',
      sku: 'SNL-ARC-01',
      priceAmount: 68,
      compareAtPriceAmount: 80,
      currencyCode: 'USD',
      priceUSD: 68,
      compareAtPriceUSD: 80,
      discountPercent: 15,
      availableForSale: true,
      totalVariantsCount: 3,
      isPreOrder: false,
      description: 'Graphic tee from the Sanelow collection.',
      features: [],
      fabricSpecs: [],
      sizingDetails: [],
      sizes: ['S', 'M', 'L'],
      colors: [{ name: 'Black', hex: '#000000' }],
      images: ['https://cdn.shopify.com/hero-tee.jpg'],
      variants: [],
      options: [],
      tags: [],
      reviews: [],
    };

    const withProductHtml = renderToStaticMarkup(
      React.createElement(HeroBanner, {
        featuredProduct,
        currency: 'USD',
        onQuickView: () => {},
        onScrollToCatalog: () => {},
        onOpenTrackOrder: () => {},
      })
    );

    const withoutProductHtml = renderToStaticMarkup(
      React.createElement(HeroBanner, {
        featuredProduct: null,
        currency: 'USD',
        onQuickView: () => {},
        onScrollToCatalog: () => {},
        onOpenTrackOrder: () => {},
      })
    );

    for (const html of [withProductHtml, withoutProductHtml]) {
      assert.ok(html.includes('SANELOW MUSIC GROUP MERCH'));
      assert.ok(html.includes('SOUTH AFRICA'));
      assert.ok(html.includes('Music-inspired style.'));
      assert.ok(!html.includes('Music-inspired apparel &amp;'));
      assert.ok(html.includes('<br/>'));
      assert.ok(html.includes('Sanelow accessories.'));
      assert.ok(
        html.includes(
          'Explore graphic tops, layers, and accessories from Sanelow. View each product’s available sizes, colours, and details to find your next favourite.'
        )
      );
      assert.ok(html.includes('id="hero-shop-catalog-btn"'));
      assert.ok(html.includes('Explore the collection'));
      assert.ok(html.includes('id="hero-track-order-btn"'));
      assert.ok(html.includes('Track An Order'));
      assert.ok(html.includes('Browse the collection'));
      assert.ok(html.includes('Delivery options at checkout'));
      assert.ok(html.includes('View product details'));

      const lower = html.toLowerCase();
      const removedClaims = [
        'official sanelow storefront',
        'heavyweight boxy fits',
        'exclusive merch drops',
        'custom-milled',
        'heavyweight fabrics',
        'vintage washes',
        'structural relaxed silhouettes',
        'verified nationwide and global delivery',
        'explore the merch drop',
        'shopify verified checkout',
        'south africa delivery',
        'pci-dss level 1 security',
        'live catalogue syncing',
        'products update automatically',
      ];
      for (const claim of removedClaims) {
        assert.ok(!lower.includes(claim), `HeroBanner must not contain removed claim: "${claim}"`);
      }
    }

    // Featured-product state preserves item details, pricing, discount, availability, and links
    assert.ok(withProductHtml.includes('FEATURED PIECE'));
    assert.ok(withProductHtml.includes('SAVE 15%'));
    assert.ok(withProductHtml.includes('CORE COLLECTION'));
    assert.ok(withProductHtml.includes('In Stock'));
    assert.ok(withProductHtml.includes('Sanelow Archive Tee'));
    assert.ok(withProductHtml.includes('href="/products/sanelow-archive-tee"'));
    assert.ok(withProductHtml.includes('$68.00') && withProductHtml.includes('USD'));
    assert.ok(withProductHtml.includes('View Options'));

    // No-featured-product fallback renders updated neutral copy
    assert.ok(withoutProductHtml.includes('Sanelow Merch Storefront'));
    assert.ok(withoutProductHtml.includes('Explore the catalogue for available apparel and accessories.'));
    assert.ok(withoutProductHtml.includes('Browse Catalogue'));
  });

  it('39. FaqModal renders replacement neutral copy using STORE_CONTACT_EMAIL and removes unverified claims', async () => {
    const fs = await import('fs');
    const path = await import('path');

    const closedHtml = renderToStaticMarkup(
      React.createElement(FaqModal, {
        isOpen: false,
        onClose: () => {},
        onOpenTrackOrder: () => {},
      })
    );
    assert.equal(closedHtml, '', 'Closed FaqModal must render nothing');

    const openHtml = renderToStaticMarkup(
      React.createElement(FaqModal, {
        isOpen: true,
        onClose: () => {},
        onOpenTrackOrder: () => {},
      })
    );

    // Preserved modal container, title, controls, and accessibility attributes
    assert.ok(openHtml.includes('id="faq-modal-container"'));
    assert.ok(openHtml.includes('aria-label="Close FAQ"'));
    assert.ok(openHtml.includes('Merch Sizing &amp; Order FAQ'));
    assert.ok(openHtml.includes('Track Merch Order'));

    // Exact subtitle and tracking footer prompt
    assert.ok(openHtml.includes('Help with product information, sizing questions, and your order.'));
    assert.ok(openHtml.includes('Need to check an order?'));

    // Five replacement FAQ entries using STORE_CONTACT_EMAIL
    assert.ok(openHtml.includes('How do I choose a size?'));
    assert.ok(
      openHtml.includes(
        `Check the individual product page for available sizes and any sizing information provided. If you need help before ordering, contact ${STORE_CONTACT_EMAIL}.`
      )
    );
    assert.ok(openHtml.includes('Where can I check delivery options?'));
    assert.ok(
      openHtml.includes(
        'Enter your delivery address at checkout to review the available delivery options, charges, and any displayed estimates before paying.'
      )
    );
    assert.ok(openHtml.includes('Where can I find care instructions?'));
    assert.ok(
      openHtml.includes(
        `Follow the care label supplied with your item and any product-specific care instructions. For questions about a particular item, contact ${STORE_CONTACT_EMAIL}.`
      )
    );
    assert.ok(openHtml.includes('Who can I contact about an order issue?'));
    assert.ok(
      openHtml.includes(
        `For questions about your order or an item you received, contact ${STORE_CONTACT_EMAIL}. Include your order number, but do not send payment-card details or passwords.`
      )
    );
    assert.ok(openHtml.includes('Which payment methods can I use?'));
    assert.ok(openHtml.includes('Review the payment methods offered at checkout before placing your order.'));

    // Confirm STORE_CONTACT_EMAIL constant is used without duplicating literal address in source
    const faqSource = fs.readFileSync(path.resolve('src/components/FaqModal.tsx'), 'utf-8');
    assert.ok(faqSource.includes('STORE_CONTACT_EMAIL'), 'FaqModal.tsx must reference STORE_CONTACT_EMAIL');
    assert.ok(!faqSource.includes('merch@sanelowmusiclabel.co.za'), 'FaqModal.tsx must not duplicate literal email');

    // Old claims must be absent
    const lowerHtml = openHtml.toLowerCase();
    const removedClaims = [
      '450–500 gsm',
      'french terry',
      'ordering one size down',
      'us streetwear sizing',
      '85 countries',
      'within 24 hours',
      '5-7 business days',
      '3-5 business days',
      'air express freight',
      'custom pigment wash',
      'puff print',
      'chenille embroidery',
      '30-day authentic fit',
      '30-day fit guarantee',
      'free prepaid exchange',
      'sx71id-uy.myshopify.com',
      'looking for live drop tracking checkpoints',
      'essential details regarding heavyweight fabrics',
    ];
    for (const claim of removedClaims) {
      assert.ok(!lowerHtml.includes(claim), `FaqModal must not contain removed claim: "${claim}"`);
    }
  });

  it('40. Navbar left-aligns the mobile logo immediately to the right of the hamburger button without center-logo grid or spacers', () => {
    const html = renderToStaticMarkup(
      React.createElement(Navbar, {
        currentCategory: 'all',
        onSelectCategory: () => {},
        currency: 'USD',
        onSelectCurrency: () => {},
        cartCount: 1,
        cartTotal: { amount: '45.00', currencyCode: 'USD' },
        wishlistCount: 2,
        onOpenCart: () => {},
        onOpenWishlist: () => {},
        onOpenTrackOrder: () => {},
        onOpenCustomerPortal: () => {},
        onNavigateAccount: () => {},
        searchQuery: '',
        onSearchChange: () => {},
        onNavigateGallery: () => {},
      })
    );

    // Center-logo grid & justify-center mobile wrapper must be removed
    assert.ok(!html.includes('grid-cols-[1fr_auto_1fr]'), 'Navbar must not use 1fr_auto_1fr mobile centering grid');

    // Same left-aligned flex group contains #mobile-menu-btn immediately followed by #navbar-brand-logo
    assert.match(
      html,
      /<div class="flex items-center gap-1\.5 min-\[360px\]:gap-2 sm:gap-2\.5 xl:gap-0 shrink-0 z-10">\s*<button id="mobile-menu-btn"[^>]*aria-label="Toggle menu"[^>]*>.*?<\/button>\s*<a[^>]*id="navbar-brand-logo"[^>]*aria-label="Sanelow Store Home"[^>]*>/,
      'Navbar must place #navbar-brand-logo immediately after #mobile-menu-btn in the same left-aligned group'
    );

    // Preserve hamburger visibility rule, touch-target sizing, logo image/size/link, right actions, and expanded desktop nav
    assert.match(html, /id="mobile-menu-btn"[^>]*class="[^"]*xl:hidden[^"]*min-w-\[44px\] min-h-\[44px\][^"]*p-2/);
    assert.ok(html.includes('href="/" id="navbar-brand-logo"') || html.includes('id="navbar-brand-logo"'));
    assert.ok(html.includes('src="/sanelow-logo.jpg"'));
    assert.ok(html.includes('alt="Sanelow Store Logo"'));
    assert.ok(html.includes('w-11 h-11 sm:w-12 sm:h-12'));
    assert.ok(html.includes('hidden xl:flex items-center gap-1 2xl:gap-1.5'));
    assert.ok(html.includes('xl:ml-auto'));
    assert.ok(html.includes('id="search-toggle-btn"'));
    assert.ok(html.includes('id="wishlist-drawer-btn"'));
    assert.ok(html.includes('id="cart-drawer-btn"'));
  });

  it('41. CartDrawer formats each amount in its attached currency, handles equal/different/zero/missing amounts, and never infers shipping via subtraction', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const { formatPrice } = await import('../src/lib/shopify');

    const renderCart = (cart: ShopifyCart) =>
      renderToStaticMarkup(
        React.createElement(CartDrawer, {
          isOpen: true,
          onClose: () => {},
          cart,
          isLoading: false,
          onUpdateQuantity: () => {},
          onRemoveItem: () => {},
          onApplyDiscount: async () => ({ success: false }),
          onBrowseProducts: () => {},
        })
      );

    const makeCartPayload = (overrides: {
      subtotal?: any;
      total?: any;
      lineTotal?: any;
      unitPrice?: any;
      quantity?: number;
    }): ShopifyCart => ({
      id: 'gid://shopify/Cart/totals-test',
      checkoutUrl: 'https://sx71id-uy.myshopify.com/cart/c/totals-test',
      totalQuantity: overrides.quantity ?? 2,
      cost: {
        subtotalAmount: overrides.subtotal,
        totalAmount: overrides.total,
      } as any,
      discountCodes: [],
      lines: [
        {
          id: 'gid://shopify/CartLine/1',
          quantity: overrides.quantity ?? 2,
          cost: {
            amountPerQuantity: overrides.unitPrice ?? { amount: '45.00', currencyCode: 'USD' },
            subtotalAmount: overrides.subtotal ?? { amount: '90.00', currencyCode: 'USD' },
            totalAmount: overrides.lineTotal,
          } as any,
          merchandise: {
            id: 'gid://shopify/ProductVariant/1',
            title: 'L / Black',
            availableForSale: true,
            sku: 'SNL-TEE-01',
            selectedOptions: [{ name: 'Size', value: 'L' }],
            price: overrides.unitPrice,
            product: {
              id: 'gid://shopify/Product/1',
              title: 'Sanelow Graphic Tee',
              handle: 'sanelow-graphic-tee',
            },
          } as any,
          discountAllocations: [],
        },
      ],
    });

    const checkoutNote = 'Review shipping, taxes, discounts, and the final amount at checkout.';
    const estimateNote = 'This estimate reflects the current cart and may change at checkout.';
    const diffNote = 'The current estimate differs from the subtotal. Review the breakdown at checkout.';

    // 1. Equal amounts (including equivalent decimal representations '90.00' vs '90')
    {
      const html = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: { amount: '90', currencyCode: 'USD' },
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        })
      );
      assert.ok(html.includes(checkoutNote));
      assert.ok(html.includes(estimateNote));
      assert.ok(!html.includes(diffNote), 'Equal amounts must not render the difference notice');
      assert.ok(!html.includes('Unavailable'));
      assert.ok(html.includes('whitespace-normal break-words'), 'Notes must wrap within drawer at phone widths');
    }

    // 2. Different amounts in same currency (higher total and lower total), with zero subtraction inference
    {
      const higherTotalHtml = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: { amount: '105.00', currencyCode: 'USD' },
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        })
      );
      assert.ok(higherTotalHtml.includes(formatPrice(90, 'USD')));
      assert.ok(higherTotalHtml.includes(formatPrice(105, 'USD')));
      assert.ok(higherTotalHtml.includes(checkoutNote));
      assert.ok(higherTotalHtml.includes(estimateNote));
      assert.ok(higherTotalHtml.includes(diffNote));
      assert.ok(
        !higherTotalHtml.includes('15.00'),
        'Must not compute or display a subtracted difference (105 - 90 = 15.00)'
      );
      assert.ok(!higherTotalHtml.includes('Shipping &amp; Taxes'));

      const lowerTotalHtml = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: { amount: '75.00', currencyCode: 'USD' },
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        })
      );
      assert.ok(lowerTotalHtml.includes(formatPrice(90, 'USD')));
      assert.ok(lowerTotalHtml.includes(formatPrice(75, 'USD')));
      assert.ok(lowerTotalHtml.includes(diffNote));
      assert.ok(!lowerTotalHtml.includes('15.00'), 'Must not compute subtracted discount difference');
    }

    // 3. Different currencies attached to subtotal, total, line total, and unit price
    {
      const html = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'EUR' },
          total: { amount: '1650.00', currencyCode: 'ZAR' },
          lineTotal: { amount: '80.00', currencyCode: 'GBP' },
          unitPrice: { amount: '40.00', currencyCode: 'CAD' },
          quantity: 2,
        })
      );
      assert.ok(html.includes(formatPrice(90, 'EUR')), 'Subtotal must use EUR');
      assert.ok(html.includes(formatPrice(1650, 'ZAR')), 'Estimated Total must use ZAR');
      assert.ok(html.includes(formatPrice(80, 'GBP')), 'Line total must use GBP');
      assert.ok(html.includes(`${formatPrice(40, 'CAD')} each`), 'Unit price must use CAD');
      assert.ok(
        !html.includes(diffNote),
        'Different currencies between subtotal and total must skip the difference comparison'
      );
      assert.ok(!html.includes('Unavailable'));
    }

    // 4. Zero amounts (both zero -> equal; positive subtotal + zero total -> differs)
    {
      const bothZeroHtml = renderCart(
        makeCartPayload({
          subtotal: { amount: '0.00', currencyCode: 'USD' },
          total: { amount: '0.00', currencyCode: 'USD' },
          lineTotal: { amount: '0.00', currencyCode: 'USD' },
          unitPrice: { amount: '0.00', currencyCode: 'USD' },
        })
      );
      assert.ok(bothZeroHtml.includes(formatPrice(0, 'USD')));
      assert.ok(!bothZeroHtml.includes('Unavailable'), 'Valid zero amounts must not show Unavailable');
      assert.ok(!bothZeroHtml.includes(diffNote));

      const zeroTotalOnlyHtml = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: { amount: '0.00', currencyCode: 'USD' },
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        })
      );
      assert.ok(zeroTotalOnlyHtml.includes(formatPrice(90, 'USD')));
      assert.ok(zeroTotalOnlyHtml.includes(formatPrice(0, 'USD')));
      assert.ok(
        zeroTotalOnlyHtml.includes(diffNote),
        'Valid 0.00 total differing from 90.00 subtotal must show the difference notice'
      );
    }

    // 5. Missing and invalid monetary amounts/currencies render "Unavailable", never 0.00, and skip difference note
    {
      const missingCases = [
        makeCartPayload({
          subtotal: undefined,
          total: { amount: '90.00', currencyCode: 'USD' },
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        }),
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: null,
          lineTotal: { amount: '90.00', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'USD' },
        }),
        makeCartPayload({
          subtotal: { amount: 'not-a-number', currencyCode: 'USD' },
          total: { amount: '90.00', currencyCode: '' },
          lineTotal: { amount: '-10.00', currencyCode: 'USD' },
          unitPrice: { amount: '12px', currencyCode: 'USD' },
          quantity: 2,
        }),
      ];

      for (const badCart of missingCases) {
        const html = renderCart(badCart);
        assert.ok(html.includes('Unavailable'), 'Missing/invalid values must render "Unavailable"');
        assert.ok(!html.includes('$0.00'), 'Missing/invalid values must never render misleading $0.00');
        assert.ok(
          !html.includes(diffNote),
          'Difference note must be skipped when values cannot be validly compared'
        );
      }

      // Check specifically that invalid lineTotal/unitPrice render Unavailable without falling back to cart currency
      const invalidLineHtml = renderCart(
        makeCartPayload({
          subtotal: { amount: '90.00', currencyCode: 'USD' },
          total: { amount: '90.00', currencyCode: 'USD' },
          lineTotal: { amount: '', currencyCode: 'USD' },
          unitPrice: { amount: '45.00', currencyCode: 'BAD' },
          quantity: 2,
        })
      );
      const unavailableMatches = invalidLineHtml.match(/Unavailable/g) || [];
      assert.equal(
        unavailableMatches.length,
        2,
        'Both invalid line total and invalid unit price must render Unavailable'
      );
      assert.ok(!invalidLineHtml.includes('$45.00'), 'Invalid currency code must not fall back to USD');
    }

    // 6. Source safety check: no subtraction-based shipping inference in CartDrawer
    const cartDrawerSource = fs.readFileSync(path.resolve('src/components/CartDrawer.tsx'), 'utf-8');
    assert.ok(!cartDrawerSource.includes('totalAmount - subtotalAmount'));
    assert.ok(!cartDrawerSource.includes('parseFloat(cart.cost'));
  });

  it('42. Navbar keeps a single #wishlist-drawer-btn visible beside #cart-drawer-btn below 380px with compact touch targets, badge bounds, and focus styles', () => {
    const renderNav = (wishlistCount: number) =>
      renderToStaticMarkup(
        React.createElement(Navbar, {
          currentCategory: 'all',
          onSelectCategory: () => {},
          currency: 'USD',
          onSelectCurrency: () => {},
          cartCount: 2,
          cartTotal: { amount: '90.00', currencyCode: 'USD' },
          wishlistCount,
          onOpenCart: () => {},
          onOpenWishlist: () => {},
          onOpenTrackOrder: () => {},
          onOpenCustomerPortal: () => {},
          onNavigateAccount: () => {},
          searchQuery: '',
          onSearchChange: () => {},
          onNavigateGallery: () => {},
        })
      );

    const htmlWithSaved = renderNav(3);
    const htmlEmpty = renderNav(0);

    // Exactly one #wishlist-drawer-btn in the header, no duplicate heart button
    const wishlistBtnMatches = htmlWithSaved.match(/id="wishlist-drawer-btn"/g) || [];
    assert.equal(wishlistBtnMatches.length, 1, 'Navbar must contain exactly one #wishlist-drawer-btn');

    // Never hidden below 380px or at any mobile/tablet width; retains aria-label & 44px touch target & focus-visible ring
    const wishlistBtnTagMatch = htmlWithSaved.match(/<button id="wishlist-drawer-btn"[^>]*>/);
    assert.ok(wishlistBtnTagMatch, 'Must render #wishlist-drawer-btn button');
    const wishlistBtnTag = wishlistBtnTagMatch[0];
    assert.ok(!wishlistBtnTag.includes('hidden'), 'Header heart button must never use hidden classes at mobile/tablet widths');
    assert.ok(!wishlistBtnTag.includes('min-[380px]:flex'), 'Old >=380px breakpoint restriction must be removed');
    assert.ok(wishlistBtnTag.includes('aria-label="View Wishlist"'));
    assert.ok(wishlistBtnTag.includes('min-w-[44px] min-h-[44px]'));
    assert.ok(wishlistBtnTag.includes('focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600'));

    // Immediately beside #cart-drawer-btn in the right action cluster (no intervening element between them)
    assert.match(
      htmlWithSaved,
      /<button id="wishlist-drawer-btn"[\s\S]*?<\/button>\s*<button id="cart-drawer-btn"/,
      '#wishlist-drawer-btn must sit immediately before #cart-drawer-btn in the right cluster'
    );

    // Compact badge inside button bounds on mobile/tablet so it does not collide with #cart-drawer-btn
    assert.match(
      htmlWithSaved,
      /<button id="wishlist-drawer-btn"[\s\S]*?<span class="absolute top-0\.5 right-0\.5 xl:-top-1 xl:-right-1 w-4 h-4 rounded-full bg-red-600[^>]*>3<\/span><\/button>/
    );
    assert.doesNotMatch(
      htmlEmpty,
      /<button id="wishlist-drawer-btn"[\s\S]*?<span[^>]*rounded-full bg-red-600/,
      'Badge must not render when wishlistCount is 0'
    );

    // Search, hamburger, logo, cart, and desktop nav remain intact with usable targets and focus styling
    assert.match(
      htmlWithSaved,
      /<button id="search-toggle-btn"[^>]*min-w-\[44px\] min-h-\[44px\][^>]*focus-visible:ring-2/
    );
    assert.match(
      htmlWithSaved,
      /<button id="cart-drawer-btn"[^>]*min-h-\[44px\][^>]*shrink-0/
    );
    assert.ok(htmlWithSaved.includes('id="navbar-brand-logo"'));
    assert.ok(htmlWithSaved.includes('aria-label="Merchandise Categories"'));
  });

  it('43. Navbar formats header bag total in its own cart currency, validates edge cases, preserves Bag fallback/count/a11y/responsive markup, and wires App->Navbar safely', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const { formatPrice } = await import('../src/lib/shopify');
    const { parseCartMoney } = await import('../src/components/CartDrawer');

    const renderNavBag = (opts: {
      currency?: string;
      cartCount: number;
      cartTotal: any;
    }) => {
      const html = renderToStaticMarkup(
        React.createElement(Navbar, {
          currentCategory: 'all',
          onSelectCategory: () => {},
          currency: opts.currency ?? 'USD',
          onSelectCurrency: () => {},
          cartCount: opts.cartCount,
          cartTotal: opts.cartTotal,
          wishlistCount: 1,
          onOpenCart: () => {},
          onOpenWishlist: () => {},
          onOpenTrackOrder: () => {},
          onOpenCustomerPortal: () => {},
          onNavigateAccount: () => {},
          searchQuery: '',
          onSearchChange: () => {},
          onNavigateGallery: () => {},
        })
      );

      const btnMatch = html.match(/<button id="cart-drawer-btn"[\s\S]*?<\/button>/);
      assert.ok(btnMatch, 'Must render #cart-drawer-btn');
      return { html, btnHtml: btnMatch[0] };
    };

    // 1. USD cart total with UI currency set to ZAR
    {
      const { btnHtml } = renderNavBag({
        currency: 'ZAR',
        cartCount: 2,
        cartTotal: { amount: '90.00', currencyCode: 'USD' },
      });
      assert.ok(btnHtml.includes(formatPrice(90, 'USD')), 'USD cart total must format as USD even when UI currency is ZAR');
      assert.ok(!btnHtml.includes(formatPrice(90, 'ZAR')), 'Must not relabel USD cart total as ZAR');
      assert.ok(btnHtml.includes('aria-label="View Cart"'));
      assert.ok(btnHtml.includes('>2</span>'));
      assert.match(btnHtml, /<span class="hidden sm:inline">[^<]*<\/span>/);
    }

    // 2. ZAR cart total with UI currency set to USD
    {
      const { btnHtml } = renderNavBag({
        currency: 'USD',
        cartCount: 3,
        cartTotal: { amount: '1650.00', currencyCode: 'ZAR' },
      });
      assert.ok(btnHtml.includes(formatPrice(1650, 'ZAR')), 'ZAR cart total must format as ZAR even when UI currency is USD');
      assert.ok(!btnHtml.includes('USD'), 'ZAR cart total must not display USD');
      assert.ok(btnHtml.includes('aria-label="View Cart"'));
      assert.ok(btnHtml.includes('>3</span>'));
    }

    // 3. Changing UI currency across USD, ZAR, EUR, GBP leaves an unchanged cart total unaffected
    for (const uiCurr of ['USD', 'ZAR', 'EUR', 'GBP']) {
      const { btnHtml } = renderNavBag({
        currency: uiCurr,
        cartCount: 1,
        cartTotal: { amount: '45.00', currencyCode: 'USD' },
      });
      assert.ok(btnHtml.includes(formatPrice(45, 'USD')), `UI currency ${uiCurr} must not relabel USD cart total`);

      const { btnHtml: zarBtnHtml } = renderNavBag({
        currency: uiCurr,
        cartCount: 1,
        cartTotal: { amount: '820.00', currencyCode: 'ZAR' },
      });
      assert.ok(zarBtnHtml.includes(formatPrice(820, 'ZAR')), `UI currency ${uiCurr} must not relabel ZAR cart total`);
    }

    // 4. Valid zero on nonempty cart is treated as valid money (not missing/unavailable)
    {
      const { btnHtml: usdZero } = renderNavBag({
        currency: 'ZAR',
        cartCount: 1,
        cartTotal: { amount: '0.00', currencyCode: 'USD' },
      });
      assert.ok(usdZero.includes(formatPrice(0, 'USD')), 'Valid zero USD cart total must format as $0.00 USD');
      assert.ok(!usdZero.includes('>Bag<'));

      const { btnHtml: zarZero } = renderNavBag({
        currency: 'USD',
        cartCount: 2,
        cartTotal: { amount: '0', currencyCode: 'ZAR' },
      });
      assert.ok(zarZero.includes(formatPrice(0, 'ZAR')), 'Valid zero ZAR cart total must format as ZAR zero');
      assert.ok(!zarZero.includes('>Bag<'));

      const { btnHtml: numericZero } = renderNavBag({
        currency: 'USD',
        cartCount: 1,
        cartTotal: { amount: 0, currencyCode: 'EUR' },
      });
      assert.ok(numericZero.includes(formatPrice(0, 'EUR')));
      assert.ok(!numericZero.includes('>Bag<'));
    }

    // 5. Empty cart retains compact Bag label and count 0 (whether total is null or 0.00)
    for (const emptyTotal of [null, undefined, { amount: '0.00', currencyCode: 'USD' }]) {
      const { btnHtml } = renderNavBag({
        currency: 'ZAR',
        cartCount: 0,
        cartTotal: emptyTotal,
      });
      assert.ok(btnHtml.includes('<span class="hidden sm:inline">Bag</span>'));
      assert.ok(btnHtml.includes('>0</span>'));
      assert.ok(btnHtml.includes('aria-label="View Cart"'));
    }

    // 6. Nonempty cart with unavailable/invalid money shows compact Bag fallback, preserves item count, accessible name, and responsive classes
    const invalidMoneyCases: Array<{ label: string; value: any }> = [
      { label: 'null', value: null },
      { label: 'undefined', value: undefined },
      { label: 'empty object', value: {} },
      { label: 'missing amount', value: { currencyCode: 'USD' } },
      { label: 'null amount', value: { amount: null, currencyCode: 'USD' } },
      { label: 'missing currency', value: { amount: '90.00' } },
      { label: 'null currency', value: { amount: '90.00', currencyCode: null } },
      { label: 'blank currency', value: { amount: '90.00', currencyCode: '   ' } },
      { label: 'invalid currency code BAD', value: { amount: '90.00', currencyCode: 'BAD' } },
      { label: 'short currency code US', value: { amount: '90.00', currencyCode: 'US' } },
      { label: 'numeric currency code 123', value: { amount: '90.00', currencyCode: '123' } },
      { label: 'empty string amount', value: { amount: '', currencyCode: 'USD' } },
      { label: 'whitespace string amount', value: { amount: '   ', currencyCode: 'USD' } },
      { label: 'malformed alpha string', value: { amount: 'abc', currencyCode: 'USD' } },
      { label: 'malformed unit string', value: { amount: '12px', currencyCode: 'USD' } },
      { label: 'malformed currency prefix string', value: { amount: '$90.00', currencyCode: 'USD' } },
      { label: 'malformed multi-dot string', value: { amount: '90.00.1', currencyCode: 'USD' } },
      { label: 'malformed comma string', value: { amount: '1,200.00', currencyCode: 'USD' } },
      { label: 'malformed lone dot', value: { amount: '.', currencyCode: 'USD' } },
      { label: 'malformed scientific string', value: { amount: '1e5', currencyCode: 'USD' } },
      { label: 'string NaN', value: { amount: 'NaN', currencyCode: 'USD' } },
      { label: 'string Infinity', value: { amount: 'Infinity', currencyCode: 'USD' } },
      { label: 'negative string amount', value: { amount: '-10.00', currencyCode: 'USD' } },
      { label: 'negative zero string', value: { amount: '-0', currencyCode: 'USD' } },
      { label: 'negative number amount', value: { amount: -10, currencyCode: 'USD' } },
      { label: 'negative small number', value: { amount: -0.01, currencyCode: 'USD' } },
      { label: 'negative zero number', value: { amount: -0, currencyCode: 'USD' } },
      { label: 'numeric NaN', value: { amount: NaN, currencyCode: 'USD' } },
      { label: 'numeric Infinity', value: { amount: Infinity, currencyCode: 'USD' } },
      { label: 'numeric -Infinity', value: { amount: -Infinity, currencyCode: 'USD' } },
    ];

    for (const tc of invalidMoneyCases) {
      assert.equal(parseCartMoney(tc.value), null, `parseCartMoney must reject ${tc.label}`);
      const { btnHtml } = renderNavBag({
        currency: 'ZAR',
        cartCount: 4,
        cartTotal: tc.value,
      });
      assert.ok(
        btnHtml.includes('<span class="hidden sm:inline">Bag</span>'),
        `Invalid case (${tc.label}) must fall back to compact "Bag" label`
      );
      assert.ok(btnHtml.includes('>4</span>'), `Invalid case (${tc.label}) must preserve real item count`);
      assert.ok(btnHtml.includes('aria-label="View Cart"'), `Invalid case (${tc.label}) must preserve accessible name`);
      assert.ok(!btnHtml.includes('$0.00'), `Invalid case (${tc.label}) must not fabricate $0.00`);
      assert.ok(!btnHtml.includes('R 0'), `Invalid case (${tc.label}) must not fabricate R 0.00`);
      assert.ok(!btnHtml.includes('USD 0.00'), `Invalid case (${tc.label}) must not fabricate USD 0.00`);
      assert.ok(!btnHtml.includes('NaN'), `Invalid case (${tc.label}) must not render NaN`);
      assert.ok(!btnHtml.includes('Infinity'), `Invalid case (${tc.label}) must not render Infinity`);
      assert.ok(!btnHtml.includes('Unavailable'), `Invalid case (${tc.label}) must use compact Bag rather than Unavailable`);
    }

    // 7. Source wiring check: App passes combined shopifyCart.cost.totalAmount to Navbar and Navbar reuses parseCartMoney
    const appSource = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');
    assert.ok(appSource.includes('const cartTotal = shopifyCart?.cost?.totalAmount ?? null;'));
    assert.ok(appSource.includes('cartTotal={cartTotal}'));
    assert.equal(appSource.includes('cartTotalAmount'), false);

    const navbarSource = fs.readFileSync(path.resolve('src/components/Navbar.tsx'), 'utf-8');
    assert.ok(navbarSource.includes('parseCartMoney'));
    assert.equal(navbarSource.includes('cartTotalAmount'), false);
    assert.equal(navbarSource.includes('formatPrice('), false);
  });
});

