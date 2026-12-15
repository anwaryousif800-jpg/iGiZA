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
      className={`relative inline-flex items-center justify-center shrink-0 overflow-hidden transition-transform duration-150 ease-out hover:-translate-y-0.5 ${SIZE_MAP[size]} ${VARIANT_MAP[variant]} ${className}`}
    >
      {/* Top optical specular glaze */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[52%] bg-gradient-to-b from-white/65 via-white/15 to-transparent"
      />
      {/* Pure gradient corner glint (zero blur filter overhead) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -top-2 -right-2 w-8 h-8 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.78)_0%,transparent_72%)]"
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
 * Official Seal of Giza Higher Institute of Administrative Sciences
 */
export function InstituteCrest({ size = 44, className = '' }: InstituteCrestProps) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center shrink-0 rounded-full bg-white/95 p-0.5 ring-2 ring-[#D4AF4A]/75 shadow-[0_8px_20px_-4px_rgba(4,47,36,0.28),0_0_0_4px_rgba(255,255,255,0.45)] overflow-hidden ${className}`}
    >
      <img
        src={`${import.meta.env.BASE_URL}giza-logo.png`}
        alt="شعار معهد الجيزة العالي للعلوم الإدارية"
        className="w-full h-full object-contain rounded-full"
        draggable={false}
      />
    </span>
  );
}
