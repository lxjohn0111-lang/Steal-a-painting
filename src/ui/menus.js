import { save, persist, UPGRADES, upgradeCost, upLevel, rankName, nextRank, xpForLevel, addXP, appraise, recordSteal,
  collectionCount, MASTERPIECES, collectionTierCount, formatCash, outfitUnlocked, checkDaily, DAILY } from '../game/progress.js';
import { GALLERIES } from '../world/galleries.js';
import { RARITY, renderPainting, PAINTING_BY_ID } from '../world/paintings.js';
import { OUTFITS } from '../chars/looks.js';
import { sfx, isMuted } from '../audio.js';
import { sdk } from '../sdk.js';

const $ = (s, r = document) => r.querySelector(s);
const wait = (ms) => new Promise(r => setTimeout(r, ms));

// ============================================================================================
// RESULTS + APPRAISAL
export async function showResults(result, app) {
  const root = $('#results');
  root.innerHTML = '';
  root.classList.add('on');
  const busted = result.reason === 'busted';
  const titles = { van: ['ESCAPED!', 'You drove off into the sunset with the loot.'], time: ['CLOSING TIME!', 'The gallery closed. The van left with what you had.'], busted: ['BUSTED!', 'Three strikes. Your lawyer is on the phone…'], quit: ['HEIST ABANDONED', 'You slipped out the back.'] };
  const [T, S] = titles[result.reason] || titles.van;
  root.innerHTML = `<div class="r-intro ${busted ? 'bad' : ''}"><div class="r-big">${T}</div><div class="r-sub">${S}</div></div>`;
  if (!busted) sfx.levelUp(); else sfx.wrong();
  await wait(1700);

  // appraisals
  const keep = busted ? (0.5 + upLevel('lawyer') * 0.12) : 1;
  const apps = result.loot.map(l => ({ ...appraise(l.id), fake: l.fake }));
  let total = 0, fakeBonus = 0;
  root.innerHTML = `
    <div class="r-wrap">
      <div class="r-head">APPRAISAL <small>${result.gallery.name}</small></div>
      <div class="r-cards"></div>
      <div class="r-sum"></div>
    </div>`;
  const cards = $('.r-cards', root);
  if (!apps.length) cards.innerHTML = `<div class="r-empty">No paintings in the van this time.<br><small>Snap → Paint a fake → Cut → Hang → Throw it in the van!</small></div>`;
  for (const a of apps) {
    const c = document.createElement('div');
    c.className = 'r-card';
    c.innerHTML = `<div class="r-cover"><div class="r-q">?</div><div class="r-tap">APPRAISING…</div></div>`;
    cards.appendChild(c);
  }
  let skip = false;
  const skipBtn = document.createElement('button'); skipBtn.className = 'r-skip'; skipBtn.textContent = 'SKIP ▸▸';
  skipBtn.onclick = () => { skip = true; };
  if (apps.length > 1) root.appendChild(skipBtn);
  for (let i = 0; i < apps.length; i++) {
    const a = apps[i];
    const c = cards.children[i];
    c.classList.add('active');
    c.scrollIntoView?.({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    if (!skip) { sfx.drumroll(1.4 + a.rarity * 0.15); await wait(1400 + a.rarity * 150); }
    const R = RARITY[a.rarity];
    const img = renderPainting(a.id).toDataURL('image/jpeg', 0.85);
    let surpr = '';
    if (a.surprise === 'jackpot') surpr = '<div class="r-surp jack">JACKPOT ×3!</div>';
    if (a.surprise === 'fake') surpr = '<div class="r-surp fake">IT WAS A FAKE ALL ALONG!</div>';
    let fb = 0;
    if (a.fake > 0 && a.surprise !== 'fake') fb = Math.round(a.value * a.fake * 0.3 / 10) * 10;
    fakeBonus += fb;
    c.innerHTML = `<div class="r-front" style="--rc:${R.color}">
        <div class="r-rar">${R.name}</div>
        <div class="r-img"><img src="${img}"></div>
        <div class="r-title">${a.title}</div><div class="r-artist">${a.artist}</div>
        <div class="r-cond">Condition: <b>${a.condition.name}</b></div>
        ${surpr}
        <div class="r-val">$0</div>
        ${fb ? `<div class="r-fb">+ ${formatCash(fb)} perfect-crime bonus</div>` : ''}
        ${a.firstTime ? '<div class="r-new">NEW IN COLLECTION!</div>' : ''}
      </div>`;
    c.classList.add('flip', 'rar' + a.rarity);
    sfx.reveal(a.rarity);
    if (a.rarity >= 4) app.confettiScreen?.();
    // count up
    const ve = $('.r-val', c);
    const dur = skip ? 100 : 700 + a.rarity * 200;
    const t0 = performance.now();
    await new Promise(res => {
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / dur);
        ve.textContent = formatCash(a.value * (1 - Math.pow(1 - k, 3)));
        if (k < 1) { if (Math.random() < 0.4) sfx.tick(); requestAnimationFrame(step); } else res();
      };
      step();
    });
    total += a.value;
    recordSteal(a);
    c.classList.remove('active');
    if (!skip) await wait(450);
  }
  skipBtn.remove();

  // contracts
  const doneC = result.contracts.filter(c => c.done);
  const conCash = doneC.reduce((s, c) => s + c.cash, 0);
  const conXP = doneC.reduce((s, c) => s + c.xp, 0);
  let gross = total + fakeBonus;
  const kept = Math.round(gross * keep);
  const lawyerLoss = gross - kept;
  let earned = kept + conCash;
  const xp = Math.round(60 + apps.length * 90 * result.gallery.tier + conXP + apps.filter(a => a.firstTime).length * 120 + (busted ? 0 : 50));
  const sum = $('.r-sum', root);
  sum.innerHTML = `
    <div class="r-lines">
      <div><span>Paintings</span><b>${formatCash(total)}</b></div>
      ${fakeBonus ? `<div><span>Perfect-crime bonus</span><b>+${formatCash(fakeBonus)}</b></div>` : ''}
      ${lawyerLoss ? `<div class="neg"><span>Busted! Lawyer fees</span><b>−${formatCash(lawyerLoss)}</b></div>` : ''}
      <div><span>Contracts (${doneC.length}/${result.contracts.length})</span><b>+${formatCash(conCash)}</b></div>
      <div class="tot"><span>TOTAL</span><b class="r-total">${formatCash(earned)}</b></div>
    </div>
    <div class="r-xp"><div class="r-xplbl"><span class="r-rank"></span><span class="r-xpn">+${xp} XP</span></div><div class="r-xpbar"><div class="r-xpfill"></div></div></div>
    <div class="r-btns">
      ${earned > 0 ? `<button class="btn ad r-double"><span class="adtag">AD</span> DOUBLE IT! <small>+${formatCash(earned)}</small></button>` : ''}
      <button class="btn go r-cont">CONTINUE</button>
    </div>`;
  sum.classList.add('on');
  // XP animation
  const rankE = $('.r-rank', sum), fill = $('.r-xpfill', sum);
  const setBar = () => { rankE.textContent = `LV ${save.level} · ${rankName(save.level)}`; fill.style.width = (save.xp / xpForLevel(save.level) * 100).toFixed(1) + '%'; };
  setBar();
  await wait(400);
  const ups = addXP(xp);
  save.heists++;
  save.totalEarned += earned;
  save.cash += earned;
  save.bestHaul = Math.max(save.bestHaul, earned);
  if (busted) save.busts++;
  persist();
  if (ups.length) {
    fill.style.width = '100%';
    await wait(500);
    for (const L of ups) {
      sfx.levelUp();
      const pop = document.createElement('div'); pop.className = 'r-lvlup';
      const unlocks = [];
      GALLERIES.forEach(g => { if (g.unlockLevel === L) unlocks.push('🏛️ ' + g.name); });
      OUTFITS.forEach(o => { if (o.level === L && !o.special) unlocks.push('👕 ' + o.name); });
      const rn = rankName(L), prev = rankName(L - 1);
      pop.innerHTML = `<div class="r-lvlbig">LEVEL ${L}!</div>${rn !== prev ? `<div class="r-newrank">New rank: <b>${rn}</b></div>` : ''}${unlocks.length ? `<div class="r-unl">UNLOCKED: ${unlocks.join(' · ')}</div>` : ''}`;
      root.appendChild(pop);
      await wait(1900);
      pop.remove();
    }
  }
  setBar();
  sdk.happytime();
  return new Promise(resolve => {
    const dbl = $('.r-double', sum);
    if (dbl) dbl.onclick = async () => {
      dbl.disabled = true;
      const ok = await app.rewardedAd();
      if (ok) {
        save.cash += earned; save.totalEarned += earned; persist();
        $('.r-total', sum).textContent = formatCash(earned * 2);
        dbl.innerHTML = 'DOUBLED! ✔'; sfx.levelUp(); app.confettiScreen?.();
      } else { dbl.innerHTML = 'Ad not available'; }
    };
    $('.r-cont', sum).onclick = () => { sfx.click(); root.classList.remove('on'); root.innerHTML = ''; resolve(); };
  });
}

