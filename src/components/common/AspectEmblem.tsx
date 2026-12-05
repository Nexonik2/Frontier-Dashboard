import React from 'react';
import type { AspectId } from '../../types/frontier';
import { ASPECT_META } from '../../utils/parsers';

export const ASPECT_SPRITE_SRC: Record<AspectId, string> = {
  1: '/aspect/aspect-prowess.webp',
  2: '/aspect/aspect-luminary.webp',
  3: '/aspect/aspect-havoc.webp',
  4: '/aspect/aspect-insight.webp',
};

const SIZE_CLASS: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-7 w-7',
  xl: 'h-8 w-8',
};

interface AspectEmblemProps {
  aspectId: AspectId;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showTitle?: boolean;
  className?: string;
}

export const AspectEmblem: React.FC<AspectEmblemProps> = ({
  aspectId,
  size = 'sm',
  showTitle = false,
  className = '',
}) => {
  const meta = ASPECT_META[aspectId];
  return (
    <img
      src={ASPECT_SPRITE_SRC[aspectId]}
      alt={meta.name}
      title={showTitle ? meta.name : undefined}
      width={32}
      height={32}
      loading="lazy"
      decoding="async"
      className={`${SIZE_CLASS[size]} object-contain shrink-0 select-none ${className}`}
    />
  );
};
