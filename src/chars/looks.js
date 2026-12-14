// Outfit + appearance presets. Visitors are generated from archetypes so crowds feel
// varied, while a share of them wear the same outfit as the player (perfect for blending in).

export const SKINS = ['#f7d6b8', '#f1c9a5', '#e8b996', '#d9a47c', '#c48a60', '#a06a45', '#7d4f32', '#5e3a24'];
export const HAIRS = ['#4a2e1a', '#2b1d14', '#161214', '#d9b25a', '#e8cf86', '#a8532a', '#8d8d8d', '#d8d6d0', '#6b4527'];
export const IRISES = ['#6b3d1f', '#4a2a16', '#3d6fae', '#4f8a4a', '#8a6a2a', '#2f2522'];

let seed = 12345;
export function setLookSeed(s) { seed = s; }
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;

function base() {
  return {
    body: 'man', hair: 'sidepart', hat: null, glasses: false, mustache: false, headset: false, earrings: false,
    decalFront: null, decalBack: null, lashes: false,
    skin: pick(SKINS), hairColor: pick(HAIRS.slice(0, 6)), iris: pick(IRISES),
    shirt: '#f2f2f0', shirt2: '#cccccc', pants: '#2b3566', shoe: '#1f1f22', hatColor: '#2b3a8c', tie: '#a8282f', acc: '#222222',
    pattern: 0, sleeve: 0.36, pantsLen: 0.97, patternScale: 1,
    tieOn: 0, collar: 1, vest: 0, suspenders: 0, belt: 0, socks: 0, skirt: 0,
    smile: 0.25, blush: 0, lipstick: 0,
    archetype: 'casual',
  };
}

