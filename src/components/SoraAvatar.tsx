import { useState } from 'react';

interface SoraAvatarProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  pose?: 'portrait' | 'dialogue';
  facing?: 'left' | 'right';
  isSpeaking?: boolean;
  micLevel?: number;
}

const SIZE_CLASSES: Record<NonNullable<SoraAvatarProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-12 h-12',
  lg: 'w-20 h-20',
  xl: 'w-28 h-28',
};

export function SoraAvatar({
  size = 'md',
  pose = 'portrait',
  facing = 'left',
  isSpeaking = false,
  micLevel = 0,
}: SoraAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const hasHalo = size === 'md' || size === 'lg' || size === 'xl';
  const clampedMic = Math.min(1, Math.max(0, micLevel));
  const innerRingScale = isSpeaking ? 1.12 : 1 + clampedMic * 0.14;
  const innerRingOpacity = isSpeaking ? 0.28 : clampedMic > 0.04 ? 0.22 : 0;
  const outerRingScale = isSpeaking ? 1.24 : 1 + clampedMic * 0.26;
  const outerRingOpacity = isSpeaking ? 0.14 : clampedMic > 0.08 ? 0.1 : 0;
  const src = pose === 'dialogue' ? '/sora-dialogue.png' : '/sora-avatar.png';

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${SIZE_CLASSES[size]}`}
    >
      {hasHalo && (
        <>
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-transform duration-150 ease-out pointer-events-none"
            style={{
              transform: `scale(${outerRingScale})`,
              opacity: outerRingOpacity,
            }}
          />
          <span
            aria-hidden="true"
            className="absolute inset-0 rounded-full bg-[#0F766E] dark:bg-[#2DD4BF] transition-transform duration-150 ease-out pointer-events-none"
            style={{
              transform: `scale(${innerRingScale})`,
              opacity: innerRingOpacity,
            }}
          />
        </>
      )}

      {!imgError ? (
        <img
          src={src}
          alt="Photo de profil officielle de Sora"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`relative z-10 w-full h-full rounded-full object-cover object-top bg-[radial-gradient(circle_at_50%_28%,#F2F0E8_0%,#E2DFD3_100%)] dark:bg-[radial-gradient(circle_at_50%_28%,#242E2D_0%,#161C1E_100%)] shadow-[0_1px_2px_rgba(24,24,27,0.06)] transition-shadow duration-200 ${
            facing === 'right' ? '-scale-x-100' : ''
          } ${
            isSpeaking
              ? 'ring-2 ring-[#0F766E] dark:ring-[#2DD4BF]'
              : 'ring-1 ring-[#D8D6CA]/90 dark:ring-[#2D353C]'
          }`}
        />
      ) : (
        <div
          aria-label="Sora"
          className="relative z-10 w-full h-full rounded-full ring-1 ring-[#E5E4DE] dark:ring-[#2D353C] bg-gradient-to-br from-[#EAE8E1] to-[#D6DDD8] dark:from-[#1B2524] dark:to-[#13191B] flex items-center justify-center text-[#134E4A] dark:text-[#5EEAD4] font-display font-semibold"
        >
          S
        </div>
      )}
    </div>
  );
}