// ============================================================================================
// HIDEOUT
export function showHideout(app) {
  const root = $('#menu');
  root.classList.add('on');
  let tab = 'heist';
  const render = () => {
    const nr = nextRank(save.level);
    const col = collectionCount();
    const total = MASTERPIECES.length;
    root.innerHTML = `
      <div class="m-top">
        <div class="m-logo">STEAL<span>A</span>PAINTING</div>
        <div class="m-cash">${formatCash(save.cash)}</div>
        <div class="m-rank"><div class="m-lv">${save.level}</div><div><div class="m-rn">${rankName(save.level)}</div><div class="m-xp"><div style="width:${(save.xp / xpForLevel(save.level) * 100).toFixed(1)}%"></div></div><div class="m-nr">${nr ? `Next rank at Lv ${nr[0]}: ${nr[1]}` : 'Max rank!'}</div></div></div>
        <button class="m-sound">${isMuted() ? '🔇' : '🔊'}</button>
      </div>
      <div class="m-body">
        <div class="m-tabs">
          ${['heist', 'upgrades', 'wardrobe', 'collection'].map(t => `<button class="m-tab ${tab === t ? 'on' : ''}" data-t="${t}">${{ heist: '🏛️ HEIST', upgrades: '⬆️ UPGRADES', wardrobe: '👕 WARDROBE', collection: '🖼️ COLLECTION' }[t]}</button>`).join('')}
        </div>
        <div class="m-panel">${panel(tab)}</div>
        <div class="m-goal">${goalCard(col, total)}</div>
      </div>`;
    root.querySelectorAll('.m-tab').forEach(b => b.onclick = () => { tab = b.dataset.t; sfx.click(); render(); });
    $('.m-sound', root).onclick = () => { app.toggleMute(); render(); };
    bind(tab);
  };
  const bind = (t) => {
    if (t === 'heist') {
      root.querySelectorAll('.m-gal').forEach(c => c.onclick = () => {
        const g = GALLERIES[+c.dataset.g];
        if (save.level < g.unlockLevel) { sfx.error(); return; }
        save.gallery = g.id; persist(); sfx.click(); render();
      });
      $('.m-play', root).onclick = () => { sfx.click(); root.classList.remove('on'); root.innerHTML = ''; app.startHeist(save.gallery); };
    }
    if (t === 'upgrades') root.querySelectorAll('.m-up button').forEach(b => b.onclick = () => {
      const u = UPGRADES.find(x => x.id === b.dataset.u);
      const l = upLevel(u.id);
      if (l >= u.max) return;
      const cost = upgradeCost(u, l);
      if (save.cash < cost) { sfx.error(); b.classList.add('no'); setTimeout(() => b.classList.remove('no'), 400); return; }
      save.cash -= cost; save.up[u.id] = l + 1; persist(); sfx.cash(); sfx.levelUp(); render();
    });
    if (t === 'wardrobe') root.querySelectorAll('.m-out').forEach(b => b.onclick = () => {
      const o = OUTFITS.find(x => x.id === b.dataset.o);
      if (!outfitUnlocked(o)) { sfx.error(); return; }
      save.outfit = o.id; persist(); sfx.click(); app.lair?.setOutfit(o.id); render();
    });
  };
  render();
  // daily reward
  const d = checkDaily();
  if (d) {
    const pop = document.createElement('div'); pop.className = 'm-daily';
    pop.innerHTML = `<div class="m-dbox"><div class="m-dt">DAILY LOOT</div><div class="m-days">${DAILY.map((v, i) => `<div class="${i < d.day ? 'got' : ''} ${i === d.day - 1 ? 'now' : ''}"><small>DAY ${i + 1}</small>${formatCash(v)}</div>`).join('')}</div><div class="m-dsub">Come back tomorrow to keep your streak!</div><button class="btn go">COLLECT ${formatCash(d.amount)}</button></div>`;
    document.body.appendChild(pop);
    $('button', pop).onclick = () => { sfx.cash(); sfx.levelUp(); pop.remove(); render(); };
  }
}

