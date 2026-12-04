import type { ReactNode } from 'react';

export type GlassIconVariant =
  | 'emerald-mist'
  | 'gold-mist'
  | 'crystal'
  | 'emerald'
  | 'gold'
  | 'frost';

interface GlassIconProps {
  children: ReactNode;
  variant?: GlassIconVariant;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-15 h-15 rounded-[20px]',
} as const;

const VARIANT_MAP: Record<GlassIconVariant, string> = {
  'emerald-mist': 'glass-icon-emerald-mist text-[#065F46]',
  'gold-mist': 'glass-icon-gold-mist text-[#8F6814]',
  crystal: 'glass-icon-crystal text-[#065F46]',
  frost: 'glass-icon-crystal text-[#065F46]',
  emerald: 'glass-icon-emerald text-white',
  gold: 'glass-icon-gold text-[#042F24]',
};

/**
 * Translucent Frosted Glass Icon Container
 * Multi-layer specular refraction for Emerald, Satin Gold, and Crystal White palettes
 */
export function GlassIcon({
  children,
  variant = 'crystal',
  size = 'md',
  className = '',
}: GlassIconProps) {
  return (
    <span
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-200 ease-out hover:-translate-y-0.5 ${SIZE_MAP[size]} ${VARIANT_MAP[variant]} ${className}`}
    >
      {/* Top optical specular glaze */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[52%] bg-gradient-to-b from-white/55 via-white/15 to-transparent"
      />
      {/* Diagonal glass refraction glint */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-4 -right-4 w-8 h-8 rounded-full bg-white/40 blur-md"
      />
      <span className="relative z-10 flex items-center justify-center">{children}</span>
    </span>
  );
}

interface InstituteCrestProps {
  size?: number;
  className?: string;
}

/**
 * Custom Heraldic Emerald & Brushed Gold Crest for Giza Higher Institute of Administrative Sciences
 */
export function InstituteCrest({ size = 44, className = '' }: InstituteCrestProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 drop-shadow-[0_4px_10px_rgba(4,47,36,0.22)] ${className}`}
      aria-label="شعار وحدة الجودة - معهد الجيزة العالي للعلوم الإدارية"
    >
      <defs>
        <linearGradient id="crestGold" x1="8" y1="6" x2="56" y2="58" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5E1A4" />
          <stop offset="48%" stopColor="#D4AF4A" />
          <stop offset="100%" stopColor="#9A7520" />
        </linearGradient>
        <linearGradient id="crestEmerald" x1="12" y1="10" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#059669" />
          <stop offset="55%" stopColor="#065F46" />
          <stop offset="100%" stopColor="#043B2D" />
        </linearGradient>
        <linearGradient id="crestSheen" x1="12" y1="6" x2="42" y2="34" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.35" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Outer Gold Shield Frame */}
      <path
        d="M32 4L54 12V30C54 44.5 44.6 54.8 32 60C19.4 54.8 10 44.5 10 30V12L32 4Z"
        fill="url(#crestEmerald)"
        stroke="url(#crestGold)"
        strokeWidth="2.4"
      />

      {/* Subtle Glass Sheen across upper shield */}
      <path
        d="M32 6L52 13.3V24C43 26.5 24 27.5 12 22V13.3L32 6Z"
        fill="url(#crestSheen)"
      />

      {/* Inner Architectural Hairline */}
      <path
        d="M32 9L49 15.2V29.8C49 41.4 41.6 49.8 32 54.2C22.4 49.8 15 41.4 15 29.8V15.2L32 9Z"
        stroke="url(#crestGold)"
        strokeOpacity="0.6"
        strokeWidth="1"
      />

      {/* Stylized Giza Pyramids Horizon Accent */}
      <path
        d="M19 37L26.5 25L33.5 37H19Z"
        fill="url(#crestGold)"
        fillOpacity="0.92"
      />
      <path
        d="M29.5 37L37.5 22L45 37H29.5Z"
        fill="url(#crestGold)"
      />

      {/* Open Academic Knowledge Base */}
      <path
        d="M20 41.5C24.5 39.8 28.5 40.3 32 42.5C35.5 40.3 39.5 39.8 44 41.5V45.5C39.5 43.8 35.5 44.3 32 46.5C28.5 44.3 24.5 43.8 20 45.5V41.5Z"
        fill="#FFFFFF"
        fillOpacity="0.96"
      />

      {/* Quality Star */}
      <path
        d="M32 13L33.6 16.4L37.2 17L34.6 19.5L35.2 23.1L32 21.4L28.8 23.1L29.4 19.5L26.8 17L30.4 16.4L32 13Z"
        fill="#F5E1A4"
      />
    </svg>
  );
}
