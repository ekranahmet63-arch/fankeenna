import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Film as FilmIcon, ImagePlus } from 'lucide-react';
import {
  normalizePublicPosterUrl,
  SHORT_POSTER_PLACEHOLDER,
} from '../../types/festival';

interface ReliablePosterImageProps {
  src?: string | null;
  alt: string;
  title?: string;
  subtitle?: string;
  emptyText?: string;
  errorText?: string;
  loading?: 'eager' | 'lazy';
  compact?: boolean;
  showAdminEmptyState?: boolean;
  onImageError?: (badSrc: string) => void;
  className?: string;
}

function buildPosterCandidates(rawSrc?: string | null): string[] {
  const normalized = normalizePublicPosterUrl(rawSrc);
  if (
    !normalized ||
    normalized === SHORT_POSTER_PLACEHOLDER ||
    (!/^https:\/\//i.test(normalized) && !/^\/assets\/[a-zA-Z0-9_./-]+$/i.test(normalized))
  ) {
    return [];
  }

  const candidates = [normalized];
  const driveThumbMatch = /^https:\/\/lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i.exec(
    normalized
  );
  if (driveThumbMatch) {
    candidates.push(`https://drive.google.com/thumbnail?id=${driveThumbMatch[1]}&sz=w1000`);
  }
  return candidates;
}

export const ReliablePosterImage: React.FC<ReliablePosterImageProps> = React.memo(({
  src,
  alt,
  title,
  subtitle,
  emptyText = 'Poster coming soon',
  errorText,
  loading = 'eager',
  compact = false,
  showAdminEmptyState = false,
  onImageError,
  className = 'w-full h-full object-contain',
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const candidates = useMemo(() => buildPosterCandidates(src), [src]);
  const [candidateIndex, setCandidateIndex] = useState(0);

  const activeSrc = candidates[candidateIndex] || '';
  const hasLoadableUrl = Boolean(activeSrc);

  const [status, setStatus] = useState<'loading' | 'loaded' | 'error'>(() =>
    hasLoadableUrl ? 'loading' : 'error'
  );

  useEffect(() => {
    setCandidateIndex(0);
    setStatus(candidates.length > 0 ? 'loading' : 'error');
  }, [candidates]);

  useEffect(() => {
    if (!hasLoadableUrl) {
      setStatus('error');
      return;
    }

    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete) {
      if (imgEl.naturalWidth > 0) {
        setStatus('loaded');
      } else if (candidateIndex + 1 < candidates.length) {
        setCandidateIndex((i) => i + 1);
        setStatus('loading');
      } else {
        setStatus('error');
      }
      return;
    }

    setStatus('loading');
  }, [hasLoadableUrl, activeSrc, candidateIndex, candidates.length]);

  const handleLoad = () => {
    const imgEl = imgRef.current;
    if (imgEl && imgEl.naturalWidth === 0) {
      if (candidateIndex + 1 < candidates.length) {
        setCandidateIndex((i) => i + 1);
        setStatus('loading');
        return;
      }
      setStatus('error');
      onImageError?.(candidates[0] || activeSrc);
      return;
    }
    setStatus('loaded');
  };

  const handleError = () => {
    if (candidateIndex + 1 < candidates.length) {
      setCandidateIndex((i) => i + 1);
      setStatus('loading');
      return;
    }
    setStatus('error');
    if (candidates[0]) {
      onImageError?.(candidates[0]);
    }
  };

  const showErrorDetails = Boolean(errorText && candidates.length > 0 && status === 'error');

  return (
    <div className="relative w-full h-full flex items-center justify-center overflow-hidden rounded-xl bg-[#F3EBD8]">
      {/* Base styled fallback card: visible when URL missing, while loading on mobile, or on load failure */}
      {status !== 'loaded' && (
        <div
          className={`w-full h-full flex flex-col items-center justify-center text-center ${
            compact ? 'p-1.5' : 'p-5 sm:p-6'
          }`}
        >
          {compact ? (
            <FilmIcon className="w-5 h-5 text-neutral-500" aria-label={title || alt} />
          ) : showErrorDetails ? (
            <>
              <AlertCircle className="w-8 h-8 mx-auto mb-2 text-red-500" />
              <p className="font-display font-bold text-sm text-neutral-950 line-clamp-2">
                {title || alt || 'Film Poster'}
              </p>
              <p className="text-[11px] text-red-700 font-medium mt-1">{errorText}</p>
            </>
          ) : showAdminEmptyState && candidates.length === 0 ? (
            <>
              <ImagePlus className="w-8 h-8 mx-auto mb-2 text-neutral-400" />
              <p className="text-xs text-neutral-500">{emptyText}</p>
            </>
          ) : (
            <>
              <div className="w-12 h-12 rounded-2xl bg-[#EAE0CA] border border-[#DFD2B7] flex items-center justify-center mb-3">
                <FilmIcon className="w-6 h-6 text-neutral-700" />
              </div>
              <p className="font-display font-bold text-neutral-950 text-base sm:text-lg leading-snug line-clamp-3">
                {title || alt}
              </p>
              {subtitle && (
                <p className="text-xs sm:text-sm font-semibold text-neutral-700 mt-1">
                  {subtitle}
                </p>
              )}
              <div className="mt-3 flex items-center gap-1" aria-hidden="true">
                <span className="h-1 w-4 rounded-full bg-orange-500" />
                <span className="h-1 w-3 rounded-full bg-red-600" />
                <span className="h-1 w-3 rounded-full bg-yellow-500" />
                <span className="h-1 w-4 rounded-full bg-green-600" />
              </div>
            </>
          )}
        </div>
      )}

      {hasLoadableUrl && status !== 'error' && (
        <img
          key={activeSrc}
          ref={imgRef}
          src={activeSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onLoad={handleLoad}
          onError={handleError}
          className={`${className} transition-opacity duration-200 ${
            status === 'loaded' ? 'opacity-100' : 'opacity-0 absolute inset-0 pointer-events-none'
          }`}
        />
      )}
    </div>
  );
});
