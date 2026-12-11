import { useEffect, useMemo, useRef, useState } from 'react';
import { isConstrainedDevice, type MotionPreferences } from '../lib/motionEffects';

interface MotionEffectsLayerProps {
  prefs: MotionPreferences;
  transitionPulseKey: number;
}

/**
 * Ultra-light GPU-composited motion overlay:
 * - Zero React re-renders on tap/click (uses direct lightweight DOM ripple pool, max 2 active).
 * - At most 2 subtle corner breathing circles (1 on low-power devices), paused when hidden.
 * - Snappy 420ms transition circle halo that auto-unmounts right after finishing.
 */
export function MotionEffectsLayer({ prefs, transitionPulseKey }: MotionEffectsLayerProps) {
  const rippleLayerRef = useRef<HTMLDivElement | null>(null);
  const [showHalo, setShowHalo] = useState(false);
  const [pageHidden, setPageHidden] = useState(false);
  const constrained = useMemo(() => isConstrainedDevice(), []);

  useEffect(() => {
    const onVisibility = () => setPageHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Zero-React-re-render tap/click expanding & vanishing circle
  useEffect(() => {
    if (!prefs.enabled || !prefs.tapRippleCircle) {
      if (rippleLayerRef.current) {
        rippleLayerRef.current.replaceChildren();
      }
      return;
    }

    let counter = 0;
    let lastSpawnAt = 0;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const now = performance.now();
      // Throttle rapid taps slightly so budget phones stay locked at 60/120fps
      if (now - lastSpawnAt < 90) return;
      lastSpawnAt = now;

      const container = rippleLayerRef.current;
      if (!container) return;

      while (container.childElementCount >= 2 && container.firstElementChild) {
        container.firstElementChild.remove();
      }

      counter += 1;
      const el = document.createElement('span');
      el.className = `motion-tap-circle ${
        counter % 2 === 0 ? 'motion-tap-circle-gold' : 'motion-tap-circle-emerald'
      }`;
      el.style.setProperty('--tap-x', `${Math.round(e.clientX)}px`);
      el.style.setProperty('--tap-y', `${Math.round(e.clientY)}px`);

      const cleanup = () => {
        if (el.parentNode) el.remove();
      };
      el.addEventListener('animationend', cleanup, { once: true });
      window.setTimeout(cleanup, 460);
      container.appendChild(el);
    };

    window.addEventListener('pointerdown', handlePointerDown, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [prefs.enabled, prefs.tapRippleCircle]);

  // Brief lightweight circle halo on tab/page switches
  useEffect(() => {
    if (!prefs.enabled || !prefs.transitionHalo || transitionPulseKey <= 0) {
      return;
    }
    setShowHalo(true);
    const timer = window.setTimeout(() => setShowHalo(false), 430);
    return () => window.clearTimeout(timer);
  }, [prefs.enabled, prefs.transitionHalo, transitionPulseKey]);

  if (!prefs.enabled) return null;

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden no-print">
      {/* Lightweight Corner Breathing Circles (auto-paused when hidden, 1 on low-power devices) */}
      {prefs.floatingCircles && !pageHidden && (
        <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
          <div className="motion-ambient-circle motion-circle-1" />
          {!constrained && <div className="motion-ambient-circle motion-circle-2" />}
        </div>
      )}

      {/* Fast Page-Switch Circle Halo */}
      {showHalo && (
        <div
          key={`halo-${transitionPulseKey}`}
          className="fixed inset-0 z-30 flex items-center justify-center pointer-events-none"
        >
          <div className="motion-transition-halo" />
        </div>
      )}

      {/* Zero-Re-Render Interactive Tap Ripple Container */}
      <div ref={rippleLayerRef} className="fixed inset-0 z-50 pointer-events-none" />
    </div>
  );
}
