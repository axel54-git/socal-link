import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { getCategoryAccent, getSafeImageSrc } from '../utils';

interface ImageWithFallbackProps {
  src: string;
  alt: string;
  className?: string;
  category?: string;
  fallbackLabel?: string;
  variant?: 'thumb' | 'avatar' | 'banner';
}

export function ImageWithFallback({
  src,
  alt,
  className = '',
  category = '',
  fallbackLabel,
  variant = 'thumb',
}: ImageWithFallbackProps) {
  const safeSrc = getSafeImageSrc(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [safeSrc]);

  if (!safeSrc || failed) {
    const accent = getCategoryAccent(category);
    if (variant === 'banner') {
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#2a205c] via-[#3c3078] to-[#564893] ${className}`}
          aria-label={alt}
        >
          <BookOpen className="h-9 w-9 text-[#ece9f6]/55" strokeWidth={1.5} />
        </div>
      );
    }

    if (variant === 'avatar') {
      return (
        <div
          className={`flex items-center justify-center bg-white text-[#191147] ${className}`}
          aria-label={alt}
        >
          <BookOpen className="h-12 w-12" strokeWidth={1.6} />
        </div>
      );
    }

    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br ${accent.bg} px-2 text-center ${className}`}
        aria-label={alt}
      >
        <BookOpen className="h-6 w-6 opacity-80" style={{ color: accent.ink }} strokeWidth={1.6} />
        <span
          className="mt-1 text-[11px] font-semibold leading-tight"
          style={{ color: accent.ink }}
        >
          {fallbackLabel || accent.label}
        </span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
