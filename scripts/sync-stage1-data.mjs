import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'public', 'data');
fs.mkdirSync(OUT_DIR, { recursive: true });

const battleSheet = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public/assets/aistudio/pokemon_battle_sheet_02f0b190.json'), 'utf8')
);
const tmHmSheet = JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public/assets/aistudio/pokemon_tm_hm_sheet_3d59ee59.json'), 'utf8')
);

function evalShowdownJs(code, exportKey) {
  const sandbox = { exports: {} };
  vm.runInNewContext(code, sandbox);
  return sandbox.exports[exportKey];
}

function evalShowdownTextTs(tsCode, exportKey) {
  // Strip TS type annotation `export const XText: {...} = {` -> `exports[exportKey] = {`
  const jsCode = tsCode
    .replace(new RegExp(`export const ${exportKey}[^=]*=`), `exports.${exportKey} =`);
  const sandbox = { exports: {} };
  vm.runInNewContext(jsCode, sandbox);
  return sandbox.exports[exportKey];
}

function toId(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function toSlug(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’.:]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function inferGenFromSpecies(dex, forme) {
  if (forme) {
    const f = forme.toLowerCase();
    if (f.includes('alola')) return { gen: 7, region: 'Alola' };
    if (f.includes('galar')) return { gen: 8, region: 'Galar' };
    if (f.includes('hisui')) return { gen: 8, region: 'Hisui' };
    if (f.includes('paldea')) return { gen: 9, region: 'Paldea' };
    if (f === 'gmax') return { gen: 8, region: 'Galar' };
    if (f.startsWith('mega')) {
      // Legends Z-A introduced new Megas for Gen 6+ / older mons; check dex > 721 or known ZA megas
      if (dex > 721) return { gen: 9, region: 'Kalos (Z-A)' };
      return { gen: 6, region: 'Kalos' };
    }
  }
  if (dex <= 151) return { gen: 1, region: 'Kanto' };
  if (dex <= 251) return { gen: 2, region: 'Johto' };
  if (dex <= 386) return { gen: 3, region: 'Hoenn' };
  if (dex <= 493) return { gen: 4, region: 'Sinnoh' };
  if (dex <= 649) return { gen: 5, region: 'Unova' };
  if (dex <= 721) return { gen: 6, region: 'Kalos' };
  if (dex <= 809) return { gen: 7, region: 'Alola' };
  if (dex <= 898) return { gen: 8, region: 'Galar' };
  if (dex <= 905) return { gen: 8, region: 'Hisui' };
  return { gen: 9, region: 'Paldea' };
}

function inferGenFromMoveNum(num) {
  if (!num || num <= 0) return 9;
  if (num <= 165) return 1;
  if (num <= 251) return 2;
  if (num <= 354) return 3;
  if (num <= 467) return 4;
  if (num <= 559) return 5;
  if (num <= 621) return 6;
  if (num <= 742) return 7;
  if (num <= 850) return 8;
  return 9;
}

// Manual PokeAPI slug overrides where Showdown name -> slug differs slightly from PokeAPI form name
const POKEAPI_SLUG_OVERRIDES = {
  darmanitangalar: 'darmanitan-galar-standard',
  darmanitangalarzen: 'darmanitan-galar-zen',
  meowsticf: 'meowstic-female',
  meowsticmmega: 'meowstic-male-mega',
  meowsticfmega: 'meowstic-female-mega',
  necrozmaduskmane: 'necrozma-dusk',
  necrozmadawnwings: 'necrozma-dawn',
  indeedeef: 'indeedee-female',
  basculegionf: 'basculegion-female',
  oinkolognef: 'oinkologne-female',
  mausholdfour: 'maushold-family-of-four',
  miniormeteor: 'minior-red-meteor',
  toxtricitygmax: 'toxtricity-amped-gmax',
  urshifugmax: 'urshifu-single-strike-gmax',
  greninjabond: 'greninja-battle-bond',
  ogerpontealtera: 'ogerpon-teal-mask',
  ogerponwellspringtera: 'ogerpon-wellspring-mask',
  ogerponhearthflametera: 'ogerpon-hearthflame-mask',
  ogerponcornerstonetera: 'ogerpon-cornerstone-mask',
};

function resolvePokeApiEntry(sdId, sdEntry, pokeApiMapBySlug, pokeApiByDex) {
  const candidates = [];
  if (POKEAPI_SLUG_OVERRIDES[sdId]) {
    candidates.push(POKEAPI_SLUG_OVERRIDES[sdId]);
  }
  const baseSlug = toSlug(sdEntry.name);
  candidates.push(baseSlug);

  // Common form mappings
  if (sdEntry.baseSpecies && sdEntry.forme) {
    const b = toSlug(sdEntry.baseSpecies);
    const f = toSlug(sdEntry.forme);
    candidates.push(`${b}-${f}`);
    if (f === 'alola') candidates.push(`${b}-alola`);
    if (f === 'galar') candidates.push(`${b}-galar`);
    if (f === 'hisui') candidates.push(`${b}-hisui`);
    if (f === 'paldea') candidates.push(`${b}-paldea`);
    if (f === 'paldea-combat') candidates.push(`${b}-paldea-combat-breed`);
    if (f === 'paldea-blaze') candidates.push(`${b}-paldea-blaze-breed`);
    if (f === 'paldea-aqua') candidates.push(`${b}-paldea-aqua-breed`);
    if (f === 'gmax') candidates.push(`${b}-gmax`);
    if (f === 'mega') candidates.push(`${b}-mega`);
    if (f === 'mega-x') candidates.push(`${b}-mega-x`);
    if (f === 'mega-y') candidates.push(`${b}-mega-y`);
    if (f === 'therian') candidates.push(`${b}-therian`);
    if (f === 'incarnate') candidates.push(`${b}-incarnate`);
    if (f === 'origin') candidates.push(`${b}-origin`);
    if (f === 'sky') candidates.push(`${b}-sky`);
    if (f === 'wash' || f === 'heat' || f === 'frost' || f === 'fan' || f === 'mow') {
      candidates.push(`${b}-${f}`);
    }
    if (f === 'rapid-strike') candidates.push(`${b}-rapid-strike`);
    if (f === 'single-strike') candidates.push(`${b}-single-strike`);
    if (f === 'crowned') candidates.push(`${b}-crowned`);
    if (f === 'bloodmoon') candidates.push(`${b}-bloodmoon`);
    if (f === 'wellspring') candidates.push(`${b}-wellspring-mask`);
    if (f === 'hearthflame') candidates.push(`${b}-hearthflame-mask`);
    if (f === 'cornerstone') candidates.push(`${b}-cornerstone-mask`);
    if (f === 'teal') candidates.push(`${b}-teal-mask`);
    if (f === 'dusk-mane') candidates.push(`${b}-dusk-mane`);
    if (f === 'dawn-wings') candidates.push(`${b}-dawn-wings`);
    if (f === 'ultra') candidates.push(`${b}-ultra`);
    if (f === 'ice') candidates.push(`${b}-ice`);
    if (f === 'shadow') candidates.push(`${b}-shadow`);
    if (f === 'white') candidates.push(`${b}-white`);
    if (f === 'black') candidates.push(`${b}-black`);
    if (f === '10') candidates.push(`${b}-10`);
    if (f === 'complete') candidates.push(`${b}-complete`);
    if (f === 'male') candidates.push(`${b}-male`);
    if (f === 'female') candidates.push(`${b}-female`);
  } else {
    // Base species that in PokeAPI have a default form suffix
    const dexMatches = pokeApiByDex.get(sdEntry.num) || [];
    if (dexMatches.length > 0 && !pokeApiMapBySlug.has(baseSlug)) {
      candidates.push(dexMatches[0].slug);
    }
  }

  for (const c of candidates) {
    if (pokeApiMapBySlug.has(c)) {
      return pokeApiMapBySlug.get(c);
    }
  }
  return null;
}

async function main() {
  console.log('Fetching Pokémon Showdown + PokeAPI datasets...');
  const [
    sdPokedex,
    sdMoves,
    sdLearnsets,
    sdAbilitiesJs,
    sdItemsJs,
    sdAbilitiesTextTs,
    sdItemsTextTs,
    sdMovesTextTs,
    pokeApiList,
    pokeApiNaturesList,
  ] = await Promise.all([
    fetch('https://play.pokemonshowdown.com/data/pokedex.json').then(r => r.json()),
    fetch('https://play.pokemonshowdown.com/data/moves.json').then(r => r.json()),
    fetch('https://play.pokemonshowdown.com/data/learnsets.json').then(r => r.json()),
    fetch('https://play.pokemonshowdown.com/data/abilities.js').then(r => r.text()),
    fetch('https://play.pokemonshowdown.com/data/items.js').then(r => r.text()),
    fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/abilities.ts').then(r => r.text()),
    fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/items.ts').then(r => r.text()),
    fetch('https://raw.githubusercontent.com/smogon/pokemon-showdown/master/data/text/moves.ts').then(r => r.text()),
    fetch('https://pokeapi.co/api/v2/pokemon?limit=2000').then(r => r.json()),
    fetch('https://pokeapi.co/api/v2/nature?limit=50').then(r => r.json()),
  ]);

  const sdAbilities = evalShowdownJs(sdAbilitiesJs, 'BattleAbilities');
  const sdItems = evalShowdownJs(sdItemsJs, 'BattleItems');
  const sdAbilitiesText = evalShowdownTextTs(sdAbilitiesTextTs, 'AbilitiesText');
  const sdItemsText = evalShowdownTextTs(sdItemsTextTs, 'ItemsText');
  const sdMovesText = evalShowdownTextTs(sdMovesTextTs, 'MovesText');

  // Map PokeAPI pokemon list
  const pokeApiMapBySlug = new Map();
  const pokeApiByDex = new Map();
  for (const item of pokeApiList.results) {
    const id = Number(item.url.split('/').filter(Boolean).pop());
    const entry = { id, slug: item.name };
    pokeApiMapBySlug.set(item.name, entry);
    if (id <= 1025) {
      if (!pokeApiByDex.has(id)) pokeApiByDex.set(id, []);
      pokeApiByDex.get(id).push(entry);
    }
  }

  // 1. Natures from PokeAPI
  console.log('Fetching 25 natures from PokeAPI...');
  const natures = await Promise.all(
    pokeApiNaturesList.results.map(async n => {
      const d = await fetch(n.url).then(r => r.json());
      const statMap = {
        attack: 'atk',
        defense: 'def',
        'special-attack': 'spa',
        'special-defense': 'spd',
        speed: 'spe',
      };
      return {
        id: d.name,
        name: d.name.charAt(0).toUpperCase() + d.name.slice(1),
        increasedStat: d.increased_stat ? statMap[d.increased_stat.name] || null : null,
        decreasedStat: d.decreased_stat ? statMap[d.decreased_stat.name] || null : null,
        likesFlavor: d.likes_flavor ? d.likes_flavor.name : null,
        hatesFlavor: d.hates_flavor ? d.hates_flavor.name : null,
      };
    })
  );
  natures.sort((a, b) => a.name.localeCompare(b.name));

  // 2. Abilities
  const abilities = {};
  for (const [id, ab] of Object.entries(sdAbilities)) {
    if (ab.isNonstandard === 'CAP') continue;
    const txt = sdAbilitiesText[id] || {};
    abilities[id] = {
      id,
      num: ab.num || 0,
      name: ab.name,
      shortDesc: txt.shortDesc || txt.desc || '',
      rating: ab.rating ?? 0,
    };
  }

  // 3. Moves
  const moves = {};
  for (const [id, mv] of Object.entries(sdMoves)) {
    if (mv.isNonstandard === 'CAP' || mv.isNonstandard === 'Custom') continue;
    const txt = sdMovesText[id] || {};
    moves[id] = {
      id,
      num: mv.num || 0,
      name: mv.name,
      type: mv.type,
      category: mv.category,
      basePower: mv.basePower || 0,
      accuracy: mv.accuracy === true ? true : (mv.accuracy || 0),
      pp: mv.pp || 0,
      priority: mv.priority || 0,
      flags: mv.flags ? Object.keys(mv.flags) : [],
      target: mv.target || 'normal',
      shortDesc: txt.shortDesc || txt.desc || '',
      gen: inferGenFromMoveNum(mv.num),
      isZ: !!mv.isZ,
      isMax: !!mv.isMax,
      isNonstandard: mv.isNonstandard || null,
    };
  }

  // 4. Items + Berries (merge battle_sheet + Showdown items.js)
  const attachedItemsById = new Map();
  for (const b of battleSheet.berries) {
    attachedItemsById.set(toId(b.name), { ...b, category: 'berry', isBerry: true });
  }
  for (const b of battleSheet.berries_gen2 || []) {
    attachedItemsById.set(toId(b.name), { ...b, category: 'berry_gen2', isBerry: true });
  }
  for (const it of battleSheet.battle_items) {
    attachedItemsById.set(toId(it.name), { ...it, isBerry: false });
  }

  const items = [];
  const seenItemIds = new Set();
  for (const [id, sdItem] of Object.entries(sdItems)) {
    if (sdItem.isNonstandard === 'CAP' || sdItem.isNonstandard === 'Custom') continue;
    const txt = sdItemsText[id] || {};
    const attached = attachedItemsById.get(id);
    let category = attached?.category || 'battle_item';
    if (!attached) {
      if (sdItem.isBerry) category = 'berry';
      else if (sdItem.megaStone) category = 'mega_stone';
      else if (sdItem.zMove) category = 'z_crystal';
      else if (sdItem.onPlate) category = 'type_boost_plate';
      else if (sdItem.isGem) category = 'type_gem';
      else if (sdItem.isPokeball) category = 'pokeball';
    }
    items.push({
      id,
      num: sdItem.num || 0,
      name: sdItem.name,
      spriteSlug: toSlug(sdItem.name),
      category,
      isBerry: !!sdItem.isBerry || !!attached?.isBerry,
      introGen: sdItem.gen || attached?.introGen || attached?.intro_gen || 9,
      effect: txt.shortDesc || txt.desc || attached?.effect || '',
      attachedEffect: attached?.effect || null,
      megaStone: sdItem.megaStone || null,
      megaEvolves: sdItem.megaEvolves || null,
      zMove: sdItem.zMove || null,
      isNonstandard: sdItem.isNonstandard || null,
      inBattleSheet: !!attached,
    });
    seenItemIds.add(id);
  }
  // Keep any Gen 2 exclusive berries or items from battle_sheet missing in Showdown
  for (const [id, attached] of attachedItemsById.entries()) {
    if (!seenItemIds.has(id)) {
      items.push({
        id,
        num: 0,
        name: attached.name,
        spriteSlug: toSlug(attached.name),
        category: attached.category,
        isBerry: !!attached.isBerry,
        introGen: attached.intro_gen || 2,
        effect: attached.effect,
        attachedEffect: attached.effect,
        megaStone: null,
        megaEvolves: null,
        zMove: null,
        isNonstandard: attached.category === 'berry_gen2' ? 'Past' : null,
        inBattleSheet: true,
      });
    }
  }
  items.sort((a, b) => a.name.localeCompare(b.name));

  // 5. Pokemon (1..1025 + battle forms, excluding purely cosmetic Pikachu hats / Totem / CAP)
  const SKIP_COSMETIC_FORMES = new Set([
    'Original', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Partner', 'Starter', 'World',
    'Rock-Star', 'Belle', 'Pop-Star', 'PhD', 'Libre', 'Cosplay',
    'Spiky-eared', 'Pichu-Spiky-eared',
    'Totem', 'Totem-Alola',
    'Busted', 'Busted-Totem',
    'Pokeball', 'Fancy',
    'Bob', 'Gmax-Starter',
  ]);

  const pokemonList = [];
  const battleSheetByName = new Map(battleSheet.pokemon.map(p => [toId(p.name), p]));
  const abilityMismatches = [];
  const dexMismatches = [];

  for (const [id, p] of Object.entries(sdPokedex)) {
    if (!p.num || p.num < 1 || p.num > 1025) continue;
    if (p.isNonstandard === 'CAP' || p.isNonstandard === 'Custom') continue;
    if (p.forme && (SKIP_COSMETIC_FORMES.has(p.forme) || p.forme.includes('Totem'))) continue;
    // Skip minor Unown letter forms or Scatterbug/Vivillon patterns if present
    if (p.baseSpecies === 'Minior' && p.forme && p.forme !== 'Meteor') continue;
    if (p.baseSpecies === 'Alcremie' && p.forme && p.forme !== 'Gmax') continue;

    const apiMatch = resolvePokeApiEntry(id, p, pokeApiMapBySlug, pokeApiByDex);
    const { gen, region } = inferGenFromSpecies(p.num, p.forme);
    const abils = {
      primary: [p.abilities['0'], p.abilities['1']].filter(Boolean),
      hidden: p.abilities['H'] || null,
      special: p.abilities['S'] || null,
    };
    const bst =
      p.baseStats.hp +
      p.baseStats.atk +
      p.baseStats.def +
      p.baseStats.spa +
      p.baseStats.spd +
      p.baseStats.spe;

    const isMega = !!p.forme && p.forme.startsWith('Mega');
    const isGmax = p.forme === 'Gmax';
    const isRegional =
      !!p.forme &&
      (p.forme.includes('Alola') ||
        p.forme.includes('Galar') ||
        p.forme.includes('Hisui') ||
        p.forme.includes('Paldea'));

    // Cross-check base species against attached battle_sheet
    if (!p.forme) {
      const bs = battleSheetByName.get(toId(p.name));
      if (bs) {
        if (bs.national_dex !== p.num) {
          dexMismatches.push({
            name: p.name,
            attachedDex: bs.national_dex,
            verifiedDex: p.num,
          });
        }
        const bsAb = [...bs.abilities].sort();
        const sdAb = [...abils.primary].sort();
        if (JSON.stringify(bsAb) !== JSON.stringify(sdAb) || bs.hidden_ability !== abils.hidden) {
          abilityMismatches.push({
            dex: p.num,
            name: p.name,
            attached: { abilities: bsAb, hidden: bs.hidden_ability },
            verified: { abilities: sdAb, hidden: abils.hidden },
          });
        }
      }
    }

    pokemonList.push({
      id,
      dex: p.num,
      pokeapiId: apiMatch ? apiMatch.id : p.num,
      pokeapiSlug: apiMatch ? apiMatch.slug : toSlug(p.name),
      hasExactSpriteId: !!apiMatch,
      name: p.name,
      baseSpecies: p.baseSpecies || p.name,
      forme: p.forme || null,
      types: p.types,
      baseStats: p.baseStats,
      bst,
      abilities: abils,
      prevo: p.prevo || null,
      evos: p.evos || [],
      isFullyEvolved: !(p.evos && p.evos.length > 0),
      requiredItem: p.requiredItem || (Array.isArray(p.requiredItems) ? p.requiredItems[0] : null) || null,
      canGigantamax: p.canGigantamax || null,
      weightkg: p.weightkg || 0,
      gen,
      region,
      isMega,
      isGmax,
      isRegional,
      tier: p.tier || null,
      isNonstandard: p.isNonstandard || null,
    });
  }

  pokemonList.sort((a, b) => a.dex - b.dex || (a.forme ? 1 : -1) || a.name.localeCompare(b.name));

  // 6. Compact learnsets from Showdown (only keep Pokémon IDs in pokemonList, plus baseSpecies fallback)
  const validPokemonIds = new Set(pokemonList.map(p => p.id));
  for (const p of pokemonList) {
    if (p.baseSpecies) validPokemonIds.add(toId(p.baseSpecies));
  }
  const learnsets = {};
  for (const [id, data] of Object.entries(sdLearnsets)) {
    if (validPokemonIds.has(id) && data.learnset) {
      learnsets[id] = data.learnset;
    }
  }

  // 7. Fetch official regional/game Pokédexes from PokeAPI
  console.log('Fetching official regional/game Pokédexes from PokeAPI...');
  const DEX_ENDPOINTS = [
    'kanto',
    'original-johto',
    'hoenn',
    'original-sinnoh',
    'extended-sinnoh',
    'updated-johto',
    'original-unova',
    'updated-unova',
    'kalos-central',
    'kalos-coastal',
    'kalos-mountain',
    'updated-hoenn',
    'original-alola',
    'updated-alola',
    'letsgo-kanto',
    'galar',
    'isle-of-armor',
    'crown-tundra',
    'hisui',
    'paldea',
    'kitakami',
    'blueberry',
    'lumiose-city',
    'hyperspace',
    'champions',
  ];

  const rawDexes = {};
  await Promise.all(
    DEX_ENDPOINTS.map(async name => {
      const d = await fetch(`https://pokeapi.co/api/v2/pokedex/${name}`).then(r => r.json());
      rawDexes[name] = d.pokemon_entries.map(e =>
        Number(e.pokemon_species.url.split('/').filter(Boolean).pop())
      );
    })
  );

  const uniq = arr => [...new Set(arr)].sort((a, b) => a - b);

  // Build game pokedex mapping
  const gameDexes = {
    rby: uniq(rawDexes['kanto']),
    gs: uniq(rawDexes['original-johto']),
    rse: uniq(rawDexes['hoenn']),
    frlg: uniq(rawDexes['kanto']), // Regional story dex (National #1-386 postgame)
    dppt: uniq(rawDexes['extended-sinnoh']),
    hgss: uniq(rawDexes['updated-johto']),
    bw: uniq(rawDexes['original-unova']),
    b2w2: uniq(rawDexes['updated-unova']),
    xy: uniq([...rawDexes['kalos-central'], ...rawDexes['kalos-coastal'], ...rawDexes['kalos-mountain']]),
    oras: uniq(rawDexes['updated-hoenn']),
    sm: uniq(rawDexes['original-alola']),
    usum: uniq(rawDexes['updated-alola']),
    lgpe: uniq([...rawDexes['letsgo-kanto'], 808, 809]), // Meltan & Melmetal obtainable in LGPE
    swsh: uniq([...rawDexes['galar'], ...rawDexes['isle-of-armor'], ...rawDexes['crown-tundra']]),
    bdsp: uniq(rawDexes['original-sinnoh']),
    pla: uniq(rawDexes['hisui']),
    sv: uniq([...rawDexes['paldea'], ...rawDexes['kitakami'], ...rawDexes['blueberry']]),
    plza: uniq([...rawDexes['lumiose-city'], ...rawDexes['hyperspace']]),
    champions: uniq(rawDexes['champions']),
  };

  // Audit report comparing attached JSONs vs verified sources
  const dataAudit = {
    generatedAt: new Date().toISOString(),
    sources: [
      'Attached pokemon_battle_sheet_02f0b190.json',
      'Attached pokemon_tm_hm_sheet_3d59ee59.json',
      'Pokemon Showdown Data (play.pokemonshowdown.com/data/ + smogon/pokemon-showdown)',
      'PokeAPI v2 (pokeapi.co/api/v2/)',
    ],
    counts: {
      pokemonAndForms: pokemonList.length,
      baseSpecies: pokemonList.filter(p => !p.forme).length,
      moves: Object.keys(moves).length,
      abilities: Object.keys(abilities).length,
      itemsAndBerries: items.length,
      natures: natures.length,
      learnsetEntries: Object.keys(learnsets).length,
    },
    attachedSheetFindings: {
      dexMismatches,
      abilityMismatches,
      tmSheetPopulatedPokemon: tmHmSheet.pokemon.filter(p => Object.keys(p.compat).length > 0).length,
      tmSheetMissingGames: Object.entries(tmHmSheet.games)
        .filter(([, v]) => v.status === 'pending')
        .map(([k]) => k),
      unverifiedGames: ['unbound', 'radical_red', 'quetzal'],
    },
  };

  fs.writeFileSync(path.join(OUT_DIR, 'pokemon.json'), JSON.stringify(pokemonList));
  fs.writeFileSync(path.join(OUT_DIR, 'moves.json'), JSON.stringify(moves));
  fs.writeFileSync(path.join(OUT_DIR, 'abilities.json'), JSON.stringify(abilities));
  fs.writeFileSync(path.join(OUT_DIR, 'items.json'), JSON.stringify(items));
  fs.writeFileSync(path.join(OUT_DIR, 'natures.json'), JSON.stringify(natures));
  fs.writeFileSync(path.join(OUT_DIR, 'learnsets.json'), JSON.stringify(learnsets));
  fs.writeFileSync(path.join(OUT_DIR, 'game_pokedexes.json'), JSON.stringify(gameDexes));
  fs.writeFileSync(path.join(OUT_DIR, 'tm_hm_tables.json'), JSON.stringify({
    rby: tmHmSheet.games.rby,
    rse: tmHmSheet.games.rse,
    frlg: tmHmSheet.games.frlg,
    hmByGen: battleSheet.moves.hm,
    gmaxMoves: battleSheet.moves.g_max,
  }));
  fs.writeFileSync(path.join(OUT_DIR, 'data_audit.json'), JSON.stringify(dataAudit, null, 2));

  console.log('Done! Generated files in public/data:');
  for (const f of fs.readdirSync(OUT_DIR)) {
    const sz = (fs.statSync(path.join(OUT_DIR, f)).size / 1024).toFixed(1);
    console.log(`  ${f}: ${sz} KB`);
  }
  console.log('Audit summary:', JSON.stringify(dataAudit.counts));
  console.log('Dex mismatches:', dexMismatches.length, 'Ability mismatches:', abilityMismatches.length);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
