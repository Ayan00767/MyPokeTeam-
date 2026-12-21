import { useState } from 'react';
import { getItemSpriteUrl, getPokemonArtworkUrl, getPokemonSpriteUrl } from '../data/sprites';

interface PokemonSpriteProps {
  pokeapiId: number;
  name: string;
  shiny?: boolean;
  variant?: 'sprite' | 'artwork';
  className?: string;
}

export function PokemonSprite({
  pokeapiId,
  name,
  shiny = false,
  variant = 'sprite',
  className = 'w-16 h-16',
}: PokemonSpriteProps) {
  const [failed, setFailed] = useState(false);
  const [fallbackToSprite, setFallbackToSprite] = useState(false);

  const src =
    variant === 'artwork' && !fallbackToSprite
      ? getPokemonArtworkUrl(pokeapiId, shiny)
      : getPokemonSpriteUrl(pokeapiId, shiny);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-xl bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/60 dark:border-slate-700/60 text-slate-400 shrink-0`}
        title={`${name} sprite unavailable`}
      >
        <svg viewBox="0 0 24 24" className="w-1/2 h-1/2 opacity-60" fill="none" stroke="currentColor" strokeWidth="1.75">
          <circle cx="12" cy="12" r="9" />
          <path d="M3 12h6m6 0h6" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => {
        if (variant === 'artwork' && !fallbackToSprite) {
          setFallbackToSprite(true);
        } else {
          setFailed(true);
        }
      }}
      className={`${className} object-contain select-none shrink-0`}
    />
  );
}

interface ItemSpriteProps {
  spriteSlug: string;
  name: string;
  className?: string;
}

export function ItemSprite({ spriteSlug, name, className = 'w-8 h-8' }: ItemSpriteProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} flex items-center justify-center rounded-lg bg-slate-200/70 dark:bg-slate-800/80 border border-slate-300/60 dark:border-slate-700/60 text-slate-400 shrink-0`}
        title={`${name} icon unavailable`}
      >
        <svg viewBox="0 0 24 24" className="w-4 h-4 opacity-70" fill="none" stroke="currentColor" strokeWidth="1.75">
          <path d="M12 3l7 4v10l-7 4-7-4V7l7-4z" />
        </svg>
      </div>
    );
  }

  return (
    <img
      src={getItemSpriteUrl(spriteSlug)}
      alt={name}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
      className={`${className} object-contain select-none shrink-0`}
    />
  );
}
