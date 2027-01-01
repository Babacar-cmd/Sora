import type { ReactNode } from 'react';

interface PortraitFrameProps {
  children: ReactNode;
  variant?: 'lock' | 'welcome' | 'card' | 'lightbox';
  className?: string;
}

/**
 * Architectural brushed-gold double-fillet portrait frame.
 * Works cleanly in both light and dark modes with zero box-shadow and
 * zero visual obstruction over the subjects' faces.
 */
export function PortraitFrame({
  children,
  variant = 'lock',
  className = '',
}: PortraitFrameProps) {
  const isCompact = variant === 'card';
  const radiusOuter = isCompact ? 'rounded-[20px]' : 'rounded-[26px]';
  const radiusInner = isCompact ? 'rounded-[15px]' : 'rounded-[20px]';
  const insetClass = isCompact ? 'inset-[5px]' : 'inset-[7px]';
  const cornerSize = isCompact ? 'w-5 h-5' : 'w-7 h-7 sm:w-8 sm:h-8';
  const cornerOffset = isCompact ? '2px' : '3px';
  const stagePad =
    variant === 'card'
      ? 'p-[9px] pb-[5px]'
      : variant === 'lightbox'
      ? 'p-[12px] sm:p-[14px] pb-[7px]'
      : 'px-[11px] sm:px-[14px] pt-[12px] sm:pt-[15px] pb-[7px]';

  return (
    <div
      className={`relative ${radiusOuter} border border-[#B88242]/70 dark:border-[#D4A364]/75 bg-[linear-gradient(155deg,rgba(255,252,245,0.92)_0%,rgba(243,237,225,0.78)_52%,rgba(235,227,212,0.88)_100%)] dark:bg-[linear-gradient(155deg,rgba(24,30,36,0.94)_0%,rgba(14,19,24,0.96)_55%,rgba(20,24,29,0.94)_100%)] ${className}`}
    >
      {/* Subtle inner luminous studio halo behind transparent cutout (never over faces) */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute ${insetClass} ${radiusInner} bg-[radial-gradient(ellipse_at_50%_42%,rgba(212,163,100,0.16)_0%,rgba(15,118,110,0.06)_52%,rgba(0,0,0,0)_82%)] dark:bg-[radial-gradient(ellipse_at_50%_42%,rgba(212,163,100,0.16)_0%,rgba(45,212,191,0.07)_54%,rgba(0,0,0,0)_84%)]`}
      />

      {/* Second inner double-fillet hairline border */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute ${insetClass} ${radiusInner} border border-[#B88242]/38 dark:border-[#F3D59B]/35`}
      />

      {/* Top & bottom delicate centered finial lozenges */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 border border-[#B88242] dark:border-[#F3D59B] bg-[#F8F7F4] dark:bg-[#0E1113] z-20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-1/2 w-2 h-2 rotate-45 border border-[#B88242] dark:border-[#F3D59B] bg-[#F8F7F4] dark:bg-[#0E1113] z-20"
      />

      {/* Left & right centered micro-accents on non-card frames */}
      {!isCompact && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#B88242] dark:bg-[#F3D59B] z-20"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute right-0 top-1/2 translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rotate-45 bg-[#B88242] dark:bg-[#F3D59B] z-20"
          />
        </>
      )}

      {/* Four sculpted double-line gold corner ornaments */}
      <CornerOrnament
        position="top-left"
        className={cornerSize}
        offset={cornerOffset}
      />
      <CornerOrnament
        position="top-right"
        className={cornerSize}
        offset={cornerOffset}
      />
      <CornerOrnament
        position="bottom-left"
        className={cornerSize}
        offset={cornerOffset}
      />
      <CornerOrnament
        position="bottom-right"
        className={cornerSize}
        offset={cornerOffset}
      />

      {/* Inner clipped portrait canvas */}
      <div className={`relative z-10 w-full h-full ${stagePad}`}>
        <div
          className={`relative w-full h-full ${
            isCompact ? 'rounded-[12px]' : 'rounded-[16px]'
          } overflow-hidden`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

function CornerOrnament({
  position,
  className,
  offset,
}: {
  position: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
  className: string;
  offset: string;
}) {
  const posStyle =
    position === 'top-left'
      ? { top: offset, left: offset }
      : position === 'top-right'
      ? { top: offset, right: offset }
      : position === 'bottom-left'
      ? { bottom: offset, left: offset }
      : { bottom: offset, right: offset };

  const transformClass =
    position === 'top-left'
      ? ''
      : position === 'top-right'
      ? 'scale-x-[-1]'
      : position === 'bottom-left'
      ? 'scale-y-[-1]'
      : 'scale-[-1]';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 36 36"
      fill="none"
      style={posStyle}
      className={`pointer-events-none absolute z-20 ${className} ${transformClass} text-[#B88242] dark:text-[#F3D59B]`}
    >
      {/* Outer graceful curve into corner bracket */}
      <path
        d="M2.5 28V16.5C2.5 8.768 8.768 2.5 16.5 2.5H28"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      {/* Delicate inner parallel curve */}
      <path
        d="M6.5 22V16.5C6.5 10.977 10.977 6.5 16.5 6.5H22"
        stroke="currentColor"
        strokeOpacity="0.55"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      {/* Tiny corner diamond jewel */}
      <path
        d="M11 8.2L12.6 9.8L11 11.4L9.4 9.8Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}
