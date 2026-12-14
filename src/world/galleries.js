// Gallery layouts. Coordinates in meters: x east, z south. Rooms are axis-aligned rects.
// Themes describe floor/wall looks. Every gallery has the same "heist anatomy":
// public galleries, an art studio (easels), a staff security office (drawers with tools),
// a holding cell, a locked storage room, and an outdoor loading dock with the getaway van.

export const THEMES = {
  lobby1: { floor: ['checker', { a: '#eeebe3', b: '#33343b' }], tile: 1.2, wall: ['paint', { color: '#efe6d2' }], upper: '#2a2b31', trim: 'gold', base: '#3a2416' },
  red: { floor: ['slate', { color: '#4b4d56' }], tile: 2.4, wall: ['damask', { color: '#8e1f26' }], upper: '#151518', trim: 'gold', base: '#2a1a12', dado: '#6a141b' },
  green: { floor: ['slate', { color: '#4e5049' }], tile: 2.4, wall: ['damask', { color: '#2f5a3f' }], upper: '#141614', trim: 'gold', base: '#2a1a12', dado: '#1f4030' },
  navy: { floor: ['parquet', { color: '#a8743f' }], tile: 2.0, wall: ['damask', { color: '#23365e' }], upper: '#121318', trim: 'gold', base: '#2a1a12', dado: '#18264a' },
  studio: { floor: ['parquet', { color: '#c49058' }], tile: 2.0, wall: ['paint', { color: '#f3efe6' }], upper: '#d9d2c4', trim: 'white', base: '#9a7a52' },
  office: { floor: ['carpet', { color: '#3d5aa8' }], tile: 2.0, wall: ['paint', { color: '#dfe3e8' }], upper: '#c7ccd3', trim: 'white', base: '#5a6070', staff: true },
  cell: { floor: ['concrete', { color: '#8e959c' }], tile: 3.0, wall: ['paint', { color: '#5aa0d8' }], upper: '#3d6f9a', trim: 'none', base: '#3a4a5a', staff: true },
  storage: { floor: ['concrete', { color: '#9a9a96' }], tile: 3.0, wall: ['paint', { color: '#c9c3b6' }], upper: '#8e887c', trim: 'none', base: '#5a5448', staff: true },
  dock: { floor: ['asphalt', {}], tile: 4.0, wall: ['brick', { color: '#a84a3a' }], upper: '#7a3a2a', trim: 'none', base: '#3a3a3a', outdoor: true },
  // pop
  lobby2: { floor: ['marble', { color: '#f2f1ee', tiles: 2 }], tile: 2.4, wall: ['paint', { color: '#ffffff' }], upper: '#e8e8ec', trim: 'chrome', base: '#d0d0d8' },
  pink: { floor: ['stripesFloor', { a: '#d84aa2', b: '#c63c90' }], tile: 2.0, wall: ['paint', { color: '#f6a8c8' }], upper: '#3cc8d8', trim: 'white', base: '#ffffff' },
  yellow: { floor: ['stripesFloor', { a: '#8a5ad8', b: '#7a4ac8' }], tile: 2.0, wall: ['paint', { color: '#f6e04a' }], upper: '#e8508a', trim: 'white', base: '#ffffff' },
  teal: { floor: ['marble', { color: '#e9f2f2', tiles: 2 }], tile: 2.4, wall: ['paint', { color: '#3cc8c0' }], upper: '#f6e04a', trim: 'white', base: '#ffffff' },
  purple: { floor: ['stripesFloor', { a: '#f2c53a', b: '#e8b82a' }], tile: 2.0, wall: ['paint', { color: '#9a6ae8' }], upper: '#3ab8e8', trim: 'white', base: '#ffffff' },
  white: { floor: ['marble', { color: '#f4f3f0', tiles: 2 }], tile: 2.4, wall: ['paint', { color: '#f4f4f2' }], upper: '#dcdcdf', trim: 'chrome', base: '#c8c8cc' },
  // palace
  lobby3: { floor: ['mosaic', { a: '#c96a3a', b: '#efe2c4', c: '#2f6f78', d: '#8a3a2a' }], tile: 2.4, wall: ['paint', { color: '#efe2c4' }], upper: '#5a2a1a', trim: 'gold', base: '#5a3420' },
  crimson: { floor: ['mosaic', { a: '#b8542a', b: '#f0e4c8', c: '#3a5a8a', d: '#7a2a1a' }], tile: 2.4, wall: ['damask', { color: '#8a1a22' }], upper: '#2a1a14', trim: 'gold', base: '#3a2016', dado: '#5a1018' },
  emerald: { floor: ['mosaic', { a: '#3a7a5a', b: '#f0e8d0', c: '#b8542a', d: '#2a4a3a' }], tile: 2.4, wall: ['damask', { color: '#1f5a46' }], upper: '#14201a', trim: 'gold', base: '#2a1a12', dado: '#143a2e' },
  marbleHall: { floor: ['marble', { color: '#ebe6dc', tiles: 3 }], tile: 3.0, wall: ['paint', { color: '#e6dcc8' }], upper: '#a8987a', trim: 'gold', base: '#8a7a5a' },
  vault: { floor: ['checker', { a: '#2a2a30', b: '#141418' }], tile: 1.5, wall: ['paint', { color: '#2a2d36' }], upper: '#101014', trim: 'gold', base: '#0c0c10', staff: true },
};

