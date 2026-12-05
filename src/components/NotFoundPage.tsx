import React from 'react';
import { ArrowLeft } from 'lucide-react';

export interface NotFoundPageProps {
  onReturnToStorefront: () => void;
  title?: string;
  description?: string;
  badgeText?: string;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  onReturnToStorefront,
  title = 'Page Not Found',
  description = 'The page requested does not exist on the Sanelow Merchant Store or may have moved.',
  badgeText = '404 — Not Found',
}) => {
  return (
    <main
      className="flex-1 w-full min-w-0 flex items-center justify-center py-24 px-4"
      aria-labelledby="page-not-found-heading"
    >
      <section className="max-w-md w-full text-center space-y-5">
        <span className="inline-block px-3 py-1 bg-red-50 text-red-600 font-mono text-xs font-bold rounded-lg border border-red-200">
          {badgeText}
        </span>
        <h1
          id="page-not-found-heading"
          className="text-2xl sm:text-3xl font-heading font-extrabold text-[#0f172a] tracking-tight"
        >
          {title}
        </h1>
        <p className="text-sm text-[#64748b] leading-relaxed">
          {description}
        </p>
        <div className="pt-2">
          <button
            type="button"
            onClick={onReturnToStorefront}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0f172a] text-white text-xs font-semibold tracking-wider uppercase hover:bg-slate-800 transition-colors cursor-pointer shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Return to Storefront</span>
          </button>
        </div>
      </section>
    </main>
  );
};
