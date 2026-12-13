import './helpers/register-webp-loader';
import assert from 'node:assert/strict';
import test, { before, describe } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  GALLERY_COPY,
  GALLERY_ITEMS,
  GALLERY_EXCLUDED_LOOKS,
  GALLERY_REVIEW_MANIFEST,
} from '../src/data/gallery-data';
import { parseUrlRoute } from '../src/lib/routes';
import renderHandler from '../api/render';

let GALLERY_ASSET_URLS: Record<string, string>;
let getGalleryAssetUrl: typeof import('../src/data/gallery-assets').getGalleryAssetUrl;
let getMissingGalleryAssets: typeof import('../src/data/gallery-assets').getMissingGalleryAssets;
let GalleryPage: typeof import('../src/components/GalleryPage').GalleryPage;
let LookbookPage: typeof import('../src/components/LookbookPage').LookbookPage;

function createMockHttp(url: string, host = 'shop.sanelowmusiclabel.co.za') {
  const req: any = {
    method: 'GET',
    url,
    headers: { host },
  };
  const resState = {
    statusCode: 200,
    headers: {} as Record<string, string>,
    body: '',
  };
  const res: any = {
    get statusCode() {
      return resState.statusCode;
    },
    set statusCode(code: number) {
      resState.statusCode = code;
    },
    setHeader(key: string, value: string) {
      resState.headers[key.toLowerCase()] = value;
    },
    end(chunk?: string) {
      if (chunk) resState.body += chunk;
    },
  };
  return { req, res, resState };
}

