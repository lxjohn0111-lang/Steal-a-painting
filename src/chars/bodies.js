// Body type definitions. Each body is sculpted as a single smooth surface.
// Character faces +Z, feet on y=0. Units: meters.

export function makeBody(o) {
  const s = o.scale ?? 1;
  const S = (v) => v.map(x => x * s);
  const d = {
    id: o.id,
    scale: s,
    // legs
    hip: S([o.hipX ?? 0.13, o.legH ?? 0.40, 0]),
    knee: S([o.kneeX ?? 0.135, (o.legH ?? 0.40) * 0.55, 0.012]),
    ankle: S([o.ankleX ?? 0.14, 0.085, 0]),
    legR: (o.legR ?? [0.108, 0.092, 0.08]).map(x => x * s),
    shoe: { c: S([o.ankleX ?? 0.14, 0.056, 0.045]), r: S(o.shoeR ?? [0.09, 0.062, 0.138]) },
    // torso
    pelvis: { c: S([0, (o.legH ?? 0.40) + 0.10, -0.01]), r: S(o.pelvisR ?? [0.30, 0.17, 0.24]) },
    belly: { c: S([0, o.bellyY ?? 0.70, o.bellyZ ?? 0.03]), r: S(o.bellyR ?? [0.37, 0.34, 0.33]) },
    chest: { c: S([0, o.chestY ?? 0.93, -0.01]), r: S(o.chestR ?? [0.33, 0.24, 0.27]) },
    bust: o.bust ? { c: S([0.1, (o.chestY ?? 0.93) - 0.04, 0.2]), r: S([0.12, 0.10, 0.09]) } : null,
    // head (merges with the body - no neck, bean shaped)
    head: { c: S([0, o.headY ?? 1.27, o.headZ ?? 0.02]), r: S(o.headR ?? [0.285, 0.30, 0.275]) },
    jaw: { c: S([0, (o.headY ?? 1.27) - 0.12, (o.headZ ?? 0.02) + 0.03]), r: S(o.jawR ?? [0.27, 0.16, 0.24]) },
    nose: { c: S([0, (o.headY ?? 1.27) - 0.035, (o.headZ ?? 0.02) + (o.headR ? o.headR[2] : 0.275) + 0.005]), r: S(o.noseR ?? [0.036, 0.034, 0.032]) },
    ear: { c: S([(o.headR ? o.headR[0] : 0.285) - 0.012, (o.headY ?? 1.27) - 0.02, (o.headZ ?? 0.02) - 0.02]), r: S([0.034, 0.066, 0.05]) },
    // arms (hang outward around the belly)
    shoulder: S(o.shoulder ?? [0.30, 0.99, -0.01]),
    elbow: S(o.elbow ?? [0.485, 0.755, -0.025]),
    wrist: S(o.wrist ?? [0.51, 0.52, 0.01]),
    armR: (o.armR ?? [0.08, 0.068, 0.06]).map(x => x * s),
    handR: S(o.handR ?? [0.05, 0.088, 0.07]),
    eyeR: (o.eyeR ?? 0.094) * s,
    eyeSpread: o.eyeSpread ?? 0.36,
    eyeLift: o.eyeLift ?? 0.12,
    mouthDrop: o.mouthDrop ?? -0.36,
    waistY: (o.waistY ?? 0.50) * s,
    shoeY: 0.115 * s,
    female: !!o.female,
    kid: !!o.kid,
  };
  // bone rest positions (world, bind pose)
  d.bones = {
    root: [0, 0, 0],
    hips: [0, d.pelvis.c[1], 0],
    spine: [0, d.belly.c[1] + 0.06 * s, 0],
    head: [0, d.head.c[1] - d.head.r[1] * 0.55, d.head.c[2]],
    armL: d.shoulder.slice(), foreL: d.elbow.slice(), handL: d.wrist.slice(),
    armR: [-d.shoulder[0], d.shoulder[1], d.shoulder[2]],
    foreR: [-d.elbow[0], d.elbow[1], d.elbow[2]],
    handR: [-d.wrist[0], d.wrist[1], d.wrist[2]],
    legL: d.hip.slice(), shinL: d.knee.slice(), footL: d.ankle.slice(),
    legR: [-d.hip[0], d.hip[1], d.hip[2]],
    shinR: [-d.knee[0], d.knee[1], d.knee[2]],
    footR: [-d.ankle[0], d.ankle[1], d.ankle[2]],
    browL: [0, 0, 0], browR: [0, 0, 0], // filled in after eyes are seated
  };
  d.height = d.head.c[1] + d.head.r[1];
  return d;
}

export const BODIES = {
  man: makeBody({ id: 'man' }),
  lady: makeBody({
    id: 'lady', female: true, scale: 0.97,
    bellyR: [0.355, 0.33, 0.31], pelvisR: [0.315, 0.18, 0.245], chestR: [0.32, 0.24, 0.26],
    headR: [0.28, 0.295, 0.27], eyeR: 0.096, bust: true,
  }),
  big: makeBody({
    id: 'big', scale: 1.04,
    bellyR: [0.41, 0.37, 0.37], bellyY: 0.71, bellyZ: 0.05, chestR: [0.35, 0.25, 0.28],
    elbow: [0.53, 0.76, -0.02], wrist: [0.55, 0.53, 0.02], shoulder: [0.31, 1.0, -0.01],
    headR: [0.29, 0.30, 0.28],
  }),
  slim: makeBody({
    id: 'slim', scale: 1.0, legH: 0.46,
    bellyR: [0.31, 0.32, 0.27], bellyY: 0.76, chestR: [0.30, 0.24, 0.24], chestY: 0.99,
    pelvisR: [0.26, 0.16, 0.21], headY: 1.33, headR: [0.27, 0.295, 0.265],
    shoulder: [0.28, 1.05, -0.01], elbow: [0.43, 0.81, -0.025], wrist: [0.455, 0.575, 0.01],
    waistY: 0.56,
  }),
  elder: makeBody({
    id: 'elder', scale: 0.96, legH: 0.37,
    bellyR: [0.38, 0.35, 0.35], bellyY: 0.68, bellyZ: 0.05, chestY: 0.91,
    headY: 1.24, headZ: 0.07, headR: [0.28, 0.29, 0.27],
    shoulder: [0.30, 0.97, 0.0], elbow: [0.5, 0.74, 0.0], wrist: [0.52, 0.5, 0.04],
    eyeR: 0.085, waistY: 0.48,
  }),
  kid: makeBody({
    id: 'kid', kid: true, scale: 0.66, legH: 0.36,
    bellyR: [0.36, 0.33, 0.32], headR: [0.32, 0.33, 0.30], headY: 1.29, eyeR: 0.112,
    shoulder: [0.30, 0.98, -0.01], elbow: [0.47, 0.76, -0.02], wrist: [0.5, 0.55, 0.01],
  }),
  guard: makeBody({
    id: 'guard', scale: 1.06,
    bellyR: [0.39, 0.35, 0.35], bellyZ: 0.04, chestR: [0.35, 0.25, 0.28],
    shoulder: [0.31, 1.0, -0.01], elbow: [0.51, 0.76, -0.02], wrist: [0.535, 0.53, 0.02],
    eyeR: 0.088,
  }),
};
