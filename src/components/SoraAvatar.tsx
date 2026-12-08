import { useState } from 'react';

interface SoraAvatarProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  isSpeaking?: boolean;
  micLevel?: number;
}

const SIZE_CLASSES: Record<NonNullable<SoraAvatarProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-10 h-10',
  lg: 'w-20 h-20',
  xl: 'w-32 h-32',
};

export function SoraAvatar({
  size = 'md',
  isSpeaking = false,
  micLevel = 0,
}: SoraAvatarProps) {
  const [imgError, setImgError] = useState(false);

  const ringScale = isSpeaking ? 1.12 : 1 + Math.min(0.14, micLevel * 0.16);
  const ringOpacity = isSpeaking ? 0.35 : micLevel > 0.05 ? 0.25 : 0;

  return (
    <div className={`relative inline-flex items-center justify-center shrink-0 ${SIZE_CLASSES[size]}`}>
      {(size === 'lg' || size === 'xl') && (
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#0F766E] transition-transform duration-150 ease-out pointer-events-none"
          style={{
            transform: `scale(${ringScale})`,
            opacity: ringOpacity,
          }}
        />
      )}

      {!imgError ? (
        <img
          src="/src/assets/images/sora_portrait_1796738806806.jpg"
          alt="Portrait de Sora"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="relative z-10 w-full h-full rounded-full object-cover border border-[#E5E4DE] bg-[#EAE8E1]"
        />
      ) : (
        <div
          aria-label="Sora"
          className="relative z-10 w-full h-full rounded-full border border-[#E5E4DE] bg-gradient-to-br from-[#EAE8E1] to-[#D6DDD8] flex items-center justify-center text-[#134E4A] font-display font-semibold"
        >
          S
        </div>
      )}
    </div>
  );
}
