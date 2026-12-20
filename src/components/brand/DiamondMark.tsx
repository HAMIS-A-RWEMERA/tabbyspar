import React, { useState } from 'react';
import diamondEmblemUrl from '../../assets/images/diamond_brand_emblem_1797803722249.jpg';

interface ShinyDiamondIconProps {
  className?: string;
  size?: number;
  withGlint?: boolean;
}

/**
 * Faceted silver & orange diamond brand mark with optional specular glint.
 */
export const ShinyDiamondIcon: React.FC<ShinyDiamondIconProps> = ({
  className = '',
  size = 24,
  withGlint = true,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ts-silver-top" x1="6" y1="6" x2="42" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id="ts-silver-edge" x1="4" y1="18" x2="44" y2="18" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#CBD5E1" />
          <stop offset="50%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id="ts-orange-core" x1="24" y1="14" x2="24" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDBA74" />
          <stop offset="40%" stopColor="#F97316" />
          <stop offset="100%" stopColor="#9A3412" />
        </linearGradient>
        <linearGradient id="ts-orange-left" x1="6" y1="18" x2="24" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FB923C" />
          <stop offset="65%" stopColor="#EA580C" />
          <stop offset="100%" stopColor="#7C2D12" />
        </linearGradient>
        <linearGradient id="ts-silver-facet" x1="24" y1="18" x2="42" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F1F5F9" />
          <stop offset="40%" stopColor="#FDBA74" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#475569" />
        </linearGradient>
      </defs>

      {/* Outer silhouette / crisp metallic edge */}
      <polygon
        points="12,9 36,9 44,19 24,43 4,19"
        fill="url(#ts-orange-core)"
        stroke="url(#ts-silver-edge)"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />

      {/* Crown top facets (liquid sterling silver) */}
      <polygon points="12,9 36,9 31,19 17,19" fill="url(#ts-silver-top)" />
      <polygon points="12,9 17,19 4,19" fill="#CBD5E1" />
      <polygon points="36,9 44,19 31,19" fill="#94A3B8" />
      <polygon points="12,9 24,9 17,19" fill="#FFFFFF" fillOpacity="0.7" />
      <polygon points="24,9 36,9 31,19" fill="#E2E8F0" fillOpacity="0.55" />

      {/* Pavilion lower facets (molten orange refraction + silver specular reflections) */}
      <polygon points="4,19 17,19 24,43" fill="url(#ts-orange-left)" />
      <polygon points="17,19 31,19 24,43" fill="url(#ts-orange-core)" />
      <polygon points="31,19 44,19 24,43" fill="url(#ts-silver-facet)" />
      <polygon points="17,19 24,19 24,43" fill="#FFEDD5" fillOpacity="0.32" />
      <polygon points="24,19 31,19 24,43" fill="#FFFFFF" fillOpacity="0.18" />

      {/* Crisp internal ridge highlights */}
      <path
        d="M4 19H44M17 19L24 43L31 19M12 9L17 19M36 9L31 19"
        stroke="#F8FAFC"
        strokeOpacity="0.5"
        strokeWidth="0.75"
        strokeLinejoin="round"
      />

      {/* Specular star glint on crown */}
      {withGlint && (
        <g className="diamond-glint">
          <path
            d="M35 4L36.2 8.8L41 10L36.2 11.2L35 16L33.8 11.2L29 10L33.8 8.8L35 4Z"
            fill="#FFFFFF"
          />
          <circle cx="35" cy="10" r="1.4" fill="#FFF7ED" />
        </g>
      )}
    </svg>
  );
};

interface DiamondBrandEmblemProps {
  className?: string;
}

/**
 * Studio-rendered orange & silver faceted diamond emblem with vector fallback.
 */
export const DiamondBrandEmblem: React.FC<DiamondBrandEmblemProps> = ({ className = '' }) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`relative rounded-2xl p-[1.5px] bg-gradient-to-br from-zinc-200 via-orange-500/80 to-zinc-600 shadow-[0_0_28px_-6px_rgba(249,115,22,0.45)] shrink-0 ${className}`}
    >
      <div className="w-full h-full rounded-[14px] overflow-hidden bg-[#0c0d10] flex items-center justify-center relative">
        {!imgError ? (
          <img
            src={diamondEmblemUrl}
            alt="TabbySpar orange and silver diamond emblem"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover scale-105"
          />
        ) : (
          <ShinyDiamondIcon size={72} />
        )}
        <div
          className="pointer-events-none absolute inset-0 rounded-[14px] ring-1 ring-inset ring-white/15"
          aria-hidden="true"
        />
      </div>
    </div>
  );
};