function template(o) {
  // o: sizes + themes; returns rooms + doors with the shared heist anatomy
  const { W1 = 14, W2 = 12, W3 = 14, D1 = 12, D2 = 12, DL = 8 } = o;
  const xA = 2, xB = xA + W1, xC = xB + W2, xEnd = xC + W3;
  const zN = 0, zM = zN + D1, zS = zM + D2, zL = zS + DL;
  const rooms = [
    { id: 'lobby', name: o.names.lobby, x0: xB, z0: zS, x1: xC, z1: zL, theme: o.th.lobby, type: 'lobby' },
    { id: 'hallB', name: o.names.hallB, x0: xB, z0: zM, x1: xC, z1: zS, theme: o.th.hallB, type: 'gallery', centerpiece: o.centerB },
    { id: 'hallA', name: o.names.hallA, x0: xA, z0: zM, x1: xB, z1: zS, theme: o.th.hallA, type: 'gallery', centerpiece: o.centerA },
    { id: 'hallC', name: o.names.hallC, x0: xC, z0: zM, x1: xEnd, z1: zS, theme: o.th.hallC, type: 'gallery', centerpiece: o.centerC },
    { id: 'hallD', name: o.names.hallD, x0: xA, z0: zN, x1: xB, z1: zM, theme: o.th.hallD, type: 'gallery', centerpiece: o.centerD },
    { id: 'hallE', name: o.names.hallE, x0: xB, z0: zN, x1: xC + 2, z1: zM, theme: o.th.hallE, type: 'gallery', centerpiece: o.centerE },
    { id: 'studio', name: 'Art Studio', x0: xC + 2, z0: zN, x1: xEnd, z1: zM, theme: 'studio', type: 'studio' },
    { id: 'security', name: 'Security Office', x0: xA, z0: zS, x1: xA + 8, z1: zL, theme: 'office', type: 'security', staff: true },
    { id: 'cell', name: 'Holding Cell', x0: xA + 8, z0: zS, x1: xB, z1: zL, theme: 'cell', type: 'cell', staff: true },
    { id: 'storage', name: 'Storage', x0: xC, z0: zS, x1: xEnd, z1: zL, theme: 'storage', type: 'storage', staff: true },
    { id: 'dock', name: 'Loading Dock', x0: xEnd, z0: zS - 2, x1: xEnd + 13, z1: zL + 4, theme: 'dock', type: 'dock', outdoor: true },
  ];
  const doors = [
    { a: 'lobby', b: 'hallB', w: 4.2, kind: 'arch' },
    { a: 'hallB', b: 'hallA', w: 3.2, kind: 'arch' },
    { a: 'hallB', b: 'hallC', w: 3.2, kind: 'arch' },
    { a: 'hallA', b: 'hallD', w: 3.2, kind: 'arch' },
    { a: 'hallB', b: 'hallE', w: 3.6, kind: 'arch' },
    { a: 'hallC', b: 'studio', w: 3.0, kind: 'arch', at: (xC + 2 + xEnd) / 2 },
    { a: 'hallD', b: 'hallE', w: 3.2, kind: 'arch' },
    { a: 'hallE', b: 'studio', w: 3.0, kind: 'arch' },
    { a: 'hallA', b: 'security', w: 1.3, kind: 'door', staff: true, color: '#3a6ab0', sign: 'STAFF ONLY', at: xA + 4.5 },
    { a: 'security', b: 'cell', w: 1.2, kind: 'cell', staff: true },
    { a: 'lobby', b: 'storage', w: 1.3, kind: 'door', staff: true, locked: true, color: '#7a5a3a', sign: 'STORAGE' },
    { a: 'hallC', b: 'storage', w: 1.3, kind: 'door', staff: true, locked: true, color: '#7a5a3a', sign: 'STAFF ONLY', at: xEnd - 3 },
    { a: 'storage', b: 'dock', w: 1.6, kind: 'door', staff: true, color: '#2f8a4a', sign: 'EXIT' },
  ];
  if (o.vault) {
    rooms.push({ id: 'vault', name: 'The Vault', x0: xB + 3, z0: zN - 8, x1: xC - 1, z1: zN, theme: 'vault', type: 'vault', staff: true });
    doors.push({ a: 'hallE', b: 'vault', w: 1.6, kind: 'door', staff: true, locked: true, vault: true, color: '#8a6a2a', sign: 'VAULT' });
  }
  return { rooms, doors };
}

