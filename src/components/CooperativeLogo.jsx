import { useState } from 'react';
import {
  DEFAULT_COOPERATIVE_LOGO_SRC,
  formatCooperativeLogoLabel,
  splitCooperativeLogoLines,
} from '../lib/cooperativeLogo';
import { getVillageInitials } from '../lib/recentVillages';

const CONTAINER_SIZE_CLASSES = {
  sm: 'w-[76px] rounded-lg',
  md: 'w-20 rounded-xl md:w-28',
  lg: 'w-32 rounded-xl sm:w-36',
};

const BAND_PADDING_CLASSES = {
  sm: 'px-1 pb-1 pt-0.5',
  md: 'px-1 pb-1 pt-0.5 md:px-1.5 md:pb-1.5',
  lg: 'px-2 pb-2 pt-0.5',
};

const TEXT_SIZE_TABLE = {
  sm: {
    singleShort: 'text-[7.5px] leading-tight',
    singleLong: 'text-[6.5px] leading-tight tracking-tight',
    multiShort: 'text-[6.5px] leading-[1.1]',
    multiLong: 'text-[5.5px] leading-[1.1] tracking-tight',
  },
  md: {
    singleShort: 'text-[7.5px] leading-tight md:text-[10.5px]',
    singleLong: 'text-[6.5px] leading-tight tracking-tight md:text-[9px]',
    multiShort: 'text-[6.5px] leading-[1.1] md:text-[9px]',
    multiLong: 'text-[5.5px] leading-[1.1] tracking-tight md:text-[8px]',
  },
  lg: {
    singleShort: 'text-[12px] leading-tight sm:text-[13px]',
    singleLong: 'text-[10.5px] leading-tight tracking-tight sm:text-[12px]',
    multiShort: 'text-[10px] leading-[1.15] sm:text-[11px]',
    multiLong: 'text-[9px] leading-[1.15] tracking-tight sm:text-[10px]',
  },
};

function getTextSizeClass(size, lines) {
  const table = TEXT_SIZE_TABLE[size] || TEXT_SIZE_TABLE.md;
  const maxLineLen = Math.max(...lines.map((line) => line.length));
  if (lines.length <= 1) {
    return maxLineLen > 13 ? table.singleLong : table.singleShort;
  }
  return maxLineLen > 14 ? table.multiLong : table.multiShort;
}

/**
 * Renders the uniform KDKMP emblem paired with the cooperative's village or
 * kelurahan name directly beneath the emblem bar.
 */
export function CooperativeLogo({
  village,
  size = 'md',
  loading,
  className = '',
}) {
  const [imgError, setImgError] = useState(false);

  const label = formatCooperativeLogoLabel(village);
  const lines = splitCooperativeLogoLines(label, size === 'sm' ? 14 : 16);
  const initials = getVillageInitials(village);
  const sizeClass = CONTAINER_SIZE_CLASSES[size] || CONTAINER_SIZE_CLASSES.md;
  const bandPaddingClass = BAND_PADDING_CLASSES[size] || BAND_PADDING_CLASSES.md;
  const textSizeClass =
    lines.length > 0 ? getTextSizeClass(size, lines) : '';
  const altText = `Logo ${village?.business_name || label || 'KDKMP'}`;

  return (
    <div
      className={`flex shrink-0 flex-col items-center justify-center overflow-hidden border border-border ${
        imgError
          ? 'aspect-[4/3] bg-primary-50 text-sm font-bold text-primary-700'
          : 'bg-white'
      } ${sizeClass} ${className}`.trim()}
    >
      {!imgError ? (
        <>
          <div className="w-full overflow-hidden">
            <img
              src={DEFAULT_COOPERATIVE_LOGO_SRC}
              alt={altText}
              width="800"
              height="607"
              loading={loading}
              decoding="async"
              onError={() => setImgError(true)}
              className="-mb-[14%] -mt-[5%] block h-auto w-full select-none"
            />
          </div>
          {lines.length > 0 && (
            <div
              aria-hidden="true"
              className={`flex w-full flex-col items-center justify-center text-center font-extrabold uppercase text-text ${bandPaddingClass}`}
            >
              {lines.map((line, index) => (
                <span
                  key={`${index}-${line}`}
                  className={`block max-w-full truncate ${textSizeClass}`}
                >
                  {line}
                </span>
              ))}
            </div>
          )}
        </>
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}

export default CooperativeLogo;