describe('Gallery Draft Regressions', () => {
  before(async () => {
    const assetsMod = await import('../src/data/gallery-assets');
    GALLERY_ASSET_URLS = assetsMod.GALLERY_ASSET_URLS;
    getGalleryAssetUrl = assetsMod.getGalleryAssetUrl;
    getMissingGalleryAssets = assetsMod.getMissingGalleryAssets;

    const galleryPageMod = await import('../src/components/GalleryPage');
    GalleryPage = galleryPageMod.GalleryPage;

    const lookbookPageMod = await import('../src/components/LookbookPage');
    LookbookPage = lookbookPageMod.LookbookPage;
  });

  test('1. Asset selection uses the 23 revised full-length images (samples + Batches 1-4 + corrected 14/15/24), excluding Look 18 and superseded files', () => {
    assert.equal(GALLERY_ITEMS.length, 23);
    assert.equal(GALLERY_REVIEW_MANIFEST.totalActiveEntries, 23);

    const lookNumbers = GALLERY_ITEMS.map((item) => item.lookNumber).sort((a, b) => a - b);
    const expectedLookNumbers = [
      1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12,
      13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 24,
    ];
    assert.deepEqual(lookNumbers, expectedLookNumbers);
    assert.equal(lookNumbers.includes(18), false, 'Look 18 must remain excluded');

    const ids = GALLERY_ITEMS.map((i) => i.id);
    assert.equal(new Set(ids).size, 23, 'All gallery IDs must be unique');

    const expectedSelectedOriginals: Record<number, string> = {
      1: 'gallery_look_01_rev_1796835628827.jpg',
      2: 'gallery_look_02_rev_1796816303767.jpg',
      3: 'gallery_look_03_rev_1796835629795.jpg',
      4: 'gallery_look_04_rev_1796834404335.jpg',
      5: 'gallery_look_05_rev_1796835630637.jpg',
      6: 'gallery_look_06_rev_1796835631370.jpg',
      7: 'gallery_look_07_rev_1796834406559.jpg',
      8: 'gallery_look_08_rev_1796835631232.jpg',
      9: 'gallery_look_09_rev_1796816304752.jpg',
      10: 'gallery_look_10_rev_1796836058657.jpg',
      11: 'gallery_look_11_rev_1796836058982.jpg',
      12: 'gallery_look_12_rev_1796836060116.jpg',
      13: 'gallery_look_13_rev_1796836062268.jpg',
      14: 'gallery_look_14_rev_v2b_1796946704318.jpg',
      15: 'gallery_look_15_rev_v2a_1796946705593.jpg',
      16: 'gallery_look_16_rev_1796816305309.jpg',
      17: 'gallery_look_17_rev_1796836435345.jpg',
      19: 'gallery_look_19_rev_1796834407303.jpg',
      20: 'gallery_look_20_rev_1796836435730.jpg',
      21: 'gallery_look_21_rev_1796836436150.jpg',
      22: 'gallery_look_22_rev_1796834408577.jpg',
      23: 'gallery_look_23_rev_1796816305197.jpg',
      24: 'gallery_look_24_rev_v2b_1796946708149.jpg',
    };

    for (const [lookNumStr, expectedFilename] of Object.entries(expectedSelectedOriginals)) {
      const look = GALLERY_ITEMS.find((i) => i.lookNumber === Number(lookNumStr));
      assert.equal(look?.originalFilename, expectedFilename);
      assert.equal(
        look?.derivativeFilename,
        expectedFilename.replace(/\.jpg$/, '_grid.webp')
      );
    }

    const allFilesJoined = GALLERY_ITEMS.map(
      (i) => `${i.originalFilename} ${i.derivativeFilename}`
    ).join(' ');
    const supersededPatterns = [
      '1796504',
      'gallery_look_18_',
      'gallery_look_14_rev_1796836063771',
      'gallery_look_14_rev_corr_1796837792193',
      'gallery_look_14_rev_v2a_1796946702794',
      'gallery_look_15_rev_1796836434099',
      'gallery_look_15_rev_corr_1796837793063',
      'gallery_look_15_rev_v2b_1796946706383',
      'gallery_look_24_rev_1796834410665',
      'gallery_look_24_rev_corr_1796837794740',
      'gallery_look_24_rev_v2a_1796946709983',
    ];
    for (const forbidden of supersededPatterns) {
      assert.equal(
        allFilesJoined.includes(forbidden),
        false,
        `Superseded or excluded asset must not be active: ${forbidden}`
      );
    }
    assert.equal(/yellow_hands|house_friends_mockup|sanelow_merch/.test(allFilesJoined), false);

    assert.ok(
      GALLERY_EXCLUDED_LOOKS.some((e) => e.lookNumber === 18),
      'Look 18 holdout must be recorded in manifest exclusions'
    );
  });

  function readWebpDimensions(buf: Buffer): { width: number; height: number; chunkType: 'VP8 ' | 'VP8L' | 'VP8X' } {
    if (
      buf.length < 16 ||
      buf.toString('ascii', 0, 4) !== 'RIFF' ||
      buf.toString('ascii', 8, 12) !== 'WEBP'
    ) {
      throw new Error('Invalid WebP file: missing RIFF/WEBP container header');
    }

    const chunkType = buf.toString('ascii', 12, 16);
    if (chunkType === 'VP8 ') {
      if (buf.length < 30 || buf[23] !== 0x9d || buf[24] !== 0x01 || buf[25] !== 0x2a) {
        throw new Error('Invalid VP8 WebP bitstream: missing keyframe signature');
      }
      return {
        width: buf.readUInt16LE(26) & 0x3fff,
        height: buf.readUInt16LE(28) & 0x3fff,
        chunkType: 'VP8 ',
      };
    }

    if (chunkType === 'VP8L') {
      if (buf.length < 25 || buf[20] !== 0x2f) {
        throw new Error('Invalid VP8L WebP bitstream: missing signature byte');
      }
      const bits = buf.readUInt32LE(21);
      return {
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
        chunkType: 'VP8L',
      };
    }

    if (chunkType === 'VP8X') {
      if (buf.length < 30) {
        throw new Error('Invalid VP8X WebP header: truncated canvas size');
      }
      return {
        width: 1 + (buf[24] | (buf[25] << 8) | (buf[26] << 16)),
        height: 1 + (buf[27] | (buf[28] << 8) | (buf[29] << 16)),
        chunkType: 'VP8X',
      };
    }

    throw new Error(`Unsupported or missing WebP image chunk: ${JSON.stringify(chunkType)}`);
  }

  function validateCommittedGalleryDerivatives(imagesDir: string) {
    assert.equal(GALLERY_ITEMS.length, 23);
    for (const item of GALLERY_ITEMS) {
      const derivPath = path.join(imagesDir, item.derivativeFilename);

      assert.equal(fs.existsSync(derivPath), true, `Missing WebP derivative: ${item.derivativeFilename}`);

      const derivStat = fs.statSync(derivPath);
      assert.equal(derivStat.size, item.derivativeBytes, `Byte mismatch for ${item.derivativeFilename}`);

      const derivBuf = fs.readFileSync(derivPath);
      const actualDims = readWebpDimensions(derivBuf);
      assert.ok(actualDims.width > 0 && actualDims.height > 0, `Invalid dimensions for ${item.derivativeFilename}`);
      assert.equal(
        actualDims.width,
        item.width,
        `Decoded WebP width (${actualDims.width}) must match manifest width (${item.width}) for ${item.derivativeFilename}`
      );
      assert.equal(
        actualDims.height,
        item.height,
        `Decoded WebP height (${actualDims.height}) must match manifest height (${item.height}) for ${item.derivativeFilename}`
      );
      assert.equal(item.width, 600);
      assert.equal(item.height, 894);

      // Preserve authoring-original provenance metadata without requiring original JPGs on disk in runtime CI
      assert.match(item.originalFilename, /^gallery_look_.*\.jpg$/);
      assert.equal(item.originalWidth, 848);
      assert.equal(item.originalHeight, 1264);
      assert.notEqual(
        item.originalWidth / item.originalHeight,
        2 / 3,
        'Must preserve provenance 848x1264 geometry instead of assuming 2:3'
      );
    }
  }

  test('2. Every committed WebP derivative exists on disk with matching byte size, decoded header dimensions, and manifest provenance', () => {
    const imagesDir = path.join(process.cwd(), 'src', 'assets', 'images');
    validateCommittedGalleryDerivatives(imagesDir);

    // Portability regression: runtime CI validation succeeds when ONLY the 23 WebP derivatives are present (no JPG originals)
    const tmpImagesRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sanelow-gallery-webp-only-'));
    try {
      for (const item of GALLERY_ITEMS) {
        fs.copyFileSync(
          path.join(imagesDir, item.derivativeFilename),
          path.join(tmpImagesRoot, item.derivativeFilename)
        );
      }
      validateCommittedGalleryDerivatives(tmpImagesRoot);

      // Must fail loudly if a required runtime WebP derivative is missing
      const firstDerivPath = path.join(tmpImagesRoot, GALLERY_ITEMS[0].derivativeFilename);
      const originalBytes = fs.readFileSync(firstDerivPath);
      fs.rmSync(firstDerivPath);
      assert.throws(
        () => validateCommittedGalleryDerivatives(tmpImagesRoot),
        /Missing WebP derivative/
      );

      // Must fail loudly if WebP bytes have mismatched dimensions (e.g. altered VP8 dimensions)
      const badDimBuf = Buffer.from(originalBytes);
      badDimBuf.writeUInt16LE(599, 26);
      fs.writeFileSync(firstDerivPath, badDimBuf);
      assert.throws(
        () => validateCommittedGalleryDerivatives(tmpImagesRoot),
        /Decoded WebP width \(599\) must match manifest width \(600\)/
      );

      // Must fail loudly if WebP byte size mismatches manifest derivativeBytes
      fs.writeFileSync(firstDerivPath, Buffer.concat([originalBytes, Buffer.from([0])]));
      assert.throws(
        () => validateCommittedGalleryDerivatives(tmpImagesRoot),
        /Byte mismatch/
      );

      // Must reject corrupt / non-WebP containers rather than guessing dimensions
      fs.writeFileSync(firstDerivPath, Buffer.alloc(originalBytes.length, 0));
      assert.throws(
        () => validateCommittedGalleryDerivatives(tmpImagesRoot),
        /Invalid WebP file/
      );
    } finally {
      fs.rmSync(tmpImagesRoot, { recursive: true, force: true });
    }

    // Verify VP8L and VP8X header decoding and error handling
    const vp8lBuf = Buffer.alloc(25);
    vp8lBuf.write('RIFF', 0, 'ascii');
    vp8lBuf.write('WEBP', 8, 'ascii');
    vp8lBuf.write('VP8L', 12, 'ascii');
    vp8lBuf[20] = 0x2f;
    vp8lBuf.writeUInt32LE(((600 - 1) & 0x3fff) | (((894 - 1) & 0x3fff) << 14), 21);
    assert.deepEqual(readWebpDimensions(vp8lBuf), { width: 600, height: 894, chunkType: 'VP8L' });

    const vp8xBuf = Buffer.alloc(30);
    vp8xBuf.write('RIFF', 0, 'ascii');
    vp8xBuf.write('WEBP', 8, 'ascii');
    vp8xBuf.write('VP8X', 12, 'ascii');
    vp8xBuf[24] = (600 - 1) & 0xff;
    vp8xBuf[25] = ((600 - 1) >> 8) & 0xff;
    vp8xBuf[26] = ((600 - 1) >> 16) & 0xff;
    vp8xBuf[27] = (894 - 1) & 0xff;
    vp8xBuf[28] = ((894 - 1) >> 8) & 0xff;
    vp8xBuf[29] = ((894 - 1) >> 16) & 0xff;
    assert.deepEqual(readWebpDimensions(vp8xBuf), { width: 600, height: 894, chunkType: 'VP8X' });
  });

  test('3. All 23 revised entries are full-length model-led styling concepts recording all featured garments and honest fidelity notes', () => {
    for (const item of GALLERY_ITEMS) {
      assert.equal(item.compositionType, 'model', `Look ${item.lookNumber} must use full-length model composition`);
      assert.ok(item.garments.some((g) => g.role === 'top'), `Look ${item.lookNumber} must record a top`);
      assert.ok(item.garments.some((g) => g.role === 'bottom'), `Look ${item.lookNumber} must record a bottom`);
      for (const g of item.garments) {
        assert.ok(/^[a-z0-9-]+$/.test(g.handle), `Invalid handle on Look ${item.lookNumber}: ${g.handle}`);
        assert.ok(g.title.trim().length > 0);
        assert.ok(g.colourway.trim().length > 0);
        assert.match(g.referenceUrl, /^https:\/\/cdn\.shopify\.com\//);
      }
    }

    const look14 = GALLERY_ITEMS.find((i) => i.lookNumber === 14);
    const look14Bottom = look14?.garments.find((g) => g.role === 'bottom');
    assert.equal(look14Bottom?.handle, 'embroidered-rose-joggers-garment-dyed-fleece-sweatpants');
    assert.equal(look14Bottom?.colourway, 'Pepper');

    const look17 = GALLERY_ITEMS.find((i) => i.lookNumber === 17);
    const look17Base = look17?.garments.find((g) => g.role === 'base-layer');
    assert.equal(look17Base?.handle, 'colorful-handprint-quarter-zip-pullover');
    assert.equal(look17Base?.colourway, 'White');

    const look20 = GALLERY_ITEMS.find((i) => i.lookNumber === 20);
    const look20Top = look20?.garments.find((g) => g.role === 'top');
    assert.equal(look20Top?.handle, 'retro-accordion-music-long-sleeve-tee');
    assert.equal(look20Top?.colourway, 'White');

    const look23 = GALLERY_ITEMS.find((i) => i.lookNumber === 23);
    assert.match(look23?.limitations || '', /not usable as a lettering reference/i);

    assert.match(
      GALLERY_REVIEW_MANIFEST.verificationScopeNote,
      /does not constitute exact artwork verification/i
    );
  });

  test('4. Separate descriptive product links render for top, base layer (Look 17), and bottom without prices or commerce controls', () => {
    const html = renderToStaticMarkup(
      React.createElement(GalleryPage, {
        onNavigateHome: () => {},
        onNavigateProduct: () => {},
      })
    );

    const decodedHtml = html
      .replace(/&amp;/g, '&')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&quot;/g, '"');

    let expectedTotalLinks = 0;
    for (const item of GALLERY_ITEMS) {
      assert.ok(item.altText.trim().length >= 20, `Alt text too short for ${item.id}`);
      assert.doesNotMatch(
        item.altText.toLowerCase(),
        /real shoot|customer photo|exact fit|testimonial/
      );

      for (const garment of item.garments) {
        expectedTotalLinks += 1;
        assert.ok(
          html.includes(`href="/products/${garment.handle}"`),
          `Expected product link for /products/${garment.handle} on ${item.id}`
        );
        assert.ok(
          decodedHtml.includes(garment.title),
          `Expected descriptive product title "${garment.title}" on ${item.id}`
        );
      }
    }

    assert.equal(expectedTotalLinks, 47, 'Expected 23 tops + 23 bottoms + 1 Look 17 base layer = 47 links');
    assert.equal((html.match(/href="\/products\//g) || []).length, 47);
    assert.doesNotMatch(html, /Add to Bag|Quick Add|ZAR|USD|\$\d|R\s?\d/);
    assert.doesNotMatch(html, /aspect-\[3\/4\]|object-cover/, 'Must preserve full garment composition without aggressive cropping');
  });

  test('5. Removes coming-soon content when entries exist, preserves LookbookPage alias, and removes lightbox modal', () => {
    const galleryHtml = renderToStaticMarkup(
      React.createElement(GalleryPage, {
        onNavigateHome: () => {},
        onNavigateProduct: () => {},
      })
    );
    const lookbookHtml = renderToStaticMarkup(
      React.createElement(LookbookPage, {
        onNavigateHome: () => {},
        onNavigateProduct: () => {},
      })
    );

    assert.equal(galleryHtml, lookbookHtml);
    assert.doesNotMatch(galleryHtml, /Gallery Coming Soon/i);
    assert.doesNotMatch(galleryHtml, /AI-generated styling mockups/i);
    assert.doesNotMatch(galleryHtml, /not customer photographs/i);
    assert.doesNotMatch(galleryHtml, /role="dialog"/);
    assert.match(galleryHtml, /grid-cols-1 sm:grid-cols-2 lg:grid-cols-3/);
    assert.match(galleryHtml, /width="600" height="894"/);
  });

  test('6. Consistent copy across client UI, routes, and SSR responses for /gallery and /lookbook', async () => {
    assert.deepEqual(parseUrlRoute('/gallery'), { view: 'gallery' });
    assert.deepEqual(parseUrlRoute('/lookbook'), { view: 'gallery' });

    const clientHtml = renderToStaticMarkup(
      React.createElement(GalleryPage, {
        onNavigateHome: () => {},
        onNavigateProduct: () => {},
      })
    );

    for (const copyText of [
      GALLERY_COPY.heading,
      GALLERY_COPY.subtitle,
      GALLERY_COPY.discreetNote,
    ]) {
      assert.ok(clientHtml.includes(copyText), `Client GalleryPage must include "${copyText}"`);
    }

    for (const url of ['/gallery', '/lookbook']) {
      const { req, res, resState } = createMockHttp(url);
      await renderHandler(req, res);

      assert.equal(resState.statusCode, 200);
      assert.match(
        resState.body,
        /<title>Gallery — Styling concepts \| Sanelow Merchant Store<\/title>/
      );
      assert.ok(resState.body.includes(GALLERY_COPY.heading));
      assert.ok(resState.body.includes(GALLERY_COPY.subtitle));
      assert.ok(resState.body.includes(GALLERY_COPY.discreetNote));
      assert.doesNotMatch(resState.body, /The Sanelow Gallery/i);
      assert.doesNotMatch(resState.body, /AI-generated styling mockups/i);
      assert.doesNotMatch(resState.body, /not customer photographs/i);
      assert.match(
        resState.body,
        /href="\/products\/hoodie-colorful-graffiti-piano-key-graphic-pullover"/
      );
      assert.match(
        resState.body,
        /href="\/products\/embroidered-lion-heart-joggers-patriotic-lion-graphic-sweatpants"/
      );
      assert.match(
        resState.body,
        /href="\/products\/colorful-handprint-quarter-zip-pullover"/
      );
      assert.match(
        resState.body,
        /href="\/products\/retro-accordion-music-long-sleeve-tee"/
      );
    }
  });

  test('7. Static asset mapping uses explicit imports without runtime import.meta.glob or unhashed fallbacks, and fails loudly on missing entries', () => {
    const assetsSource = fs.readFileSync(
      path.join(process.cwd(), 'src', 'data', 'gallery-assets.ts'),
      'utf-8'
    );
    assert.equal(
      assetsSource.includes('import.meta.glob'),
      false,
      'gallery-assets.ts must not depend on import.meta.glob'
    );
    assert.equal(
      /\/assets\/\$\{/.test(assetsSource),
      false,
      'gallery-assets.ts must not contain fabricated /assets/<filename> fallbacks'
    );

    assert.deepEqual(getMissingGalleryAssets(), []);
    assert.equal(Object.keys(GALLERY_ASSET_URLS).length, 23);

    for (const item of GALLERY_ITEMS) {
      const resolved = getGalleryAssetUrl(item);
      assert.ok(resolved.length > 0);
    }

    assert.throws(
      () => getGalleryAssetUrl('gallery_look_99_missing_grid.webp'),
      /Missing Gallery asset mapping/
    );
    assert.throws(
      () => getGalleryAssetUrl(GALLERY_ITEMS[0], {}),
      /Missing Gallery asset mapping/
    );

    const partialMap = { ...GALLERY_ASSET_URLS };
    delete partialMap[GALLERY_ITEMS[0].derivativeFilename];
    assert.deepEqual(getMissingGalleryAssets(partialMap), [GALLERY_ITEMS[0].derivativeFilename]);
    assert.equal(getMissingGalleryAssets({}).length, 23);
  });

  test('8. Production-built Gallery bundle resolves all 23 revised images to emitted hashed files in dist/assets', () => {
    const distDir = path.join(process.cwd(), 'dist');
    const distIndexPath = path.join(distDir, 'index.html');
    assert.equal(
      fs.existsSync(distIndexPath),
      true,
      'Production build output dist/index.html must exist; run npm run build first'
    );

    const distHtml = fs.readFileSync(distIndexPath, 'utf-8');
    const scriptMatch = distHtml.match(/<script type="module"[^>]+src="(\/assets\/[^"]+\.js)"/);
    assert.ok(scriptMatch, 'dist/index.html must reference an emitted module script in /assets/');

    const entryJsPath = path.join(distDir, scriptMatch[1].replace(/^\//, ''));
    assert.equal(fs.existsSync(entryJsPath), true, `Missing built entry bundle ${entryJsPath}`);
    const bundleCode = fs.readFileSync(entryJsPath, 'utf-8');

    assert.equal(
      bundleCode.includes('import.meta.glob'),
      false,
      'Built production bundle must not contain runtime import.meta.glob references'
    );
    assert.ok(
      bundleCode.includes('Missing Gallery asset mapping'),
      'Built production bundle must include strict missing-mapping error check'
    );

    const mapMatch = bundleCode.match(
      /\{\s*["']gallery_look_01_rev_1796835628827_grid\.webp["']\s*:\s*[^}]+\}/
    );
    assert.ok(
      mapMatch,
      'Built production bundle must contain compiled filename-to-URL map for revised Gallery assets'
    );

    const resolvedVarValues = new Map<string, string>();
    const varDeclRegex = /(?:^|[^A-Za-z0-9_$])([A-Za-z_$][\w$]*)\s*=\s*["'](\/assets\/gallery_look_[^"']+\.webp)["']/g;
    for (const m of bundleCode.matchAll(varDeclRegex)) {
      resolvedVarValues.set(m[1], m[2]);
    }

    const entryRegex = /["'](gallery_look_[^"']+\.webp)["']\s*:\s*(?:["']([^"']+)["']|([A-Za-z_$][\w$]*))/g;
    const builtMap: Record<string, string> = {};
    for (const m of mapMatch[0].matchAll(entryRegex)) {
      const key = m[1];
      const literalUrl = m[2];
      const ident = m[3];
      const resolved = literalUrl || (ident ? resolvedVarValues.get(ident) : undefined);
      if (resolved) {
        builtMap[key] = resolved;
      }
    }

    assert.equal(
      Object.keys(builtMap).length,
      23,
      `Expected 23 resolved entries in built Gallery asset map, got ${Object.keys(builtMap).length}`
    );

    const seenResolvedUrls = new Set<string>();
    for (const item of GALLERY_ITEMS) {
      const resolvedUrl = builtMap[item.derivativeFilename];
      assert.ok(
        resolvedUrl,
        `Production Gallery asset map missing resolved URL for ${item.derivativeFilename}`
      );
      const expectedPrefix = `/assets/${item.derivativeFilename.replace(/\.webp$/, '')}-`;
      assert.ok(
        resolvedUrl.startsWith(expectedPrefix) && resolvedUrl.endsWith('.webp'),
        `Production Gallery resolved "${resolvedUrl}" for ${item.derivativeFilename}, expected hashed /assets/ path`
      );
      assert.notEqual(
        resolvedUrl,
        `/assets/${item.derivativeFilename}`,
        'Resolved production URL must not fall back to unhashed /assets/<filename>'
      );
      const emittedFilePath = path.join(distDir, resolvedUrl.replace(/^\//, ''));
      assert.equal(
        fs.existsSync(emittedFilePath),
        true,
        `Emitted production file missing on disk for resolved URL ${resolvedUrl}`
      );
      assert.ok(fs.statSync(emittedFilePath).size > 0);
      seenResolvedUrls.add(resolvedUrl);
    }

    assert.equal(seenResolvedUrls.size, 23, 'All 23 production Gallery image URLs must be distinct');
  });

  test('9. Emitted server JavaScript resolves shared Gallery data under Node ESM without tsx or browser asset imports', async () => {
    const serverDataSource = fs.readFileSync(
      path.join(process.cwd(), 'api', '_gallery-data.ts'),
      'utf-8'
    );
    const renderSource = fs.readFileSync(
      path.join(process.cwd(), 'api', 'render.ts'),
      'utf-8'
    );
    const clientBridgeSource = fs.readFileSync(
      path.join(process.cwd(), 'src', 'data', 'gallery-data.ts'),
      'utf-8'
    );

    assert.equal(
      /\b(?:import|export)\b[^;\n]*(?:gallery-assets|\.(?:webp|jpg|jpeg|png))|import\.meta\.glob|\b(?:window|document)\./.test(
        serverDataSource
      ),
      false,
      'Server data module api/_gallery-data.ts must remain free of browser-only asset/DOM imports'
    );
    assert.match(
      renderSource,
      /from ['"]\.\/_gallery-data\.js['"]/,
      'api/render.ts must import ./_gallery-data.js with an explicit .js ESM extension'
    );
    assert.equal(
      /\.\.\/src\//.test(renderSource),
      false,
      'api/render.ts must not depend on cross-directory ../src/ imports at serverless runtime'
    );
    assert.match(
      clientBridgeSource,
      /from ['"]\.\.\/\.\.\/api\/_gallery-data\.js['"]/,
      'src/data/gallery-data.ts must re-export from api/_gallery-data.js as single source of truth'
    );

    const esbuild = await import('esbuild');
    const tscBin = path.join(process.cwd(), 'node_modules', 'typescript', 'bin', 'tsc');
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'sanelow-api-esm-'));

    try {
      // 1. Emit via TypeScript (per-file ESM compilation, matching non-bundled server build)
      const tscOutDir = path.join(tmpBase, 'tsc-out');
      fs.mkdirSync(tscOutDir, { recursive: true });
      execFileSync(
        process.execPath,
        [
          tscBin,
          path.join(process.cwd(), 'api', 'render.ts'),
          '--target',
          'ES2022',
          '--module',
          'ESNext',
          '--moduleResolution',
          'bundler',
          '--esModuleInterop',
          '--skipLibCheck',
          '--noEmit',
          'false',
          '--outDir',
          tscOutDir,
        ],
        { stdio: 'pipe' }
      );
      fs.writeFileSync(path.join(tscOutDir, 'package.json'), JSON.stringify({ type: 'module' }));

      const tscRenderJs = path.join(tscOutDir, 'render.js');
      const tscDataJs = path.join(tscOutDir, '_gallery-data.js');
      const tscMoneyJs = path.join(tscOutDir, '_money.js');
      assert.equal(fs.existsSync(tscRenderJs), true, 'tsc must emit render.js');
      assert.equal(fs.existsSync(tscDataJs), true, 'tsc must emit sibling _gallery-data.js');
      assert.equal(fs.existsSync(tscMoneyJs), true, 'tsc must emit sibling _money.js');

      const emittedTscRender = fs.readFileSync(tscRenderJs, 'utf-8');
      assert.match(emittedTscRender, /from ['"]\.\/_gallery-data\.js['"]/);
      assert.match(emittedTscRender, /from ['"]\.\/_money\.js['"]/);
      assert.equal(/src\/data\/gallery-data/.test(emittedTscRender), false);

      // 2. Emit unbundled ESM via esbuild into an isolated tree with NO src/ directory
      const esbuildOutDir = path.join(tmpBase, 'esbuild-out');
      const esbuildApiDir = path.join(esbuildOutDir, 'api');
      fs.mkdirSync(esbuildApiDir, { recursive: true });
      fs.writeFileSync(path.join(esbuildOutDir, 'package.json'), JSON.stringify({ type: 'module' }));
      await esbuild.build({
        entryPoints: [
          path.join(process.cwd(), 'api', 'render.ts'),
          path.join(process.cwd(), 'api', '_gallery-data.ts'),
          path.join(process.cwd(), 'api', '_money.ts'),
        ],
        outdir: esbuildApiDir,
        bundle: false,
        format: 'esm',
        platform: 'node',
        target: 'node22',
      });

      const esbuildRenderJs = path.join(esbuildApiDir, 'render.js');
      assert.equal(fs.existsSync(esbuildRenderJs), true);
      assert.equal(fs.existsSync(path.join(esbuildApiDir, '_gallery-data.js')), true);
      assert.equal(fs.existsSync(path.join(esbuildApiDir, '_money.js')), true);

      // 3. Execute BOTH emitted render.js artifacts under plain Node.js ESM (no tsx, no loaders)
      for (const renderEntry of [tscRenderJs, esbuildRenderJs]) {
        const resultJson = execFileSync(
          process.execPath,
          [
            '--input-type=module',
            '-e',
            `
              import handler from ${JSON.stringify(renderEntry)};
              async function invoke(url) {
                const state = { statusCode: 200, headers: {}, body: '' };
                const req = { method: 'GET', url, headers: { host: 'shop.sanelowmusiclabel.co.za' } };
                const res = {
                  get statusCode() { return state.statusCode; },
                  set statusCode(c) { state.statusCode = c; },
                  setHeader(k, v) { state.headers[k.toLowerCase()] = v; },
                  end(c) { if (c) state.body += c; }
                };
                await handler(req, res);
                return state;
              }
              const gallery = await invoke('/gallery');
              const lookbook = await invoke('/lookbook');
              console.log(JSON.stringify({
                galleryStatus: gallery.statusCode,
                lookbookStatus: lookbook.statusCode,
                hasHeading: gallery.body.includes('Styling concepts'),
                hasSubHeading: gallery.body.includes('Music-inspired merchandise, styled your way.'),
                productLinkCount: (gallery.body.match(/href="\\/products\\//g) || []).length,
                lookbookLinkCount: (lookbook.body.match(/href="\\/products\\//g) || []).length,
              }));
            `,
          ],
          { cwd: path.dirname(renderEntry), encoding: 'utf-8' }
        );

        const parsed = JSON.parse(resultJson.trim());
        assert.equal(parsed.galleryStatus, 200);
        assert.equal(parsed.lookbookStatus, 200);
        assert.equal(parsed.hasHeading, true);
        assert.equal(parsed.hasSubHeading, true);
        assert.equal(parsed.productLinkCount, 47);
        assert.equal(parsed.lookbookLinkCount, 47);
      }
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});