function panel(tab) {
  if (tab === 'heist') {
    return `<div class="m-gals">${GALLERIES.map(g => {
      const locked = save.level < g.unlockLevel;
      const [c, t] = g.tier <= 3 ? collectionTierCount(g.tier) : [0, 0];
      return `<div class="m-gal ${save.gallery === g.id ? 'sel' : ''} ${locked ? 'locked' : ''}" data-g="${g.id}">
        <div class="m-gimg g${g.id}"></div>
        <div class="m-gname">${g.name}</div>
        <div class="m-gmeta">${'★'.repeat(g.tier)}${'☆'.repeat(3 - g.tier)} · 👮 ${g.guards} guards · ⏱ ${Math.round((g.time + upLevel('overtime') * 25) / 60 * 10) / 10} min</div>
        <div class="m-gdesc">${g.desc}</div>
        <div class="m-gcol">Masterpieces found: <b>${c}/${t}</b></div>
        ${locked ? `<div class="m-lock">🔒 Reach Lv ${g.unlockLevel}</div>` : ''}
      </div>`;
    }).join('')}</div>
    <button class="btn go big m-play">START HEIST ▸</button>
    <div class="m-tip">${tips[Math.floor(Math.random() * tips.length)]}</div>`;
  }
  if (tab === 'upgrades') {
    return `<div class="m-ups">${UPGRADES.map(u => {
      const l = upLevel(u.id), max = l >= u.max, cost = max ? 0 : upgradeCost(u, l);
      return `<div class="m-up"><div class="m-uic">${u.icon}</div><div class="m-uinfo"><div class="m-uname">${u.name}</div><div class="m-udesc">${u.desc}</div>
        <div class="m-upips">${Array.from({ length: u.max }, (_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div><div class="m-ueff">${u.eff(l)}</div></div>
        <button data-u="${u.id}" class="${max ? 'max' : save.cash >= cost ? 'can' : ''}">${max ? 'MAX' : formatCash(cost)}</button></div>`;
    }).join('')}</div>`;
  }
  if (tab === 'wardrobe') {
    return `<div class="m-dress">Today's dress codes: ${GALLERIES.map(g => `<span>${g.short}: <b>${g.dressCode.map(id => OUTFITS.find(o => o.id === id)?.name).join(' / ')}</b></span>`).join(' ')}<br><small>Match a gallery's dress code and guards notice you less.</small></div>
      <div class="m-outs">${OUTFITS.map(o => {
      const un = outfitUnlocked(o);
      return `<div class="m-out ${save.outfit === o.id ? 'sel' : ''} ${un ? '' : 'locked'}" data-o="${o.id}"><div class="m-oic o-${o.id}"></div><div class="m-oname">${o.name}</div><div class="m-odesc">${o.desc}</div>${un ? (save.outfit === o.id ? '<div class="m-otag">WEARING</div>' : '') : `<div class="m-lock">🔒 ${o.special ? 'MONA PIZZA' : 'LV ' + o.level}</div>`}</div>`;
    }).join('')}</div>`;
  }
  if (tab === 'collection') {
    const tiers = [1, 2, 3, 4];
    return `<div class="m-colhead">Every masterpiece has a hidden rarity. Steal them all to learn their worth!</div>${tiers.map(t => {
      const list = MASTERPIECES.filter(p => p.tier === t);
      return `<div class="m-coltier"><div class="m-ctn">${t === 4 ? '👑 THE VAULT' : GALLERIES[t - 1].name} <small>${list.filter(p => save.col[p.id]).length}/${list.length}</small></div><div class="m-cgrid">${list.map(p => {
        const c = save.col[p.id];
        if (!c) return `<div class="m-cp unk"><div class="m-cimg">?</div><div class="m-ct">???</div></div>`;
        const R = RARITY[Math.max(0, c.best)];
        return `<div class="m-cp" style="--rc:${R.color}"><div class="m-cimg"><img src="${thumb(p.id)}"></div><div class="m-ct">${p.title}</div><div class="m-cr">${R.name} · best ${formatCash(c.value)}</div></div>`;
      }).join('')}</div></div>`;
    }).join('')}<div class="m-colfoot">Lesser works stolen: <b>${save.lesser}</b> · Total stolen: <b>${save.totalStolen}</b> · Best haul: <b>${formatCash(save.bestHaul)}</b></div>`;
  }
  return '';
}
const thumbs = {};
function thumb(id) { return thumbs[id] ||= renderPainting(id).toDataURL('image/jpeg', 0.7); }

function goalCard(col, total) {
  const steps = [
    { t: 'Reach Level 8', done: save.level >= 8 },
    { t: 'Unlock the Royal Palace', done: save.level >= 8 },
    { t: 'Find the Vault Keycard', done: save.mona },
    { t: 'Steal THE MONA PIZZA', done: save.mona },
  ];
  const pct = Math.round(col / total * 100);
  return `<div class="g-card">
    <div class="g-lbl">LEGENDARY GOAL</div>
    <div class="g-img"><img src="${thumb('monapizza')}" class="${save.mona ? '' : 'veil'}"><div class="g-q">${save.mona ? '' : '?'}</div></div>
    <div class="g-name">THE MONA PIZZA</div>
    <div class="g-desc">Worth more than every other painting combined. Rumored to sleep in the Royal Palace Vault. Reward: <b>The Golden Thief</b> outfit.</div>
    <div class="g-steps">${steps.map(s => `<div class="${s.done ? 'done' : ''}">${s.done ? '✔' : '○'} ${s.t}</div>`).join('')}</div>
    <div class="g-col"><div class="g-cl">MASTERPIECE COLLECTION <b>${col}/${total}</b></div><div class="g-bar"><div style="width:${pct}%"></div></div><div class="g-cs">${pct}% complete${pct < 100 ? ' — every heist could be the one' : ' — LEGEND!'}</div></div>
  </div>`;
}

const tips = [
  'Tip: Guards cannot see through crowds. Stand behind 2+ visitors to vanish.',
  'Tip: Snapping photos is normal museum behavior. Running is not.',
  'Tip: A better fake = fewer guards noticing = a bigger perfect-crime bonus.',
  'Tip: Pickpocket a guard from BEHIND to get the Staff Key.',
  'Tip: If a guard loses you, he might grab someone who looks like you. Oops!',
  'Tip: Throw the rolled painting straight into the van — security never checks the Loading Dock.',
  'Tip: During a dance party, press G. Not dancing is VERY suspicious.',
  'Tip: Junk or masterpiece? You only find out at the appraisal. That\'s the fun.',
  'Tip: Sit on a bench or examine a statue to look like a regular visitor.',
];

// pause menu
export function showPause(app) {
  const root = $('#pause');
  root.classList.add('on');
  root.innerHTML = `<div class="pz-box"><div class="pz-t">PAUSED</div>
    <button class="btn go pz-res">RESUME</button>
    <button class="btn pz-snd">${isMuted() ? '🔇 SOUND OFF' : '🔊 SOUND ON'}</button>
    <div class="pz-sens">MOUSE SENSITIVITY <input type="range" min="0.3" max="2.5" step="0.05" value="${save.sens || 1}"></div>
    <div class="pz-keys"><b>WASD</b> move · <b>SHIFT</b> run · <b>MOUSE</b> look · <b>E</b> interact (hold for actions) · <b>1-3</b> items · <b>F</b> hold to throw · <b>X</b> drop · <b>C</b> hand over · <b>G</b> dance · <b>Q</b> sit</div>
    <button class="btn bad pz-quit">LEAVE HEIST</button></div>`;
  $('.pz-res', root).onclick = () => { sfx.click(); app.resume(); };
  $('.pz-snd', root).onclick = () => { app.toggleMute(); $('.pz-snd', root).textContent = isMuted() ? '🔇 SOUND OFF' : '🔊 SOUND ON'; };
  $('.pz-sens input', root).oninput = (e) => { save.sens = +e.target.value; persist(); app.setSens(save.sens); };
  $('.pz-quit', root).onclick = () => { sfx.click(); app.quitHeist(); };
}
export function hidePause() { const r = $('#pause'); r.classList.remove('on'); r.innerHTML = ''; }
