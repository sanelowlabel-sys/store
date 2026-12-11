// Shared Gallery copy/data lives in api/_gallery-data.ts so both Vercel/Node ESM
// serverless endpoints and the Vite SPA consume a single source of truth without
// mixing browser-only asset imports into server builds.
export type {
  GalleryCopyConfig,
  GalleryExclusionEntry,
  GalleryCategory,
  GalleryCompositionType,
  GalleryGarmentRole,
  GalleryGarmentReference,
  GalleryItem,
  GalleryReviewManifestEntry,
} from '../../api/_gallery-data.js';
export {
  GALLERY_COPY,
  GALLERY_EXCLUDED_LOOKS,
  GALLERY_ITEMS,
  GALLERY_REVIEW_MANIFEST,
} from '../../api/_gallery-data.js';