export const GALLERIES = [
  {
    id: 0, tier: 1, name: 'Pebbleton Town Museum', short: 'Pebbleton', unlockLevel: 1,
    desc: 'A sleepy little museum. Two guards, one of them always yawning.',
    guards: 2, visitors: 44, time: 300, dressCode: ['casual', 'office'],
    ...template({
      names: { lobby: 'Lobby', hallA: 'Green Salon', hallB: 'Statue Court', hallC: 'Blue Room', hallD: 'Old Masters', hallE: 'Grand Gallery' },
      th: { lobby: 'lobby1', hallA: 'green', hallB: 'red', hallC: 'navy', hallD: 'red', hallE: 'red' },
      centerB: 'hero', centerA: 'bust', centerC: 'benches', centerD: 'bust', centerE: 'thinker',
    }),
  },
  {
    id: 1, tier: 2, name: 'Neon Pop Art Center', short: 'Neon Pop', unlockLevel: 4,
    desc: 'Loud colors, louder visitors. Three guards with very good eyesight.',
    guards: 3, visitors: 54, time: 320, dressCode: ['punk', 'artsy'],
    ...template({
      W1: 14, W2: 14, W3: 14, D1: 12, D2: 13,
      names: { lobby: 'Atrium', hallA: 'Pink Room', hallB: 'White Cube', hallC: 'Yellow Room', hallD: 'Teal Room', hallE: 'Purple Hall' },
      th: { lobby: 'lobby2', hallA: 'pink', hallB: 'white', hallC: 'yellow', hallD: 'teal', hallE: 'purple' },
      centerB: 'blob', centerA: 'benches', centerC: 'benches', centerD: 'bronze', centerE: 'benches',
    }),
  },
  {
    id: 2, tier: 3, name: 'Grand Royal Palace Museum', short: 'Royal Palace', unlockLevel: 8,
    desc: 'Marble, mosaics and four elite guards. The legendary Vault hides somewhere inside.',
    guards: 4, visitors: 62, time: 340, dressCode: ['tourist', 'grandpa'], vault: true,
    ...template({
      W1: 15, W2: 14, W3: 15, D1: 13, D2: 13, vault: true,
      names: { lobby: 'Throne Foyer', hallA: 'Emerald Hall', hallB: 'Hall of Kings', hallC: 'Crimson Hall', hallD: 'Royal Portraits', hallE: 'Marble Gallery' },
      th: { lobby: 'lobby3', hallA: 'emerald', hallB: 'crimson', hallC: 'crimson', hallD: 'emerald', hallE: 'marbleHall' },
      centerB: 'hero', centerA: 'thinker', centerC: 'bust', centerD: 'bust', centerE: 'heroes',
    }),
  },
];
