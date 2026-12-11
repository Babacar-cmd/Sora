import { useState } from 'react';

export const BABACAR_AVATAR_SRC = '/babacar-avatar.png';

interface BabacarAvatarProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  facing?: 'right' | 'left';
  isSpeaking?: boolean;
  micLevel?: number;
}

const SIZE_CLASSES: Record<NonNullable<BabacarAvatarProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-12 h-12',
  lg: 'w-20 h-20',
  xl: 'w-28 h-28',
};

export function BabacarAvatar({
  size = 'md',
  facing = 'right',
  isSpeaking = false,
  micLevel = 0,
}: BabacarAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const clampedMic = Math.min(1, Math.max(0, micLevel));
  const activeVoice = isSpeaking || clampedMic > 0.04;
  const hasHalo = size === 'md' || size === 'lg' || size === 'xl';
  const innerRingScale = isSpeaking ? 1.12 : 1 + clampedMic * 0.16;
  const innerRingOpacity = isSpeaking ? 0.28 : clampedMic > 0.04 ? 0.24 : 0;
  const outerRingScale = isSpeaking ? 1.24 : 1 + clampedMic * 0.28;
  const outerRingOpacity = isSpeaking ? 0.14 : clampedMic > 0.08 ? 0.12 : 0;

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
          src={BABACAR_AVATAR_SRC}
          alt="Photo de profil de Babacar Mbow"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className={`relative z-10 w-full h-full rounded-full object-cover object-[50%_12%] bg-[radial-gradient(circle_at_50%_28%,#F2F0E8_0%,#E2DFD3_100%)] dark:bg-[radial-gradient(circle_at_50%_28%,#242E2D_0%,#161C1E_100%)] shadow-[0_1px_2px_rgba(24,24,27,0.08)] transition-shadow duration-200 ${
            facing === 'left' ? '-scale-x-100' : ''
          } ${
            activeVoice
              ? 'ring-2 ring-[#0F766E] dark:ring-[#2DD4BF]'
              : 'ring-1 ring-[#D8D6CA]/90 dark:ring-[#2D353C]'
          }`}
        />
      ) : (
        <div
          aria-label="Babacar Mbow"
          className="relative z-10 w-full h-full rounded-full ring-1 ring-[#E5E4DE] dark:ring-[#2D353C] bg-gradient-to-br from-[#1E3A5F] to-[#14253D] flex items-center justify-center text-white font-display font-semibold"
        >
          B
        </div>
      )}
    </div>
  );
}
