// Gera textos de dica (tooltips) a partir dos dados do jogo
import { ITEMS, formatStat, TIER_NAMES } from '@shared/items.js';
import { SPELLS } from '@shared/spells.js';

const TYPE_NAMES = {
  skillshot: 'Projétil', line: 'Raio em linha', cone: 'Cone', ground: 'Área no chão', self: 'Área ao redor',
  targeted: 'Alvo único', dash: 'Avanço', blink: 'Teleporte', leap: 'Salto no alvo', buff: 'Fortalecimento', global: 'Global',
};
const DMG = { phys: 'físico', magic: 'mágico', true: 'verdadeiro' };

export function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function ranks(v, rank) {
  if (!Array.isArray(v)) return `<b>${v}</b>`;
  return v.map((x, i) => i === rank - 1 ? `<b class="cur">${x}</b>` : `<span>${x}</span>`).join('/');
}
function ratios(ef) {
  const out = [];
  if (ef.ad) out.push(`<i class="ad">+${Math.round(ef.ad * 100)}% DA</i>`);
  if (ef.bonusAd) out.push(`<i class="ad">+${Math.round(ef.bonusAd * 100)}% DA bônus</i>`);
  if (ef.ap) out.push(`<i class="ap">+${Math.round(ef.ap * 100)}% PH</i>`);
  if (ef.selfHp) out.push(`<i class="hp">+${Math.round(ef.selfHp * 100)}% da vida máx.</i>`);
  if (ef.missingHp) out.push(`<i class="hp">+${Math.round(ef.missingHp * 100)}% da vida que falta do alvo</i>`);
  return out.length ? ` (${out.join(' ')})` : '';
}

function effectLines(effects, rank, prefix = '') {
  const lines = [];
  for (const ef of effects || []) {
    switch (ef.t) {
      case 'dmg': lines.push(`${prefix}Dano ${DMG[ef.type]}: ${ranks(ef.base, rank)}${ratios(ef)}`); break;
      case 'slow': lines.push(`${prefix}Lentidão: ${Array.isArray(ef.pct) ? ranks(ef.pct.map(p => Math.round(p * 100) + '%'), rank) : Math.round(ef.pct * 100) + '%'} por ${ef.dur}s`); break;
      case 'stun': lines.push(`${prefix}Atordoa por ${ranks(ef.dur, rank)}s`); break;
      case 'root': lines.push(`${prefix}Prende (raiz) por ${ranks(ef.dur, rank)}s`); break;
      case 'knockup': lines.push(`${prefix}Arremessa para o alto por ${ef.dur}s`); break;
      case 'knockback': lines.push(`${prefix}Empurra para longe`); break;
      case 'pull': lines.push(`${prefix}Puxa o alvo até você`); break;
      case 'silence': lines.push(`${prefix}Silencia por ${ef.dur}s`); break;
      case 'heal': lines.push(`${prefix}Cura: ${ranks(ef.base, rank)}${ratios(ef)}`); break;
      case 'shield': lines.push(`${prefix}Escudo: ${ranks(ef.base, rank)}${ratios(ef)} por ${ef.dur}s`); break;
      case 'buff': {
        const parts = [];
        if (ef.as) parts.push(`+${ranks(ef.as, rank)}% vel. de ataque`);
        if (ef.msPct) parts.push(`+${Math.round(ef.msPct * 100)}% vel. de movimento`);
        if (ef.armor) parts.push(`+${ranks(ef.armor, rank)} armadura`);
        if (ef.mr) parts.push(`+${ranks(ef.mr, rank)} resist. mágica`);
        if (ef.stealth) parts.push('invisibilidade');
        if (ef.empower) parts.push(`próximo ataque causa +${ranks(ef.empower.base, rank)}${ratios(ef.empower)} de dano`);
        if (parts.length) lines.push(`${prefix}${parts.join(', ')} por ${ef.dur}s`);
        break;
      }
      case 'mark': lines.push(`${prefix}Explode após ${ef.dur}s: ${ranks(ef.base, rank)}${ratios(ef)} + ${Math.round(ef.stored * 100)}% do dano causado no período`); break;
    }
  }
  return lines;
}

export function abilityTooltip(champ, slot, rank = 0) {
  const ab = champ.abilities[slot];
  const r = Math.max(1, rank);
  const lines = [
    ...effectLines(ab.effects, r),
    ...effectLines(ab.allyEffects, r, 'Aliados — '),
    ...effectLines(ab.selfEffects, r, 'Você — '),
  ];
  if (ab.zone) lines.push(...effectLines(ab.zone.effects, r, `A cada ${ab.zone.tick}s por ${ab.zone.duration}s — `));
  const cost = Array.isArray(ab.cost) ? ranks(ab.cost, r) : ab.cost;
  const cd = ranks(ab.cd, r);
  return `
    <div class="tt-head"><span class="tt-key">${slot}</span><b>${esc(ab.name)}</b><span class="tt-type">${TYPE_NAMES[ab.type] || ''}</span></div>
    <div class="tt-meta">Custo: ${cost} mana · Recarga: ${cd}s${ab.range ? ` · Alcance: ${ab.range}` : ''}${rank ? ` · Nível ${rank}` : ''}</div>
    <p>${esc(ab.desc)}</p>
    <ul>${lines.map(l => `<li>${l}</li>`).join('')}</ul>`;
}

export function passiveTooltip(champ) {
  return `<div class="tt-head"><span class="tt-key">P</span><b>${esc(champ.passive.name)}</b><span class="tt-type">Passiva</span></div><p>${esc(champ.passive.desc)}</p>`;
}

export function itemTooltip(id, costNow) {
  const it = ITEMS[id];
  if (!it) return '';
  const stats = Object.entries(it.stats || {}).map(([k, v]) => `<li>${formatStat(k, v)}</li>`).join('');
  const from = (it.from || []).map(c => `${ITEMS[c].icon} ${esc(ITEMS[c].name)}`).join(' + ');
  return `
    <div class="tt-head"><span class="tt-icon">${it.icon}</span><b>${esc(it.name)}</b><span class="tt-type">${TIER_NAMES[it.tier] || ''}</span></div>
    <div class="tt-meta">Custo total: ${it.cost} 🪙${costNow !== undefined && costNow !== it.cost ? ` · Para você: <b>${costNow}</b>` : ''}</div>
    ${stats ? `<ul>${stats}</ul>` : ''}
    ${it.desc ? `<p>${esc(it.desc)}</p>` : ''}
    ${from ? `<div class="tt-from">Receita: ${from}</div>` : ''}`;
}

export function spellTooltip(id) {
  const s = SPELLS[id];
  if (!s) return '';
  return `<div class="tt-head"><span class="tt-icon">${s.icon}</span><b>${esc(s.name)}</b></div><div class="tt-meta">Recarga: ${s.cd}s</div><p>${esc(s.desc)}</p>`;
}
