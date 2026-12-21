import { TYPE_COLORS } from '../data/typeChart';
import type { PokemonType } from '../types/pokemon';

interface TypeBadgeProps {
  type: PokemonType;
  size?: 'sm' | 'md';
}

export function TypeBadge({ type, size = 'sm' }: TypeBadgeProps) {
  const palette = TYPE_COLORS[type] || TYPE_COLORS.Normal;
  const sizeClass =
    size === 'sm'
      ? 'px-2 py-0.5 text-[11px] font-semibold tracking-wide'
      : 'px-2.5 py-1 text-xs font-semibold tracking-wide';

  return (
    <span
      className={`inline-flex items-center rounded-md border ${palette.bg} ${palette.text} ${palette.border} ${sizeClass} whitespace-nowrap shrink-0`}
    >
      {type}
    </span>
  );
}
