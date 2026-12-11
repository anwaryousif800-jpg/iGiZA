import { useEffect, useState } from 'react';
import { type MotionPreferences } from '../lib/motionEffects';

interface TapRippleItem {
  id: number;
  x: number;
  y: number;
  tone: 'emerald' | 'gold';
}

interface MotionEffectsLayerProps {
  prefs: MotionPreferences;
  transitionPulseKey: number;
}

export function MotionEffectsLayer({ prefs, transitionPulseKey }: MotionEffectsLayerProps) {
  const [ripples, setRipples] = useState<TapRippleItem[]>([]);
  const [showHalo, setShowHalo] = useState(false);

  // Interactive expanding & fading circle on tap/click
  useEffect(() => {
    if (!prefs.enabled || !prefs.tapRippleCircle) {
      setRipples([]);
      return;
    }

    let counter = 0;
    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      counter += 1;
      const id = Date.now() * 100 + (counter % 100);
      const tone: 'emerald' | 'gold' = counter % 2 === 0 ? 'gold' : 'emerald';
      setRipples((prev) => [...prev.slice(-5), { id, x: e.clientX, y: e.clientY, tone }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 680);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [prefs.enabled, prefs.tapRippleCircle]);

  // Brief glowing circle halo that blooms and fades when switching pages
  useEffect(() => {
    if (!prefs.enabled || !prefs.transitionHalo || transitionPulseKey <= 0) {
      return;
    }
    setShowHalo(true);
    const timer = window.setTimeout(() => setShowHalo(false), 660);
    return () => window.clearTimeout(timer);
  }, [prefs.enabled, prefs.transitionHalo, transitionPulseKey]);

  if (!prefs.enabled) return null;

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden no-print">
      {/* Ambient Breathing Circles (smoothly appear, expand, and vanish) */}
      {prefs.floatingCircles && (
        <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
          <div className="motion-ambient-circle motion-circle-1" />
          <div className="motion-ambient-circle motion-circle-2" />
          <div className="motion-ambient-circle motion-circle-3" />
          <div className="motion-ambient-circle motion-circle-4" />
        </div>
      )}

      {/* Page Switch Luminous Circle Halo */}
      {showHalo && (
        <div
          key={`halo-${transitionPulseKey}`}
          className="fixed inset-0 z-30 flex items-center justify-center pointer-events-none"
        >
          <div className="motion-transition-halo" />
        </div>
      )}

      {/* Interactive Tap / Click Ripple Circles */}
      {ripples.length > 0 && (
        <div className="fixed inset-0 z-50 pointer-events-none">
          {ripples.map((r) => (
            <span
              key={r.id}
              style={{ left: r.x, top: r.y }}
              className={`motion-tap-circle ${
                r.tone === 'gold' ? 'motion-tap-circle-gold' : 'motion-tap-circle-emerald'
              }`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