export const ARCHETYPES = {
  casual: () => ({ ...base(), body: pick(['man', 'man', 'big', 'slim']), hair: pick(['sidepart', 'sidepart', 'buzz']), hairColor: pick(['#4a2e1a', '#5a3820', '#3a2416']), shirt: '#f3f3f1', pants: '#283163', collar: 1 }),
  office: () => ({ ...base(), archetype: 'office', body: pick(['man', 'slim', 'big']), hair: pick(['sidepart', 'buzz', 'none']), shirt: pick(['#f4f4f2', '#dfe9f6', '#f2ecdf']), pants: pick(['#262d55', '#3a3a40', '#1d1d24']), tie: pick(['#a8282f', '#2e4a8c', '#2f6b3a', '#7a2a6a']), tieOn: 1, collar: 2, belt: 1, glasses: chance(0.3), acc: '#1c1c1e' }),
  flower: () => ({ ...base(), archetype: 'flower', body: 'lady', hair: pick(['bob', 'bun', 'curly', 'long', 'ponytail']), hairColor: pick(['#e3c374', '#d9a64a', '#4a2e1a', '#a8532a', '#2b1d14']), shirt: pick(['#e7a3d8', '#c9a6f0', '#f6d46a', '#9fd8c8', '#f4b39a']), shirt2: pick(['#b44cc9', '#8a3bbf', '#e0663a', '#2f8f6f', '#ffffff']), pattern: 2, pants: pick(['#a9d3ec', '#f2f2f2', '#c7b8e8', '#2c3c6a']), shoe: pick(['#f4f4f4', '#d34b6b', '#2a2a2a']), blush: 1, lipstick: chance(0.5) ? 1 : 0, earrings: chance(0.35), lashes: true, smile: 0.3, collar: 0 }),
  stripes: () => ({ ...base(), archetype: 'stripes', body: pick(['man', 'big']), hair: pick(['none', 'none', 'buzz', 'fringe']), shirt: pick(['#4f9a3f', '#3a6fb5', '#c9483a', '#e0a02a']), shirt2: pick(['#86cf6b', '#7fb0e8', '#f08a7a', '#f6d27a']), pattern: 1, pants: pick(['#232328', '#3b3b44', '#4b3a2a']), shoe: pick(['#8e8e96', '#3a3a3a']), collar: 1 }),
  grandpa: () => ({ ...base(), archetype: 'grandpa', body: 'elder', hair: 'fringe', hairColor: pick(['#9b9b9b', '#d8d6d0', '#bdbdbd']), mustache: chance(0.7), glasses: chance(0.5), shirt: pick(['#f3efe6', '#e8eef2', '#efe6d0']), pants: pick(['#6d7a4a', '#5a5a52', '#3d4a5a']), suspenders: 1, acc: pick(['#5a2430', '#3a2a1a', '#2a3a5a']), shoe: '#2a1f18', collar: 2, smile: 0.15 }),
  grandma: () => ({ ...base(), archetype: 'grandma', body: pick(['lady', 'elder']), hair: pick(['bun', 'curly']), hairColor: pick(['#d8d6d0', '#bdbdbd', '#a9a9b5']), glasses: chance(0.6), earrings: true, shirt: pick(['#9db7d9', '#e6b8c9', '#b9d6a8', '#e9d6a8']), shirt2: pick(['#ffffff', '#6a4a8a', '#c94a6a']), pattern: pick([2, 3, 7]), patternScale: 0.6, sleeve: 0.95, pants: pick(['#4a4a6a', '#6a5a4a', '#2a2a3a']), shoe: '#3a2a2a', blush: 1, lashes: true, collar: 0 }),
  punk: () => ({ ...base(), archetype: 'punk', body: pick(['slim', 'lady', 'man']), hair: pick(['spiky', 'bowl']), hairColor: pick(['#5ee04a', '#ff5aa8', '#4ab0ff', '#b65aff']), shirt: '#26262b', shirt2: '#333', pants: pick(['#1c1c22', '#3a2a4a']), shoe: '#1a1a1a', decalFront: 1, collar: 1, smile: -0.1, lashes: chance(0.5) }),
  tourist: () => ({ ...base(), archetype: 'tourist', body: pick(['big', 'man']), hair: pick(['buzz', 'none', 'sidepart']), hat: pick(['sunhat', 'cap', null]), hatColor: pick(['#e9d9a6', '#d6493a', '#3a7ad6']), glasses: chance(0.5), shirt: pick(['#3ab0c9', '#f07a3a', '#5ac96a', '#f2d23a']), shirt2: pick(['#1f7a4a', '#2a8a3a', '#f4f4f4']), acc: pick(['#ff5a8a', '#ffd23a', '#ffffff']), pattern: 6, pants: '#c9b48a', pantsLen: 0.42, socks: 1, shoe: pick(['#f2f2f2', '#6a4a2a']), collar: 2, smile: 0.4 }),
  artsy: () => ({ ...base(), archetype: 'artsy', body: pick(['slim', 'lady']), hair: pick(['bob', 'ponytail', 'sidepart', 'long']), hat: chance(0.6) ? 'beret' : null, hatColor: pick(['#2a2a2a', '#b2242a', '#2a3a6a']), glasses: chance(0.5), shirt: pick(['#2a2a2e', '#f2f2ee', '#6a2a3a']), shirt2: '#ffffff', pattern: pick([0, 5]), sleeve: 0.95, pants: pick(['#1c1c22', '#5a4a3a']), shoe: '#1a1a1a', lashes: true, collar: 1 }),
  kid: () => ({ ...base(), archetype: 'kid', body: 'kid', hair: pick(['bowl', 'ponytail', 'sidepart', 'curly', 'bun']), hat: chance(0.25) ? 'cap' : null, hatColor: pick(['#e53a3a', '#3a8ae5', '#f2c23a']), shirt: pick(['#f2c23a', '#e85a5a', '#5ab0e8', '#7ad66a', '#c98af0']), shirt2: pick(['#ffffff', '#2a2a6a']), pattern: pick([0, 1, 3, 5]), pants: pick(['#3a5aa8', '#e8a85a', '#2a2a2a']), pantsLen: pick([0.97, 0.45]), shoe: pick(['#e84a4a', '#f4f4f4', '#3a3a3a']), blush: 1, smile: 0.5, decalFront: chance(0.2) ? 2 : null, collar: 1 }),
};

const VISITOR_WEIGHTS = [['casual', 18], ['office', 14], ['flower', 14], ['stripes', 10], ['grandpa', 8], ['grandma', 7], ['punk', 5], ['tourist', 10], ['artsy', 7], ['kid', 7]];

