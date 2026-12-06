import React from 'react';

export type GameIconName =
  | 'blood-moon'
  | 'mist-tide'
  | 'ash-fall'
  | 'heart'
  | 'archive'
  | 'mine'
  | 'core'
  | 'altar'
  | 'skull'
  | 'knight'
  | 'archer'
  | 'scout'
  | 'beast'
  | 'essence'
  | 'labor'
  | 'wheat'
  | 'fragment'
  | 'antidote'
  | 'blade'
  | 'ward'
  | 'melee'
  | 'ranged'
  | 'oath-power'
  | 'oath-giants'
  | 'oath-twins'
  | 'oath-protection'
  | 'oath-vitriol';

export const GAME_ICON_SRC: Record<GameIconName, string> = {
  'blood-moon': '/icons/bane-blood-moon.webp',
  'mist-tide': '/icons/bane-mist-tide.webp',
  'ash-fall': '/icons/bane-ash-fall.webp',
  heart: '/icons/crown.webp',
  archive: '/icons/hyperstructure.webp',
  mine: '/icons/map-mine.webp',
  core: '/icons/essence.webp',
  altar: '/icons/bane-altar-curse.webp',
  skull: '/icons/skull.webp',
  knight: '/icons/knight-t1.webp',
  archer: '/icons/archer-t1.webp',
  scout: '/icons/paladin-t1.webp',
  beast: '/icons/beasts.webp',
  essence: '/icons/essence.webp',
  labor: '/icons/labor.webp',
  wheat: '/icons/wheat.webp',
  fragment: '/icons/fragment.webp',
  antidote: '/icons/relic-antidote.webp',
  blade: '/icons/damage-relic-1.webp',
  ward: '/icons/damage-reduction-relic-1.webp',
  melee: '/icons/combat-blade.webp',
  ranged: '/icons/combat-bow.webp',
  'oath-power': '/icons/order-power.webp',
  'oath-giants': '/icons/order-giants.webp',
  'oath-twins': '/icons/order-twins.webp',
  'oath-protection': '/icons/order-protection.webp',
  'oath-vitriol': '/icons/order-vitriol.webp',
};

const SIZE_CLASS: Record<'xs' | 'sm' | 'md' | 'lg', string> = {
  xs: 'h-4 w-4',
  sm: 'h-5 w-5',
  md: 'h-6 w-6',
  lg: 'h-7 w-7',
};

interface GameIconProps {
  name: GameIconName;
  alt?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export const GameIcon: React.FC<GameIconProps> = ({
  name,
  alt = '',
  size = 'xs',
  className = '',
}) => (
  <img
    src={GAME_ICON_SRC[name]}
    alt={alt}
    width={28}
    height={28}
    loading="lazy"
    decoding="async"
    className={`${SIZE_CLASS[size]} object-contain shrink-0 select-none ${className}`}
  />
);

export function getUnitIconName(category: string): GameIconName {
  if (category === 'Archer' || category === 'Crossbowman') return 'archer';
  if (category === 'Scout' || category === 'Paladin') return 'scout';
  if (category === 'BeastMelee' || category === 'BeastRanged') return 'beast';
  return 'knight';
}
