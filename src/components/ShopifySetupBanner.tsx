import React from 'react';
import { AlertCircle } from 'lucide-react';

interface ShopifySetupBannerProps {
  storeDomain: string;
  isConfigured: boolean;
  errorMessage?: string;
  onRetry: () => void;
  isRefreshing: boolean;
}

export const ShopifySetupBanner: React.FC<ShopifySetupBannerProps> = ({
  isConfigured,
  errorMessage,
  onRetry,
  isRefreshing,
}) => {
  // If already configured and working, show nothing
  if (isConfigured && !errorMessage) {
    return null;
  }

  return (
    <div
      role="status"
      aria-label="Catalogue availability notice"
      className="w-full bg-[#0f172a] border-b border-slate-800 text-white py-3 px-4 sm:px-6 font-sans"
    >
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-red-600/20 border border-red-500/40 flex items-center justify-center text-red-400 shrink-0">
              <AlertCircle className="w-4 h-4" />
            </div>
            <p className="text-xs text-slate-200 font-medium">
              Products are temporarily unavailable. Please try again.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRetry}
              disabled={isRefreshing}
              className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-[#b91c1c] text-white text-xs font-mono font-bold transition-all disabled:opacity-50 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 motion-reduce:transition-none"
            >
              {isRefreshing ? 'Retrying...' : 'Retry'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
