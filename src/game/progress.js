// Persistent progression: cash, XP / thief rank, upgrades, wardrobe, collection, daily streak.
import { sdk } from '../sdk.js';
import { PAINTINGS, PAINTING_BY_ID, RARITY, TIER_MULT } from '../world/paintings.js';
import { GALLERIES } from '../world/galleries.js';
import { OUTFITS } from '../chars/looks.js';

const KEY = 'sap_save_v1';

export const RANKS = [
  [1, 'Nervous Newbie'], [3, 'Sneaky Snacker'], [5, 'Frame Fiddler'], [8, 'Canvas Bandit'],
  [12, 'Gallery Ghost'], [16, 'Master Forger'], [20, 'Art Phantom'], [25, 'Legend of the Louvrish'],
];
export function rankName(level) { let n = RANKS[0][1]; for (const [l, name] of RANKS) if (level >= l) n = name; return n; }
export function nextRank(level) { return RANKS.find(r => r[0] > level) || null; }
export function xpForLevel(l) { return Math.round(250 + l * 180 + l * l * 22); }

export const UPGRADES = [
  { id: 'quick', name: 'Quick Hands', icon: '✋', max: 5, base: 2500, desc: 'Cut, hang and pickpocket faster.', eff: l => `${Math.round(l * 12)}% faster` },
  { id: 'mustache', name: 'Fake Mustache', icon: '🥸', max: 5, base: 4000, desc: 'Guards get suspicious more slowly.', eff: l => `${Math.round(l * 9)}% less suspicion` },
  { id: 'sneakers', name: 'Comfy Sneakers', icon: '👟', max: 5, base: 3000, desc: 'Run faster. Running looks less weird.', eff: l => `+${l * 6}% speed` },
  { id: 'steady', name: 'Steady Fingers', icon: '🖐️', max: 5, base: 6000, desc: 'Your forgeries look more convincing.', eff: l => `+${l * 3}% likeness` },
  { id: 'rabbit', name: 'Lucky Rabbit Foot', icon: '🐇', max: 5, base: 12000, desc: 'Better odds of mint condition and jackpots.', eff: l => `+${l * 4}% luck` },
  { id: 'overtime', name: 'Overtime Pass', icon: '⏱️', max: 4, base: 5000, desc: 'The gallery closes later.', eff: l => `+${l * 25}s per heist` },
  { id: 'lawyer', name: 'Good Lawyer', icon: '💼', max: 4, base: 8000, desc: 'Keep more loot when you get busted.', eff: l => `keep ${50 + l * 12}%` },
  { id: 'tracing', name: 'Tracing Paper', icon: '📜', max: 1, base: 15000, desc: 'See a faint outline of the photo while painting.', eff: l => (l ? 'owned' : 'not owned') },
];
export function upgradeCost(u, lvl) { return Math.round(u.base * Math.pow(2.35, lvl) / 100) * 100; }

export const DAILY = [500, 900, 1500, 2500, 4000, 6000, 10000];

function fresh() {
  return {
    v: 1, cash: 0, xp: 0, level: 1, heists: 0, totalStolen: 0, totalEarned: 0, bestHaul: 0, busts: 0,
    up: {}, outfit: 'casual', outfits: ['casual'], gallery: 0,
    col: {}, // id -> { n: times stolen, best: rarity, value }
    lastDay: null, streak: 0, tutorial: 0, muted: false, sens: 1, firstPlay: Date.now(),
    lesser: 0, mona: false, seenRanks: 1,
  };
}

export const save = fresh();

export async function loadSave() {
  try {
    const s = await sdk.getItem(KEY);
    if (s) Object.assign(save, fresh(), JSON.parse(s));
  } catch (e) { /* corrupt save: start fresh */ }
  return save;
}
let saveTimer = 0;
export function persist() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { sdk.setItem(KEY, JSON.stringify(save)); } catch (e) { /* */ } }, 200);
}

export const upLevel = (id) => save.up[id] || 0;

export function addXP(n) {
  save.xp += n;
  const ups = [];
  while (save.xp >= xpForLevel(save.level)) {
    save.xp -= xpForLevel(save.level);
    save.level++;
    ups.push(save.level);
  }
  return ups;
}

// ---- unlocks ----
export function unlockedGalleries() { return GALLERIES.filter(g => save.level >= g.unlockLevel || save.heists === 0 && g.id === 0); }
export function outfitUnlocked(o) { if (o.special === 'mona') return save.mona; return save.level >= o.level; }

// ---- collection ----
export const MASTERPIECES = PAINTINGS.filter(p => !p.lesser);
export function collectionCount() { return MASTERPIECES.filter(p => save.col[p.id]).length; }
export function collectionTierCount(tier) { const l = MASTERPIECES.filter(p => p.tier === tier); return [l.filter(p => save.col[p.id]).length, l.length]; }

