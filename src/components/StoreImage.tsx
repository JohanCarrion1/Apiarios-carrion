import { useEffect, useState } from 'react';
import { normalizeProductImageUrl } from '../lib/cloudinary';

interface StoreImageProps {
  src: string;
  alt: string;
  emoji: string;
  className?: string;
  imgClassName?: string;
}

export default function StoreImage({ src, alt, emoji, className = '', imgClassName = '' }: StoreImageProps) {
  const [failed, setFailed] = useState(false);
  const optimized = normalizeProductImageUrl(src);
  const showImage = Boolean(optimized) && !failed;

  useEffect(() => {
    setFailed(false);
  }, [optimized]);

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-pane3 via-pane2 to-ink ${className}`}
    >
      {showImage && (
        <img
          src={optimized}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className={`h-full w-full object-cover object-center ${imgClassName}`}
        />
      )}
      {!showImage && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="select-none" style={{ fontSize: 'clamp(1.75rem, 6vw, 3rem)' }}>
            {emoji}
          </span>
        </div>
      )}
    </div>
  );
}