export function randomVisitorLook(forceArchetype) {
  if (forceArchetype && ARCHETYPES[forceArchetype]) return ARCHETYPES[forceArchetype]();
  const tot = VISITOR_WEIGHTS.reduce((a, b) => a + b[1], 0);
  let r = rnd() * tot;
  for (const [k, w] of VISITOR_WEIGHTS) { r -= w; if (r <= 0) return ARCHETYPES[k](); }
  return ARCHETYPES.casual();
}

export function guardLook(variant = 0) {
  const l = base();
  return {
    ...l, archetype: 'guard', body: 'guard', hair: 'buzz', hat: 'cap', hatColor: '#283377', headset: true, decalBack: 0,
    hairColor: pick(['#3a2416', '#d9b25a', '#2b1d14', '#7a4a2a']),
    shirt: '#f4f5f6', shirt2: '#dfee2e', pants: '#25306b', shoe: '#18181a', vest: 1, collar: 2, sleeve: 0.36, belt: 1,
    smile: -0.15, acc: '#1b1b1e', mustache: variant % 3 === 1, glasses: variant % 4 === 3,
  };
}

// player wardrobe: each outfit copies a visitor archetype (blending in = dressing like the crowd)
export const OUTFITS = [
  { id: 'casual', name: 'Plain Tee', level: 1, desc: 'The most common look in any gallery.', make: () => ({ ...ARCHETYPES.casual(), body: 'man', hair: 'sidepart', hairColor: '#4a2e1a', skin: '#f1c9a5', iris: '#6b3d1f' }) },
  { id: 'office', name: 'Office Worker', level: 2, desc: 'Shirt, tie, zero personality. Perfect.', make: () => ({ ...ARCHETYPES.office(), body: 'man', hair: 'sidepart', hairColor: '#4a2e1a', skin: '#f1c9a5', tie: '#a8282f', shirt: '#f4f4f2', pants: '#262d55', glasses: false, iris: '#6b3d1f' }) },
  { id: 'tourist', name: 'Lost Tourist', level: 4, desc: 'Nobody suspects the guy with the sun hat.', make: () => ({ ...ARCHETYPES.tourist(), body: 'man', hat: 'sunhat', hatColor: '#e9d9a6', shirt: '#3ab0c9', shirt2: '#1f7a4a', acc: '#ff5a8a', skin: '#f1c9a5', glasses: true }) },
  { id: 'stripes', name: 'Stripy Steve', level: 6, desc: 'Green stripes. Very museum.', make: () => ({ ...ARCHETYPES.stripes(), body: 'man', hair: 'none', shirt: '#4f9a3f', shirt2: '#86cf6b', pants: '#232328', skin: '#f1c9a5' }) },
  { id: 'grandpa', name: 'Sweet Grandpa', level: 8, desc: 'Who would ever arrest grandpa?', make: () => ({ ...ARCHETYPES.grandpa(), body: 'elder', mustache: true, glasses: true, skin: '#f1c9a5' }) },
  { id: 'artsy', name: 'Art Student', level: 10, desc: 'Beret on. Opinions loud.', make: () => ({ ...ARCHETYPES.artsy(), body: 'slim', hat: 'beret', hatColor: '#b2242a', shirt: '#2a2a2e', pattern: 0, hair: 'sidepart', skin: '#f1c9a5', glasses: false }) },
  { id: 'punk', name: 'Punk Rocker', level: 13, desc: 'Loud hair, quiet hands.', make: () => ({ ...ARCHETYPES.punk(), body: 'man', hair: 'spiky', hairColor: '#5ee04a', skin: '#f1c9a5' }) },
  { id: 'golden', name: 'The Golden Thief', level: 20, desc: 'Legend outfit. Requires the Mona Pizza.', special: 'mona', make: () => ({ ...ARCHETYPES.office(), archetype: 'golden', body: 'man', hair: 'sidepart', hairColor: '#2b1d14', shirt: '#e6c25a', shirt2: '#fff0b0', pattern: 0, tie: '#1a1a1a', pants: '#1a1a1a', shoe: '#e6c25a', skin: '#f1c9a5', glasses: true, acc: '#c9a23a' }) },
];

export function lookFromOutfit(id) {
  const o = OUTFITS.find(o => o.id === id) || OUTFITS[0];
  const l = o.make();
  l.outfitId = o.id;
  return l;
}
