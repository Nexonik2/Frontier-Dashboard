import React from 'react';
import type { AspectId } from '../../types/frontier';
import { ASPECT_META } from '../../utils/parsers';

/**
 * Returns a subtle Aspect-colored top border style when filtered to a single Aspect,
 * matching the Battle Simulator's top-edge emissive accent.
 */
export function getAspectTopBorderStyle(
  aspectId: AspectId | 'ALL'
): React.CSSProperties | undefined {
  if (aspectId === 'ALL') return undefined;
  const color = ASPECT_META[aspectId].color;
  const alpha = aspectId === 2 ? '80' : '99'; // slightly softer top line for Ivory Luminary
  return { borderTopColor: `${color}${alpha}` };
}

interface AspectTopGlowProps {
  aspectId: AspectId | 'ALL';
  heightClass?: string;
}

/**
 * Vanishing top-down Aspect glow wash placed inside `relative` cards.
 * Uses `rounded-t-[11px]` so parent cards don't require `overflow-hidden`
 * (preventing InfoPopover clipping).
 */
export const AspectTopGlow: React.FC<AspectTopGlowProps> = ({
  aspectId,
  heightClass = 'h-14',
}) => {
  if (aspectId === 'ALL') return null;

  const color = ASPECT_META[aspectId].color;
  // Slightly gentler opacity for Ivory White (Luminary) so text contrast stays crisp
  const startAlpha = aspectId === 2 ? '1f' : '29';
  const midAlpha = aspectId === 2 ? '0a' : '0d';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 ${heightClass} rounded-t-[11px] transition-opacity duration-300`}
      style={{
        background: `linear-gradient(to bottom, ${color}${startAlpha} 0%, ${color}${midAlpha} 45%, transparent 100%)`,
      }}
    />
  );
};
