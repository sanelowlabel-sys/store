import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import renderHandler from '../api/render';
import { transformShopifyProduct } from '../src/lib/shopify';

const EXPECTED_HOMEPAGE_DESCRIPTION =
  'Explore music-inspired merchandise from Sanelow, including clothing and accessories. View each product for available options and details.';

function createMockRes() {
  const headers: Record<string, string> = {};
  let body = '';
  return {
    statusCode: 200,
    setHeader(key: string, value: string | string[]) {
      headers[key.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
    },
    end(chunk?: string) {
      if (chunk) body += chunk;
    },
    getHeaders: () => headers,
    getBody: () => body,
  };
}

function extractMetaContent(html: string, attrName: 'name' | 'property', attrValue: string): string | null {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<meta\\s+[^>]*${attrName}=["']${escaped}["'][^>]*content=["']([^"']*)["'][^>]*>`,
    'i'
  );
  const match = html.match(pattern);
  return match ? match[1] : null;
}

describe('Unsupported-claims regressions: metadata wording & organic tag handling', () => {
  test('1. index.html uses the exact updated description across description, og:description, and twitter:description', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');

    assert.equal(extractMetaContent(html, 'name', 'description'), EXPECTED_HOMEPAGE_DESCRIPTION);
    assert.equal(extractMetaContent(html, 'property', 'og:description'), EXPECTED_HOMEPAGE_DESCRIPTION);
    assert.equal(extractMetaContent(html, 'name', 'twitter:description'), EXPECTED_HOMEPAGE_DESCRIPTION);

    assert.doesNotMatch(html, /crafted in South Africa/i);
    assert.doesNotMatch(html, /Exclusive heavyweight hoodies/i);
  });

  test('2. api/render.ts homepage SSR renders the exact updated description across description, og:description, and twitter:description', async () => {
    const res = createMockRes();
    await renderHandler(
      {
        query: { type: 'home' },
        url: '/',
        headers: { host: 'shop.sanelowmusiclabel.co.za' },
      } as any,
      res as any
    );

    assert.equal(res.statusCode, 200);
    const body = res.getBody();

    assert.equal(extractMetaContent(body, 'name', 'description'), EXPECTED_HOMEPAGE_DESCRIPTION);
    assert.equal(extractMetaContent(body, 'property', 'og:description'), EXPECTED_HOMEPAGE_DESCRIPTION);
    assert.equal(extractMetaContent(body, 'name', 'twitter:description'), EXPECTED_HOMEPAGE_DESCRIPTION);

    assert.doesNotMatch(body, /crafted in South Africa/i);
    assert.doesNotMatch(body, /Exclusive heavyweight hoodies/i);
  });

  test('3. transformShopifyProduct does not generate organic certification, material, or sustainability claims from organic-related tags and preserves Shopify descriptions', () => {
    const shopifyDescription = 'Boxy unisex tee printed on 240gsm cotton jersey with puff-ink front crest.';
    const shopifyDescriptionHtml = '<p>Boxy unisex tee printed on 240gsm cotton jersey with puff-ink front crest.</p>';

    const product = transformShopifyProduct({
      id: 'gid://shopify/Product/999001',
      handle: 'sanelow-studio-tee',
      title: 'Sanelow Studio Tee',
      productType: 'T-Shirts',
      tags: ['organic', 'organic-cotton', '100% Organic', 'GOTS organic', 'eco-organic'],
      availableForSale: true,
      description: shopifyDescription,
      descriptionHtml: shopifyDescriptionHtml,
      priceRange: { minVariantPrice: { amount: '550.00', currencyCode: 'ZAR' } },
      images: { edges: [{ node: { url: 'https://cdn.shopify.com/s/files/example-tee.jpg' } }] },
      options: [{ id: 'opt-size', name: 'Size', values: ['M', 'L'] }],
      variants: {
        pageInfo: { hasNextPage: false },
        edges: [
          {
            node: {
              id: 'gid://shopify/ProductVariant/9990011',
              title: 'M',
              availableForSale: true,
              sku: 'SL-ST-M',
              price: { amount: '550.00', currencyCode: 'ZAR' },
              selectedOptions: [{ name: 'Size', value: 'M' }],
            },
          },
        ],
      },
      collections: { edges: [] },
    });

    assert.equal(product.description, shopifyDescription);
    assert.equal(product.descriptionHtml, shopifyDescriptionHtml);
    assert.deepEqual(product.features, []);
    assert.deepEqual(product.fabricSpecs, []);
    assert.ok(
      !product.features.some((f) => /organic|certified|100%|sustainab|eco/i.test(f)),
      `Unexpected inferred organic/certification feature: ${JSON.stringify(product.features)}`
    );

    const mixedTagProduct = transformShopifyProduct({
      id: 'gid://shopify/Product/999002',
      handle: 'sanelow-stage-hoodie',
      title: 'Sanelow Stage Hoodie',
      productType: 'Hoodies',
      tags: ['heavyweight', 'organic', 'oversized'],
      availableForSale: true,
      description: 'Brushed fleece pullover hoodie with embroidered chest mark.',
      priceRange: { minVariantPrice: { amount: '1200.00', currencyCode: 'ZAR' } },
      images: { edges: [] },
      options: [],
      variants: { pageInfo: { hasNextPage: false }, edges: [] },
      collections: { edges: [] },
    });

    assert.equal(
      mixedTagProduct.description,
      'Brushed fleece pullover hoodie with embroidered chest mark.'
    );
    assert.deepEqual(mixedTagProduct.features, [
      'Heavyweight premium construction',
      'Oversized streetwear drape',
    ]);
  });

  test('4. src/lib/shopify.ts contains no organic-tag feature inference', () => {
    const shopifySource = fs.readFileSync(path.join(process.cwd(), 'src/lib/shopify.ts'), 'utf8');
    assert.doesNotMatch(shopifySource, /100% certified organic fabric/i);
    assert.doesNotMatch(shopifySource, /toLowerCase\(\)\.includes\(['"]organic['"]\)/i);
  });
});
