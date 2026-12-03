// Monta o estado enviado para cada jogador (respeitando a névoa de guerra)
import * as C from '../../shared/constants.js';
import { CAMPS } from '../../shared/map.js';

export const KIND = { champion: 1, minion: 2, tower: 3, inhib: 4, nexus: 5, monster: 6, ward: 7 };
const STRUCTS = new Set(['tower', 'inhib', 'nexus']);

export function createViewer(team, unitId) {
  return { team, unitId, last: new Map(), meta: new Map() };
}

function typeKey(u) {
  switch (u.kind) {
    case 'champion': return u.champId;
    case 'minion': case 'monster': return u.mtype;
    case 'tower': return `t${u.tier}`;
    default: return u.kind;
  }
}

function flagsOf(game, u, team) {
  let f = 0;
  for (const b of u.buffs) {
    if (b.stun) f |= 1;
    if (b.root) f |= 2;
    if (b.slow) f |= 4;
    if (b.stealth) f |= 8;
    if (b.airborne) f |= 32;
    if (b.id === 'colosso') f |= 1024;
  }
  if (u.recall) f |= 16;
  if (STRUCTS.has(u.kind) && game.isProtected(u)) f |= 64;
  if ((u.path && u.path.length) || u.forced || (u.kind === 'minion' && !u.windup && u.atkCd <= 0)) f |= 128;
  if (u.windup !== null && u.windup !== undefined) f |= 256;
  if (!u.alive) f |= 512;
  if (u.kind === 'champion' && u.team === team && game.nav.brushAt(u.x, u.y) >= 0) f |= 2048;
  if (u.resetting) f |= 4096;
  if (u.forced) f |= 8192;
  return f;
}

export function eventVisible(game, ev, viewer) {
  const v = ev.vis;
  if (v === -1 || v === undefined) return true;
  if (typeof v === 'number') return v === viewer.team;
  if (v.player !== undefined) return v.player === viewer.unitId;
  if (v.unit !== undefined) {
    const u = game.units.get(v.unit);
    if (!u) return false;
    return u.team === viewer.team || !!u.visibleTo[viewer.team];
  }
  return true;
}

export function buildSnapshot(game, viewer, withScoreboard) {
  const team = viewer.team;
  const upd = [], meta = [], rem = [];
  const seen = new Set();
  for (const u of game.units.values()) {
    if (u.kind === 'fountain') continue;
    const struct = STRUCTS.has(u.kind);
    if (!struct && !u.alive) continue;
    if (u.kind === 'ward' && u.team !== team) continue;
    if (!struct && u.team !== team && !u.visibleTo[team]) continue;
    seen.add(u.id);
    const tk = typeKey(u);
    const lvl = u.kind === 'champion' ? u.level : 0;
    const msig = `${u.kind}|${u.team}|${tk}|${Math.round(u.maxHp)}|${Math.round(u.maxMp)}|${lvl}`;
    if (viewer.meta.get(u.id) !== msig) {
      viewer.meta.set(u.id, msig);
      meta.push([u.id, KIND[u.kind], u.team, tk, u.name || '', Math.round(u.maxHp), Math.round(u.maxMp || 0), lvl, u.radius, u.campId || u.key || u.lane || '']);
    }
    let shield = 0;
    for (const s of u.shields) shield += s.amt;
    const fb = Math.round(((u.facing % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) / (2 * Math.PI) * 255);
    const st = [u.id, Math.round(u.x), Math.round(u.y), Math.ceil(Math.max(0, u.hp)), Math.round(u.mp || 0), Math.round(shield), fb, flagsOf(game, u, team)];
    const sig = st.join(',');
    if (viewer.last.get(u.id) !== sig) {
      viewer.last.set(u.id, sig);
      upd.push(st);
    }
  }
  for (const id of viewer.last.keys()) {
    if (!seen.has(id)) { rem.push(id); viewer.last.delete(id); viewer.meta.delete(id); }
  }
  const ev = [];
  for (const e of game.events) if (eventVisible(game, e, viewer)) ev.push(e.ev);
  const snap = { t: 's', tm: +game.time.toFixed(2), u: upd };
  if (meta.length) snap.m = meta;
  if (rem.length) snap.r = rem;
  if (ev.length) snap.ev = ev;
  const me = game.units.get(viewer.unitId);
  if (me) snap.me = meBlock(game, me);
  if (withScoreboard) snap.sb = scoreboard(game);
  return snap;
}

export function meBlock(game, u) {
  const r1 = (v) => Math.round(v * 10) / 10;
  const lvl = u.level;
  const xpBase = C.xpForLevel(lvl);
  return {
    id: u.id,
    g: Math.floor(u.gold),
    lv: lvl,
    xp: Math.floor(u.xp - xpBase),
    xn: lvl >= C.MAX_LEVEL ? 0 : C.XP_TO_NEXT[lvl - 1],
    ab: [u.abil.Q, u.abil.W, u.abil.E, u.abil.R],
    pt: u.points,
    cd: C.SPELL_KEYS.map(k => r1(u.cds[k])),
    cdm: C.SPELL_KEYS.map(k => r1(u.cdMax[k])),
    sp: u.spells,
    scd: u.spellCds.map(r1),
    scdm: u.spellCdMax.map(r1),
    it: u.items.map(s => s ? [s.id, s.count] : 0),
    w: u.wardCharges,
    wcd: r1(u.wardCd),
    st: {
      ad: Math.round(u.st.ad), ap: Math.round(u.st.ap), ar: Math.round(u.st.armor), mr: Math.round(u.st.mr),
      as: +u.st.as.toFixed(2), ms: Math.round(u.st.ms), rg: Math.round(u.st.range), ha: Math.round(u.st.haste),
      cr: Math.round(u.st.crit), ls: Math.round((u.st.lifesteal || 0) * 100), hr: r1(u.st.hpRegen * 5), mrg: r1(u.st.mpRegen * 5),
    },
    dead: !u.alive,
    rs: u.alive ? 0 : r1(Math.max(0, u.respawnAt - game.time)),
    rc: u.recall ? r1(u.recall.until - game.time) : 0,
    rcd: u.recall ? u.recall.dur : 0,
    shop: game.inShop(u),
    bf: u.buffs.filter(b => b.name || ['arcana', 'rubro', 'colosso', 'pocao', 'empower', 'vesper_blade', 'stealth', 'nara_w', 'ravok_w', 'torvak_w', 'boreal_w', 'impeto'].includes(b.id))
      .map(b => [b.id, r1(b.until - game.time)]),
    ch: u.passiveState.charges || 0,
  };
}

export function scoreboard(game) {
  return {
    p: [...game.players.values()].map(p => {
      const u = game.units.get(p.unitId);
      return [u.id, p.name, u.champId, u.team, u.level, u.kills, u.deaths, u.assists, u.cs, u.items.map(s => s ? s.id : 0), u.alive ? 0 : Math.ceil(u.respawnAt - game.time), p.isBot || !p.connected ? 1 : 0, u.spells];
    }),
    tk: game.teams.map(t => t.kills),
    tw: game.teams.map(t => t.towers),
    dr: game.teams.map(t => t.draco),
    camps: game.camps.map(c => [c.id, c.alive ? 1 : 0, c.alive ? 0 : Math.max(0, Math.ceil(c.respawnAt - game.time))]),
  };
}

export const CAMP_IDS = CAMPS.map(c => c.id);
