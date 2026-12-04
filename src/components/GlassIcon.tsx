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
 * Official Seal of Giza Higher Institute of Administrative Sciences
 */
export function InstituteCrest({ size = 44, className = '' }: InstituteCrestProps) {
  return (
    <span
      style={{ width: size, height: size }}
      className={`inline-flex items-center justify-center shrink-0 rounded-full bg-white p-0.5 ring-2 ring-[#D4AF4A]/70 shadow-[0_6px_16px_rgba(4,47,36,0.22)] overflow-hidden ${className}`}
    >
      <img
        src="/giza-logo.png"
        alt="شعار معهد الجيزة العالي للعلوم الإدارية"
        className="w-full h-full object-contain rounded-full"
        draggable={false}
      />
    </span>
  );
}
