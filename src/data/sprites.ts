const BASE_SPRITE_URL = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/';

export function getPokemonSpriteUrl(pokeapiId: number, shiny = false): string {
  return shiny
    ? `${BASE_SPRITE_URL}pokemon/shiny/${pokeapiId}.png`
    : `${BASE_SPRITE_URL}pokemon/${pokeapiId}.png`;
}

export function getPokemonArtworkUrl(pokeapiId: number, shiny = false): string {
  return shiny
    ? `${BASE_SPRITE_URL}pokemon/other/official-artwork/shiny/${pokeapiId}.png`
    : `${BASE_SPRITE_URL}pokemon/other/official-artwork/${pokeapiId}.png`;
}

export function getItemSpriteUrl(spriteSlug: string): string {
  return `${BASE_SPRITE_URL}items/${spriteSlug}.png`;
}
