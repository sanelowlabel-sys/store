import React from 'react';
import { ArrowLeft, ArrowUpRight, Camera } from 'lucide-react';
import {
  GALLERY_COPY,
  GALLERY_ITEMS,
  type GalleryItem,
} from '../data/gallery-data';
import { getGalleryAssetUrl } from '../data/gallery-assets';

interface GalleryPageProps {
  onNavigateHome: () => void;
  onNavigateProduct: (handle: string) => void;
  items?: GalleryItem[];
}

export const GalleryPage: React.FC<GalleryPageProps> = ({
  onNavigateHome,
  onNavigateProduct,
  items = GALLERY_ITEMS,
}) => {
  return (
    <div className="min-h-screen bg-[#fafaf9] text-[#0f172a]">
      {/* Header Section */}
      <header className="bg-white border-b border-[#e2e8f0] py-10 sm:py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          {/* Breadcrumb Navigation */}
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-xs font-mono text-[#64748b] mb-4"
          >
            <a
              href="/"
              onClick={(e) => {
                if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                  e.preventDefault();
                  onNavigateHome();
                }
              }}
              className="hover:text-red-600 transition-colors cursor-pointer inline-flex items-center gap-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 rounded px-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sanelow Store</span>
            </a>
            <span aria-hidden="true">/</span>
            <span className="text-[#0f172a] font-semibold" aria-current="page">
              Gallery
            </span>
          </nav>

          <div className="max-w-2xl space-y-2.5">
            <h1 className="text-3xl sm:text-5xl font-heading font-extrabold text-[#0f172a] tracking-tight leading-tight">
              {GALLERY_COPY.heading}
            </h1>
            <p className="text-base sm:text-lg text-[#0f172a]/80 font-sans leading-relaxed">
              {GALLERY_COPY.subtitle}
            </p>
            <p className="text-xs text-[#64748b] font-sans leading-relaxed pt-0.5">
              {GALLERY_COPY.discreetNote}
            </p>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      {items.length === 0 ? (
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="rounded-3xl bg-white border border-[#e2e8f0] p-8 sm:p-14 text-center max-w-xl mx-auto shadow-xs space-y-5">
            <div className="w-14 h-14 rounded-2xl bg-[#f8fafc] border border-[#e2e8f0] flex items-center justify-center mx-auto text-[#64748b]">
              <Camera className="w-7 h-7 stroke-[1.5]" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-heading font-extrabold text-[#0f172a] tracking-tight">
                Gallery Coming Soon
              </h2>
              <p className="text-sm text-[#64748b] leading-relaxed max-w-md mx-auto font-sans">
                Styling concepts will appear here once entries are added.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onNavigateHome}
                className="px-6 py-2.5 rounded-xl bg-red-600 hover:bg-[#b91c1c] text-white text-xs font-semibold uppercase tracking-wider transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                Browse Storefront
              </button>
            </div>
          </div>
        </main>
      ) : (
        <main
          id="gallery-grid"
          aria-label="Styling concepts gallery"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 items-start">
            {items.map((item, idx) => {
              const imageSrc = getGalleryAssetUrl(item);

              return (
                <article
                  key={item.id}
                  data-look-id={item.id}
                  data-composition={item.compositionType}
                  className="flex flex-col bg-white rounded-2xl border border-[#e2e8f0] overflow-hidden shadow-xs hover:shadow-md transition-shadow duration-200"
                >
                  <div className="w-full bg-[#f8fafc] overflow-hidden">
                    <img
                      src={imageSrc}
                      alt={item.altText}
                      width={item.width}
                      height={item.height}
                      loading={idx < 3 ? 'eager' : 'lazy'}
                      decoding="async"
                      className="w-full h-auto block object-contain"
                    />
                  </div>

                  <div className="p-4 sm:p-5 flex flex-col gap-3 border-t border-[#e2e8f0]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono uppercase tracking-wider text-[#64748b]">
                        {item.title}
                      </span>
                      <span className="text-[11px] font-mono text-[#64748b]">
                        Styled together
                      </span>
                    </div>

                    <ul
                      className="space-y-2"
                      aria-label={`Featured garments in ${item.title}`}
                    >
                      {item.garments.map((garment) => (
                        <li key={`${item.id}-${garment.role}-${garment.handle}`}>
                          <a
                            href={`/products/${garment.handle}`}
                            onClick={(e) => {
                              if (
                                !e.metaKey &&
                                !e.ctrlKey &&
                                !e.shiftKey &&
                                !e.altKey
                              ) {
                                e.preventDefault();
                                onNavigateProduct(garment.handle);
                              }
                            }}
                            aria-label={`View ${garment.roleLabel}: ${garment.title} (${garment.colourway})`}
                            className="group flex items-start justify-between gap-2.5 rounded-xl border border-[#e2e8f0] bg-[#fafaf9] px-3 py-2 hover:border-[#0f172a] hover:bg-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
                          >
                            <div className="min-w-0">
                              <span className="block text-[10px] font-mono uppercase tracking-wider text-[#64748b]">
                                {garment.roleLabel} · {garment.colourway}
                              </span>
                              <span className="block text-xs font-heading font-bold text-[#0f172a] group-hover:text-red-600 leading-snug line-clamp-2 mt-0.5 transition-colors">
                                {garment.title}
                              </span>
                            </div>
                            <ArrowUpRight
                              className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#64748b] group-hover:text-red-600 transition-colors"
                              aria-hidden="true"
                            />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>
        </main>
      )}
    </div>
  );
};
