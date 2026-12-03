// Cálculo de atributos dos campeões (base + nível + itens + buffs)
import { ITEMS } from '../../shared/items.js';
import { MIN_ATTACK_SPEED, MAX_ATTACK_SPEED, MAX_HASTE } from '../../shared/constants.js';

// Fórmula de crescimento estilo MOBA clássico (crescimento acelera levemente)
export function growth(base, per, level) {
  const L = level - 1;
  return base + per * L * (0.7025 + 0.0175 * L);
}

export function resistMult(resist) {
  return resist >= 0 ? 100 / (100 + resist) : 2 - 100 / (100 - resist);
}

export function computeChampionStats(u, game) {
  const b = u.champ.base;
  const lvl = u.level;
  const s = {
    maxHp: growth(b.hp, b.hpL, lvl),
    maxMp: growth(b.mp, b.mpL, lvl),
    hpRegen: growth(b.hpRegen, b.hpRegenL, lvl) / 5,   // por segundo
    mpRegen: growth(b.mpRegen, b.mpRegenL, lvl) / 5,
    baseAd: growth(b.ad, b.adL, lvl),
    ad: 0, ap: 0,
    armor: growth(b.armor, b.armorL, lvl),
    mr: growth(b.mr, b.mrL, lvl),
    asBonus: growth(0, b.asL, lvl),  // em %
    ms: b.ms, msPct: 0,
    range: b.range,
    haste: 0, crit: 0, lifesteal: 0, apen: 0, mpen: 0,
    slow: 0,
  };
  s.ad = s.baseAd;
  // Itens
  for (const slot of u.items) {
    if (!slot) continue;
    const it = ITEMS[slot.id];
    if (!it || !it.stats) continue;
    const st = it.stats;
    if (st.ad) s.ad += st.ad;
    if (st.ap) s.ap += st.ap;
    if (st.hp) s.maxHp += st.hp;
    if (st.mp) s.maxMp += st.mp;
    if (st.armor) s.armor += st.armor;
    if (st.mr) s.mr += st.mr;
    if (st.as) s.asBonus += st.as;
    if (st.ms) s.ms += st.ms;
    if (st.msPct) s.msPct += st.msPct;
    if (st.haste) s.haste += st.haste;
    if (st.crit) s.crit += st.crit;
    if (st.lifesteal) s.lifesteal += st.lifesteal;
    if (st.apen) s.apen = 1 - (1 - s.apen) * (1 - st.apen);
    if (st.mpen) s.mpen = 1 - (1 - s.mpen) * (1 - st.mpen);
    if (st.hpRegen) s.hpRegen += st.hpRegen;
    if (st.mpRegen) s.mpRegen += st.mpRegen;
  }
  applyBuffStats(u, s);
  // Buffs de time
  if (game) {
    const colosso = u.buffs.find(x => x.id === 'colosso');
    if (colosso) { s.ad += 30; s.ap += 45; }
    const arcana = u.buffs.find(x => x.id === 'arcana');
    if (arcana) { s.haste += 20; s.mpRegen += s.maxMp * 0.01; }
    if (u.champ.id === 'ventania') s.msPct += 0.05;
  }
  s.crit = Math.min(100, s.crit);
  s.haste = Math.min(MAX_HASTE, s.haste);
  s.as = Math.max(MIN_ATTACK_SPEED, Math.min(MAX_ATTACK_SPEED, b.as * (1 + s.asBonus / 100)));
  s.ms = Math.max(110, (s.ms) * (1 + s.msPct) * (1 - s.slow));
  s.bonusAd = s.ad - s.baseAd;
  return s;
}

export function applyBuffStats(u, s) {
  let slow = 0;
  for (const bf of u.buffs) {
    if (bf.ad) s.ad += bf.ad;
    if (bf.ap) s.ap += bf.ap;
    if (bf.armor) s.armor += bf.armor;
    if (bf.mr) s.mr += bf.mr;
    if (bf.as) s.asBonus = (s.asBonus ?? 0) + bf.as;
    if (bf.msPct) s.msPct = (s.msPct ?? 0) + bf.msPct;
    if (bf.haste) s.haste = (s.haste ?? 0) + bf.haste;
    if (bf.slow && bf.slow > slow) slow = bf.slow;
  }
  s.slow = Math.min(0.9, slow);
}

// Recarga real considerando Aceleração de Habilidade
export function cooldownWithHaste(cd, haste) {
  return cd * 100 / (100 + haste);
}
