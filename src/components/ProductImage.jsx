import { useState } from 'react';
import { Package } from 'lucide-react';
import { resolveProductImageSources } from '../lib/image';

/**
 * Shared product image renderer with no-referrer hotlink protection, resized
 * Google Drive fallback for legacy records, and crisp Package icon fallback.
 */
export function ProductImage({
  src,
  alt = '',
  width,
  height,
  loading = 'lazy',
  decoding = 'async',
  maxWidth = 600,
  className = 'h-full w-full object-contain',
  fallbackClassName = 'flex h-full w-full items-center justify-center text-text-3',
  iconClassName = 'h-5 w-5',
}) {
  const { primaryUrl, fallbackUrl } = resolveProductImageSources(src, {
    maxWidth,
  });
  const baseKey = primaryUrl;
  const [errorState, setErrorState] = useState({ src: '', stage: 0 });

  const stage = errorState.src === baseKey ? errorState.stage : 0;
  let activeUrl = '';
  if (stage === 0) {
    activeUrl = primaryUrl;
  } else if (stage === 1 && fallbackUrl && fallbackUrl !== primaryUrl) {
    activeUrl = fallbackUrl;
  }

  if (!activeUrl) {
    return (
      <div className={fallbackClassName}>
        <Package className={iconClassName} aria-hidden="true" />
      </div>
    );
  }

  return (
    <img
      src={activeUrl}
      alt={alt}
      width={width}
      height={height}
      loading={loading}
      decoding={decoding}
      referrerPolicy="no-referrer"
      onError={() => {
        setErrorState({ src: baseKey, stage: stage + 1 });
      }}
      className={className}
    />
  );
}

export default ProductImage;