// ---- appraisal: the luck factor ----
// Rarity is hidden until the appraisal. Condition and jackpots add a second roll of the dice.
export function appraise(paintingId, likenessOfFakeLeft, rng = Math.random) {
  const p = PAINTING_BY_ID[paintingId];
  let rarity = p.rarity;
  const luck = upLevel('rabbit') * 0.04;
  // condition
  const condRoll = rng() + luck;
  const condition = condRoll > 0.96 ? { name: 'MINT', mult: 1.5 } : condRoll > 0.7 ? { name: 'EXCELLENT', mult: 1.2 } : condRoll > 0.3 ? { name: 'GOOD', mult: 1.0 } : condRoll > 0.08 ? { name: 'SCRATCHED', mult: 0.75 } : { name: 'COFFEE STAIN', mult: 0.5 };
  // rare surprises
  let surprise = null;
  const sr = rng();
  if (sr < 0.025 + luck * 0.5) { surprise = 'jackpot'; }
  else if (sr > 0.985 && rarity >= 2) { surprise = 'fake'; }
  const R = RARITY[Math.min(5, rarity)];
  let base = R.min + (R.max - R.min) * Math.pow(rng(), 1.6);
  base *= TIER_MULT[p.tier] || 1;
  let value = base * condition.mult;
  if (surprise === 'jackpot') value *= 3;
  if (surprise === 'fake') value = 25 + rng() * 60;
  value = Math.max(10, Math.round(value / 10) * 10);
  return { id: paintingId, rarity: surprise === 'fake' ? 0 : rarity, condition, surprise, value, title: p.title, artist: p.artist, tier: p.tier, lesser: !!p.lesser, firstTime: !p.lesser && !save.col[paintingId] };
}

export function recordSteal(a) {
  save.totalStolen++;
  if (a.lesser) { save.lesser++; return; }
  const c = save.col[a.id] || { n: 0, best: -1, value: 0 };
  c.n++; c.best = Math.max(c.best, a.rarity); c.value = Math.max(c.value, a.value);
  save.col[a.id] = c;
  if (a.id === 'monapizza') save.mona = true;
}

// ---- daily streak ----
export function checkDaily() {
  const today = new Date().toISOString().slice(0, 10);
  if (save.lastDay === today) return null;
  const y = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  save.streak = save.lastDay === y ? Math.min(7, save.streak + 1) : 1;
  save.lastDay = today;
  const amt = DAILY[save.streak - 1];
  save.cash += amt;
  persist();
  return { day: save.streak, amount: amt };
}

// ---- contracts ----
const CONTRACT_POOL = [
  { id: 'steal1', text: 'Steal a painting', need: 1, stat: 'stolen', cash: 1200, xp: 120 },
  { id: 'steal2', text: 'Steal 2 paintings', need: 2, stat: 'stolen', cash: 3000, xp: 220, minLevel: 2 },
  { id: 'steal3', text: 'Steal 3 paintings', need: 3, stat: 'stolen', cash: 6000, xp: 380, minLevel: 5 },
  { id: 'forge70', text: 'Hang a fake with 70%+ likeness', need: 1, stat: 'goodFake', cash: 1800, xp: 160 },
  { id: 'frame', text: 'Get a guard to grab an innocent', need: 1, stat: 'wrongGrab', cash: 2200, xp: 200 },
  { id: 'pickpocket', text: 'Pickpocket a guard', need: 1, stat: 'pickpocket', cash: 1500, xp: 140 },
  { id: 'clean', text: 'Finish without getting caught', need: 1, stat: 'clean', cash: 2500, xp: 220 },
  { id: 'photos', text: 'Snap 4 paintings', need: 4, stat: 'photos', cash: 600, xp: 80 },
  { id: 'dance', text: 'Dance with the crowd', need: 1, stat: 'dance', cash: 900, xp: 100 },
  { id: 'escape', text: 'Escape from the holding cell', need: 1, stat: 'escape', cash: 1600, xp: 160 },
  { id: 'longthrow', text: 'Throw a painting into the van from 5m+', need: 1, stat: 'longThrow', cash: 1800, xp: 160 },
  { id: 'bench', text: 'Sit on a bench next to a guard', need: 1, stat: 'benchGuard', cash: 900, xp: 90 },
  { id: 'handover', text: 'Hand an item to a stranger', need: 1, stat: 'handover', cash: 800, xp: 90 },
];
export function rollContracts(gal, rng = Math.random) {
  const pool = CONTRACT_POOL.filter(c => !c.minLevel || save.level >= c.minLevel);
  const out = [];
  const stealOnes = pool.filter(c => c.stat === 'stolen');
  out.push({ ...stealOnes[Math.min(stealOnes.length - 1, Math.floor(rng() * Math.min(stealOnes.length, 1 + save.level / 4)))] });
  const rest = pool.filter(c => c.stat !== 'stolen');
  while (out.length < 3) {
    const c = rest.splice(Math.floor(rng() * rest.length), 1)[0];
    out.push({ ...c });
  }
  const m = TIER_MULT[gal.tier] || 1;
  for (const c of out) { c.cash = Math.round(c.cash * (0.8 + m * 0.6) / 50) * 50; c.prog = 0; c.done = false; }
  return out;
}

export function formatCash(n) {
  n = Math.round(n);
  if (n >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + 'M';
  if (n >= 1e4) return '$' + (n / 1e3).toFixed(n >= 1e5 ? 0 : 1) + 'K';
  return '$' + n.toLocaleString('en-US');
}

export function allOutfits() { return OUTFITS; }
