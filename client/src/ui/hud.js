// =============================================================
//  Interface durante a partida (HUD)
// =============================================================
import { CHAMPIONS } from '@shared/champions.js';
import { ITEMS, purchasePlan, recipeTree, buildsInto, TIER_NAMES } from '@shared/items.js';
import { SPELLS } from '@shared/spells.js';
import { TEAM_NAMES, TEAM_CSS, MAP_SIZE, fmtTime, SPELL_KEYS } from '@shared/constants.js';
import { NavGrid, STRUCTURES, CAMPS } from '@shared/map.js';
import { CAMP_DEFS } from '@shared/units.js';
import { abilityTooltip, passiveTooltip, itemTooltip, spellTooltip, esc } from './describe.js';
import { K } from '../game/entities.js';

const SHOP_TABS = [
  { id: 'rec', name: '⭐ Recomendados' },
  { id: 'basic', name: 'Básicos', ids: ['pocao', 'lamina', 'grimorio', 'cristal', 'cota', 'manto', 'adaga', 'pedra', 'gema', 'capa', 'botas'] },
  { id: 'epic', name: 'Intermediários', ids: ['espada_larga', 'tomo', 'orbe_mana', 'cinturao', 'malha', 'capuz', 'arco_curvo', 'pingente', 'martelo_ferro', 'adaga_vamp', 'sabre', 'serrilhada'] },
  { id: 'boots', name: 'Botas', ids: ['botas', 'botas_velozes', 'botas_arcanas', 'grevas', 'botas_bruma', 'botas_furia'] },
  { id: 'atk', name: 'Ataque', ids: ['fio_crepusculo', 'gume_sangue', 'arco_tempestade', 'ceifador', 'lamina_fantasma', 'quebra_escudo'] },
  { id: 'mag', name: 'Magia', ids: ['cetro_aurora', 'chama_eterna', 'coroa_abismo', 'cajado_vazio', 'orbe_tempo'] },
  { id: 'def', name: 'Defesa', ids: ['couraca', 'manto_nevoa', 'coracao_tita', 'egide'] },
  { id: 'sup', name: 'Lutador / Suporte', ids: ['machado', 'martelo', 'amuleto_mare', 'estandarte'] },
  { id: 'up', name: '⬆ Dá para evoluir' },
];

function statLine(k, v) {
  const L = { ad: 'Dano de Ataque', ap: 'Poder de Habilidade', hp: 'Vida', mp: 'Mana', armor: 'Armadura', mr: 'Resist. Mágica', as: 'Vel. de Ataque', ms: 'Vel. de Movimento', msPct: 'Vel. de Movimento', haste: 'Aceleração', crit: 'Chance de Crítico', lifesteal: 'Roubo de Vida', apen: 'Penetração de Armadura', mpen: 'Penetração Mágica', hpRegen: 'Regen. de Vida/s', mpRegen: 'Regen. de Mana/s' };
  const pct = ['lifesteal', 'apen', 'mpen', 'msPct'].includes(k) ? `${Math.round(v * 100)}%` : ['as', 'crit'].includes(k) ? `${v}%` : v;
  return `<b>+${pct}</b> ${L[k] || k}`;
}

export class Hud {
  constructor(root, game) {
    this.root = root;
    this.g = game;
    this.cache = {};
    this.me = null;
    this.sb = null;
    this.shopTab = 'rec';
    this.selectedItem = null;
    this.feed = [];
    this.build();
    this.buildMinimapBg();
  }

  el(sel) { return this.root.querySelector(sel); }

  build() {
    const champ = CHAMPIONS[this.g.myChampId];
    this.champ = champ;
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="team-score t0"><span class="tname">Aurora</span><b id="k0">0</b></div>
        <div class="clock"><span id="clock">0:00</span><small id="objs"></small></div>
        <div class="team-score t1"><b id="k1">0</b><span class="tname">Crepúsculo</span></div>
      </div>
      <div class="hud-fps" id="fps"></div>
      <div class="killfeed" id="killfeed"></div>
      <div class="announce" id="announce"></div>
      <div class="target-panel hidden" id="target"></div>
      <div class="chat" id="chat"><div class="log" id="chatlog"></div><input id="chatin" maxlength="140" placeholder="Enter para conversar (Shift+Enter: todos)" /></div>
      <div class="minimap" id="minimap"><canvas id="mm"></canvas></div>
      <div class="bottom-bar">
        <div class="statpanel" id="stats"></div>
        <div class="center-panel">
          <div class="buffbar" id="buffs"></div>
          <div class="ability-row">
            <div class="portrait" style="--c:${champ.color}"><span class="pinit">${esc(champ.name[0])}</span><span class="plvl" id="plvl">1</span><svg class="xpring" viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" id="xpc"/></svg></div>
            <div class="abil passive" data-tip="passive"><span class="icon">${champ.passive.icon}</span></div>
            ${SPELL_KEYS.map((k, i) => `
              <div class="abil" id="ab${k}" data-tip="ab${k}">
                <span class="icon">${champ.abilities[k].icon}</span>
                <div class="cd"></div><span class="cdt"></span>
                <span class="key">${k}</span>
                <span class="cost">${Array.isArray(champ.abilities[k].cost) ? champ.abilities[k].cost[0] : champ.abilities[k].cost}</span>
                <div class="pips">${Array.from({ length: k === 'R' ? 3 : 5 }, () => '<i></i>').join('')}</div>
                <button class="lvlup" data-slot="${k}" title="Ctrl+${k}">+</button>
              </div>`).join('')}
            <div class="spells">
              ${[0, 1].map(i => `<div class="abil spell" id="sp${i}" data-tip="sp${i}"><span class="icon"></span><div class="cd"></div><span class="cdt"></span><span class="key">${i ? 'F' : 'D'}</span></div>`).join('')}
            </div>
          </div>
          <div class="bars">
            <div class="bar hp"><div class="fill" id="hpf"></div><div class="shield" id="shf"></div><span id="hpt"></span><small id="hpr"></small></div>
            <div class="bar mp"><div class="fill" id="mpf"></div><span id="mpt"></span><small id="mpr"></small></div>
          </div>
        </div>
        <div class="inventory">
          <div class="items" id="items">${Array.from({ length: 6 }, (_, i) => `<div class="slot" data-slot="${i}" data-tip="it${i}"><span class="ico"></span><span class="cnt"></span><span class="sk">${i + 1}</span></div>`).join('')}
            <div class="slot ward" data-tip="ward" id="wardslot"><span class="ico">🔮</span><span class="cnt" id="wardcnt"></span><span class="sk">4</span><div class="cd"></div></div>
          </div>
          <div class="goldrow"><button class="shopbtn" id="shopbtn" title="Loja (P)">🛒 Loja</button><span class="gold">🪙 <b id="gold">0</b></span><button class="shopbtn small" id="recallbtn" title="Voltar à base (B)">🏠</button></div>
        </div>
      </div>
      <div class="recallbar hidden" id="recallbar"><span>Voltando à base...</span><div class="rb"><div id="rbf"></div></div></div>
      <div class="death hidden" id="death"><b>Você foi abatido</b><span>Renascendo em <b id="respawn">0</b>s</span><small>Você pode comprar itens enquanto estiver morto (P)</small></div>
      <div class="panel shop hidden" id="shop"></div>
      <div class="panel scoreboard hidden" id="scoreboard"></div>
      <div class="panel menu hidden" id="menu"></div>
      <div class="endscreen hidden" id="end"></div>
      <div class="tooltip hidden" id="tooltip"></div>
      <div class="help-hint" id="hint">Botão direito: mover/atacar · Q W E R: habilidades · D F: feitiços · B: voltar · P: loja · Tab: placar · Y: travar câmera · Esc: menu</div>
    `;
    // eventos
    this.root.querySelectorAll('.lvlup').forEach(b => b.addEventListener('mousedown', (e) => { e.stopPropagation(); this.g.cmd({ t: 'lvl', slot: b.dataset.slot }); }));
    this.el('#shopbtn').addEventListener('click', () => this.toggleShop());
    this.el('#recallbtn').addEventListener('click', () => this.g.cmd({ t: 'recall' }));
    this.root.querySelectorAll('#items .slot[data-slot]').forEach(s => {
      s.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        const i = Number(s.dataset.slot);
        if (e.button === 2 || this.shopOpen) { if (this.shopOpen) { this.selectedSlot = i; this.renderShop(); } }
        else this.g.cmd({ t: 'use', slot: i });
      });
    });
    // dicas
    this.root.addEventListener('mouseover', (e) => {
      const t = e.target.closest('[data-tip]');
      if (!t) return;
      const html = this.tipFor(t.dataset.tip);
      if (html) this.showTip(html, t);
    });
    this.root.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]')) this.hideTip(); });
    // chat
    const chatin = this.el('#chatin');
    chatin.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = chatin.value.trim();
        if (text) this.g.cmd({ t: 'chat', text, all: e.shiftKey });
        chatin.value = '';
        chatin.blur();
        this.el('#chat').classList.remove('active');
      } else if (e.key === 'Escape') { chatin.blur(); this.el('#chat').classList.remove('active'); }
    });
    // minimapa
    const mm = this.el('#mm');
    const mmEvent = (e) => {
      const r = mm.getBoundingClientRect();
      return [(e.clientX - r.left) / r.width * MAP_SIZE, (e.clientY - r.top) / r.height * MAP_SIZE];
    };
    mm.addEventListener('mousedown', (e) => {
      e.stopPropagation(); e.preventDefault();
      const [x, y] = mmEvent(e);
      if (e.button === 2) { this.g.cmd({ t: 'move', x, y }); this.g.vfx.clickMarker(x, y); }
      else if (e.altKey || this.g.pingMode) { this.g.ping(x, y); }
      else { this.mmDrag = true; this.g.lookAt(x, y); }
    });
    window.addEventListener('mousemove', this._mmMove = (e) => { if (this.mmDrag) { const [x, y] = mmEvent(e); this.g.lookAt(x, y); } });
    window.addEventListener('mouseup', this._mmUp = () => { this.mmDrag = false; });
    mm.addEventListener('contextmenu', e => e.preventDefault());
    this.root.addEventListener('contextmenu', e => e.preventDefault());
  }

  destroy() {
    window.removeEventListener('mousemove', this._mmMove);
    window.removeEventListener('mouseup', this._mmUp);
    this.root.innerHTML = '';
  }

  // ------------------------------------------------------------ dicas
  tipFor(key) {
    const me = this.me;
    const champ = this.champ;
    if (key === 'passive') return passiveTooltip(champ);
    if (key.startsWith('ab')) { const s = key.slice(2); return abilityTooltip(champ, s, me ? me.ab[SPELL_KEYS.indexOf(s)] : 0); }
    if (key.startsWith('sp')) return me ? spellTooltip(me.sp[Number(key.slice(2))]) : '';
    if (key.startsWith('it')) { const s = me && me.it[Number(key.slice(2))]; return s ? itemTooltip(s[0]) + '<small class="tt-hint">Clique para usar (consumíveis). Na loja: selecione para vender.</small>' : ''; }
    if (key === 'ward') return '<div class="tt-head"><span class="tt-icon">🔮</span><b>Totem de Visão</b></div><p>Tecla 4: posiciona um totem invisível que revela a área por 90s. Até 2 cargas.</p>';
    if (key.startsWith('shop:')) { const id = key.slice(5); const plan = me ? purchasePlan(id, me.it.map(s => s ? { id: s[0] } : null)) : null; return itemTooltip(id, plan ? plan.cost : undefined); }
    return '';
  }
  showTip(html, anchor) {
    const tip = this.el('#tooltip');
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    const r = anchor.getBoundingClientRect();
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = r.left + r.width / 2 - tw / 2, y = r.top - th - 10;
    if (y < 8) y = r.bottom + 10;
    x = Math.max(8, Math.min(window.innerWidth - tw - 8, x));
    tip.style.left = `${x}px`; tip.style.top = `${y}px`;
  }
  hideTip() { this.el('#tooltip').classList.add('hidden'); }

  // ------------------------------------------------------------ atualização por quadro
  set(id, prop, val) {
    const key = id + prop;
    if (this.cache[key] === val) return;
    this.cache[key] = val;
    const el = this.el(id);
    if (!el) return;
    if (prop === 'text') el.textContent = val;
    else if (prop === 'html') el.innerHTML = val;
    else if (prop === 'class') el.className = val;
    else el.style[prop] = val;
  }

  update(time, me, myEnt) {
    this.me = me;
    this.set('#clock', 'text', fmtTime(time));
    if (!me) return;
    const champ = this.champ;
    // vida / mana
    const hp = myEnt ? myEnt.hp : 0, maxHp = myEnt ? myEnt.maxHp : 1, mp = myEnt ? myEnt.mp : 0, maxMp = myEnt ? myEnt.maxMp : 1, sh = myEnt ? myEnt.sh : 0;
    this.set('#hpf', 'width', `${Math.max(0, hp / maxHp * 100)}%`);
    this.set('#shf', 'width', `${Math.min(100 - hp / maxHp * 100, sh / maxHp * 100)}%`);
    this.set('#shf', 'left', `${hp / maxHp * 100}%`);
    this.set('#hpt', 'text', `${Math.ceil(hp)} / ${Math.round(maxHp)}${sh > 0 ? ` (+${Math.round(sh)})` : ''}`);
    this.set('#hpr', 'text', `+${me.st.hr}`);
    this.set('#mpf', 'width', `${maxMp ? Math.max(0, mp / maxMp * 100) : 0}%`);
    this.set('#mpt', 'text', `${Math.round(mp)} / ${Math.round(maxMp)}`);
    this.set('#mpr', 'text', `+${me.st.mrg}`);
    this.set('#plvl', 'text', String(me.lv));
    const xpPct = me.xn ? me.xp / me.xn : 1;
    this.set('#xpc', 'strokeDashoffset', String(182 * (1 - xpPct)));
    this.set('#gold', 'text', String(me.g));
    // habilidades
    SPELL_KEYS.forEach((k, i) => {
      const rank = me.ab[i];
      const ab = champ.abilities[k];
      const cd = me.cd[i], cdm = me.cdm[i];
      const cost = Array.isArray(ab.cost) ? ab.cost[Math.max(0, rank - 1)] : ab.cost;
      const noMana = myEnt && myEnt.mp < cost;
      const canLvl = me.pt > 0 && this.canLevel(k, rank, me.lv);
      this.set(`#ab${k}`, 'class', `abil${rank === 0 ? ' locked' : ''}${cd > 0 ? ' oncd' : ''}${noMana && rank ? ' nomana' : ''}${canLvl ? ' canlvl' : ''}${this.g.aiming === k ? ' aiming' : ''}`);
      this.set(`#ab${k} .cd`, 'background', cd > 0 ? `conic-gradient(rgba(5,8,15,.78) ${cd / cdm * 360}deg, transparent 0)` : 'none');
      this.set(`#ab${k} .cdt`, 'text', cd > 0 ? (cd >= 1 ? Math.ceil(cd) : cd.toFixed(1)) : '');
      this.set(`#ab${k} .cost`, 'text', String(cost));
      this.set(`#ab${k} .pips`, 'html', Array.from({ length: k === 'R' ? 3 : 5 }, (_, j) => `<i class="${j < rank ? 'on' : ''}"></i>`).join(''));
    });
    // feitiços
    for (let i = 0; i < 2; i++) {
      const sp = SPELLS[me.sp[i]];
      this.set(`#sp${i} .icon`, 'text', sp ? sp.icon : '?');
      const cd = me.scd[i], cdm = me.scdm[i];
      this.set(`#sp${i} .cd`, 'background', cd > 0 ? `conic-gradient(rgba(5,8,15,.78) ${cd / cdm * 360}deg, transparent 0)` : 'none');
      this.set(`#sp${i} .cdt`, 'text', cd > 0 ? Math.ceil(cd) : '');
    }
    // itens
    me.it.forEach((s, i) => {
      this.set(`#items .slot[data-slot="${i}"] .ico`, 'text', s ? ITEMS[s[0]].icon : '');
      this.set(`#items .slot[data-slot="${i}"] .cnt`, 'text', s && s[1] > 1 ? String(s[1]) : '');
    });
    this.set('#wardcnt', 'text', String(me.w));
    this.set('#wardslot .cd', 'background', me.w === 0 && me.wcd > 0 ? `conic-gradient(rgba(5,8,15,.78) ${me.wcd / 90 * 360}deg, transparent 0)` : 'none');
    // atributos
    const st = me.st;
    this.set('#stats', 'html', `
      <span title="Dano de Ataque">⚔️ ${st.ad}</span><span title="Poder de Habilidade">✨ ${st.ap}</span>
      <span title="Armadura">🛡️ ${st.ar}</span><span title="Resistência Mágica">🔰 ${st.mr}</span>
      <span title="Velocidade de Ataque">🏹 ${st.as.toFixed(2)}</span><span title="Aceleração de Habilidade">⏩ ${st.ha}</span>
      <span title="Chance de Crítico">💥 ${st.cr}%</span><span title="Velocidade de Movimento">👟 ${st.ms}</span>`);
    // buffs
    const BUFF_ICONS = { arcana: ['🔵', 'Bênção Arcana'], rubro: ['🔴', 'Fúria Rubra'], colosso: ['🟣', 'Bênção do Colosso'], pocao: ['🧪', 'Poção'], empower: ['⚡', 'Ataque fortalecido'], vesper_blade: ['🌑', 'Golpe nas Sombras'], stealth: ['🌫️', 'Invisível'], nara_w: ['🎯', 'Ritmo de Caça'], ravok_w: ['📯', 'Grito de Guerra'], torvak_w: ['🛡️', 'Fortaleza'], boreal_w: ['🧥', 'Armadura Glacial'], impeto: ['💨', 'Ímpeto'] };
    this.set('#buffs', 'html', me.bf.filter(b => BUFF_ICONS[b[0]]).map(b => `<span class="buff" title="${BUFF_ICONS[b[0]][1]}">${BUFF_ICONS[b[0]][0]}<small>${Math.ceil(b[1])}</small></span>`).join('') + (me.ch ? `<span class="buff" title="Sobrecarga">⚡<small>${me.ch}</small></span>` : ''));
    // morte / retorno
    this.set('#death', 'class', `death${me.dead ? '' : ' hidden'}`);
    if (me.dead) this.set('#respawn', 'text', String(Math.ceil(me.rs)));
    this.set('#recallbar', 'class', `recallbar${me.rc > 0 ? '' : ' hidden'}`);
    if (me.rc > 0) this.set('#rbf', 'width', `${(1 - me.rc / me.rcd) * 100}%`);
    if (this.shopOpen) {
      const invKey = JSON.stringify(me.it);
      if (this.cache.shopInv !== invKey || this.cache.shopIn !== me.shop) {
        this.cache.shopInv = invKey; this.cache.shopIn = me.shop; this.cache.shopGold = me.g;
        this.renderShop();
      } else if (this.cache.shopGold !== me.g) {
        this.cache.shopGold = me.g;
        this.refreshShopGold();
      }
    }
  }

  canLevel(k, rank, lvl) {
    if (k === 'R') return rank < [6, 11, 16].filter(l => lvl >= l).length;
    return rank < 5 && rank < Math.ceil(lvl / 2);
  }

  setScoreboard(sb) {
    this.sb = sb;
    this.set('#k0', 'text', String(sb.tk[0]));
    this.set('#k1', 'text', String(sb.tk[1]));
    const my = this.g.myTeam;
    this.set('#objs', 'html', `🐉 ${sb.dr[0]}·${sb.dr[1]} &nbsp; 🗼 ${sb.tw[0]}·${sb.tw[1]}`);
    if (!this.el('#scoreboard').classList.contains('hidden')) this.renderScoreboard();
    void my;
  }

  renderScoreboard() {
    const sb = this.sb;
    if (!sb) return;
    const rows = (team) => sb.p.filter(p => p[3] === team).map(p => {
      const [id, name, champId, , lvl, k, d, a, cs, items, dead, bot, spells] = p;
      const c = CHAMPIONS[champId];
      return `<tr class="${id === this.g.myId ? 'me' : ''}${dead ? ' dead' : ''}">
        <td><span class="chip" style="--c:${c.color}">${esc(c.name[0])}</span><span class="lv">${lvl}</span></td>
        <td class="nm">${esc(name)}${bot ? ' <small>🤖</small>' : ''}${dead ? ` <small class="resp">${dead}s</small>` : ''}<br><small>${esc(c.name)} · ${spells.map(s => SPELLS[s]?.icon || '').join('')}</small></td>
        <td class="kda">${k} / ${d} / ${a}</td><td>${cs}</td>
        <td class="its">${items.map(i => i ? `<span title="${esc(ITEMS[i].name)}">${ITEMS[i].icon}</span>` : '<span class="e"></span>').join('')}</td></tr>`;
    }).join('');
    const campRows = sb.camps.filter(c => c[0] === 'draco' || c[0] === 'colosso').map(c => `<span>${c[0] === 'draco' ? '🐉 Draco' : '🗿 Colosso'}: ${c[1] ? '<b class="ok">vivo</b>' : fmtTime(c[2])}</span>`).join(' · ');
    this.el('#scoreboard').innerHTML = `
      <div class="sb-head"><span class="t0">${TEAM_NAMES[0]} — ${sb.tk[0]} abates · ${sb.tw[0]} torres · ${sb.dr[0]} dracos</span><span class="t1">${TEAM_NAMES[1]} — ${sb.tk[1]} abates · ${sb.tw[1]} torres · ${sb.dr[1]} dracos</span></div>
      <div class="sb-objs">${campRows}</div>
      <div class="sb-teams">
        <table class="t0"><thead><tr><th></th><th>Jogador</th><th>A / M / Ass</th><th>CS</th><th>Itens</th></tr></thead><tbody>${rows(0)}</tbody></table>
        <table class="t1"><thead><tr><th></th><th>Jogador</th><th>A / M / Ass</th><th>CS</th><th>Itens</th></tr></thead><tbody>${rows(1)}</tbody></table>
      </div>`;
  }
  showScoreboard(on) {
    this.el('#scoreboard').classList.toggle('hidden', !on);
    if (on) this.renderScoreboard();
  }

  // ------------------------------------------------------------ loja
  toggleShop(force) {
    this.shopOpen = force !== undefined ? force : !this.shopOpen;
    this.el('#shop').classList.toggle('hidden', !this.shopOpen);
    if (this.shopOpen) this.renderShop();
  }
  // só atualiza o que depende do ouro (sem redesenhar a loja inteira)
  refreshShopGold() {
    const me = this.me, shop = this.el('#shop');
    if (!me || !shop) return;
    const inv = me.it.map(s => s ? { id: s[0], count: s[1] } : null);
    const g = shop.querySelector('.shop-head .gold');
    if (g) g.textContent = `🪙 ${me.g}`;
    shop.querySelectorAll('.item-card[data-item]').forEach(c => c.classList.toggle('poor', me.g < purchasePlan(c.dataset.item, inv).cost));
    const buy = shop.querySelector('#buybtn');
    if (buy && this.selectedItem) {
      const cost = purchasePlan(this.selectedItem, inv).cost;
      const can = me.shop && me.g >= cost;
      buy.disabled = !can;
      buy.textContent = can ? `Comprar (${cost})` : me.shop ? `Faltam ${cost - me.g} de ouro` : 'Só compra na base';
    }
  }

  renderShop() {
    const me = this.me;
    if (!me) return;
    const inv = me.it.map(s => s ? { id: s[0], count: s[1] } : null);
    const ownedIds = new Set(inv.filter(Boolean).map(s => s.id));
    let ids;
    if (this.shopTab === 'rec') ids = [...new Set(['pocao', ...this.champ.build])];
    else if (this.shopTab === 'up') {
      // itens que usam algo que você já tem
      const set = new Set();
      for (const id of ownedIds) for (const up of buildsInto(id)) set.add(up);
      for (const id of [...set]) for (const up of buildsInto(id)) set.add(up);
      ids = [...set].sort((a, b) => ITEMS[a].tier - ITEMS[b].tier || ITEMS[a].cost - ITEMS[b].cost);
    } else ids = SHOP_TABS.find(t => t.id === this.shopTab).ids;
    if (!this.selectedItem || !ITEMS[this.selectedItem]) this.selectedItem = ids[0] || 'pocao';
    const sel = this.selectedItem;
    const card = (id, n) => {
      const it = ITEMS[id];
      const plan = purchasePlan(id, inv);
      const can = me.g >= plan.cost;
      const owned = ownedIds.has(id);
      return `<div class="item-card tier${it.tier}${can ? '' : ' poor'}${sel === id ? ' sel' : ''}${owned ? ' owned' : ''}" data-item="${id}" data-tip="shop:${id}">
        ${n !== undefined ? `<span class="step">${n}</span>` : ''}
        ${plan.discount > 0 ? `<span class="disc">−${plan.discount}</span>` : ''}
        <span class="ico">${it.icon}</span><span class="nm">${esc(it.name)}</span><span class="pr">🪙 ${plan.cost}</span></div>`;
    };
    const selIt = ITEMS[sel];
    const selPlan = purchasePlan(sel, inv);
    const ups = buildsInto(sel);
    // árvore de evolução
    const node = (n, root) => {
      const it = ITEMS[n.id];
      const plan = purchasePlan(n.id, inv);
      const label = n.status === 'owned' ? '✓ você tem' : n.status === 'included' ? 'incluso' : `🪙 ${root ? selPlan.cost : plan.cost}`;
      const kids = n.children && n.children.length ? `<ul>${n.children.map(c => `<li>${node(c, false)}</li>`).join('')}</ul>` : '';
      return `<div class="tn ${n.status}${n.id === sel ? ' cur' : ''}" data-item="${n.id}" title="${esc(it.name)} (${it.cost})"><span class="ico">${it.icon}</span><small>${label}</small></div>${kids}`;
    };
    const tree = selIt.from ? `<div class="tree"><ul><li>${node(recipeTree(sel, inv), true)}</li></ul></div>` : '';
    const canBuy = me.shop && me.g >= selPlan.cost;
    this.el('#shop').innerHTML = `
      <div class="shop-head"><b>🛒 Loja</b><span class="gold">🪙 ${me.g}</span>${me.shop ? '' : '<span class="warn">Volte à base (B) para comprar</span>'}<button class="x" id="shopclose">✕</button></div>
      <div class="shop-tabs">${SHOP_TABS.map(t => `<button class="${t.id === this.shopTab ? 'on' : ''}" data-tab="${t.id}">${t.name}</button>`).join('')}</div>
      <div class="shop-body">
        <div class="shop-grid">${ids.length ? ids.map((id, i) => card(id, this.shopTab === 'rec' && id !== 'pocao' ? i : undefined)).join('') : '<p class="muted">Compre um item básico para ver aqui o que ele pode virar.</p>'}</div>
        <div class="shop-detail">
          <div class="tt-head"><span class="tt-icon">${selIt.icon}</span><b>${esc(selIt.name)}</b><span class="tt-type">${TIER_NAMES[selIt.tier]}</span></div>
          <ul class="stats">${Object.entries(selIt.stats || {}).map(([k, v]) => `<li>${statLine(k, v)}</li>`).join('')}${selIt.desc ? `<li>${esc(selIt.desc)}</li>` : ''}</ul>
          ${tree ? `<div class="tree-title">Árvore de evolução <small>(verde = você já tem; o valor é descontado)</small></div>${tree}` : ''}
          <div class="price-box">
            <span>Preço cheio <b>${selIt.cost}</b></span>
            ${selPlan.discount > 0 ? `<span class="save">Seus componentes <b>−${selPlan.discount}</b></span>` : ''}
            <span class="final">Você paga <b>${selPlan.cost}</b></span>
          </div>
          <button class="buy" id="buybtn" ${canBuy ? '' : 'disabled'}>${canBuy ? `Comprar (${selPlan.cost})` : me.shop ? `Faltam ${selPlan.cost - me.g} de ouro` : 'Só compra na base'}</button>
          ${ups.length ? `<div class="tt-from">Evolui para: ${ups.map(b => `<span class="link" data-item="${b}">${ITEMS[b].icon} ${esc(ITEMS[b].name)}</span>`).join(' ')}</div>` : ''}
          <div class="inv-title">Seu inventário <small>(clique para vender por 70%)</small></div>
          <div class="inv">${inv.map((s, i) => `<div class="slot${this.selectedSlot === i ? ' sel' : ''}" data-inv="${i}" ${s ? `data-tip="shop:${s.id}"` : ''}>${s ? ITEMS[s.id].icon : ''}${s && s.count > 1 ? `<small>${s.count}</small>` : ''}</div>`).join('')}</div>
          ${this.selectedSlot !== undefined && inv[this.selectedSlot] ? `<button class="sell" id="sellbtn" ${me.shop ? '' : 'disabled'}>Vender ${esc(ITEMS[inv[this.selectedSlot].id].name)} por ${Math.floor(ITEMS[inv[this.selectedSlot].id].cost * 0.7) * (inv[this.selectedSlot].count || 1)}</button>` : ''}
        </div>
      </div>
      <div class="shop-foot">Clique num item para ver a árvore · <b>botão direito</b> ou <b>duplo clique</b> compra direto · clique nas peças da árvore para comprá-las aos poucos</div>`;
    const shop = this.el('#shop');
    shop.querySelector('#shopclose').onclick = () => this.toggleShop(false);
    shop.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { this.shopTab = b.dataset.tab; this.selectedItem = null; this.renderShop(); });
    shop.querySelectorAll('[data-item]').forEach(c => {
      c.onclick = () => {
        const id = c.dataset.item, now = performance.now();
        if (this._lastClick && this._lastClick.id === id && now - this._lastClick.t < 400) { this._lastClick = null; this.g.cmd({ t: 'buy', item: id }); return; }
        this._lastClick = { id, t: now };
        this.selectedItem = id;
        this.renderShop();
      };
      c.oncontextmenu = (e) => { e.preventDefault(); this.g.cmd({ t: 'buy', item: c.dataset.item }); };
    });
    shop.querySelectorAll('[data-inv]').forEach(c => c.onclick = () => { this.selectedSlot = Number(c.dataset.inv); const s = inv[this.selectedSlot]; if (s) this.selectedItem = s.id; this.renderShop(); });
    const buy = shop.querySelector('#buybtn');
    if (buy) buy.onclick = () => this.g.cmd({ t: 'buy', item: sel });
    const sell = shop.querySelector('#sellbtn');
    if (sell) sell.onclick = () => { this.g.cmd({ t: 'sell', slot: this.selectedSlot }); this.selectedSlot = undefined; };
    shop.onmousedown = (e) => e.stopPropagation();
  }

  // ------------------------------------------------------------ eventos
  killFeed(ev) {
    const myTeam = this.g.myTeam;
    const kc = CHAMPIONS[ev.kc], vc = CHAMPIONS[ev.vc];
    const icon = (c, fallback) => c ? `<span class="chip" style="--c:${c.color}">${esc(c.name[0])}</span>` : `<span class="chip neutral">${fallback}</span>`;
    const item = document.createElement('div');
    item.className = `kf ${ev.t === myTeam ? 'ally' : 'enemy'}`;
    item.innerHTML = `${icon(kc, ev.kc === 'tower' ? '🗼' : ev.kc === 'minion' ? '⚔️' : '☠️')}<span class="n">${esc(ev.kn)}</span><span class="sw">⚔</span>${icon(vc)}<span class="n">${esc(ev.vn)}</span>`;
    const feed = this.el('#killfeed');
    feed.prepend(item);
    while (feed.children.length > 6) feed.lastChild.remove();
    setTimeout(() => item.classList.add('fade'), 7000);
    setTimeout(() => item.remove(), 8000);
  }

  announce(text, kind = 'info') {
    const a = this.el('#announce');
    const d = document.createElement('div');
    d.className = `ann ${kind}`;
    d.textContent = text;
    a.appendChild(d);
    while (a.children.length > 3) a.firstChild.remove();
    setTimeout(() => d.classList.add('fade'), 3200);
    setTimeout(() => d.remove(), 4000);
  }

  chat(ev) {
    const log = this.el('#chatlog');
    const d = document.createElement('div');
    const c = CHAMPIONS[ev.champ];
    d.innerHTML = `<span class="ch-tag">${ev.all ? '[Todos]' : '[Time]'}</span> <b style="color:${ev.team === this.g.myTeam ? '#8fc4ff' : '#ff9aa4'}">${esc(ev.from)}</b>${c ? ` <small>(${esc(c.name)})</small>` : ''}: ${esc(ev.text)}`;
    log.appendChild(d);
    while (log.children.length > 30) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    this.el('#chat').classList.add('recent');
    clearTimeout(this.chatTimer);
    this.chatTimer = setTimeout(() => this.el('#chat').classList.remove('recent'), 8000);
  }
  systemChat(text) { this.chat({ all: true, from: 'Sistema', text, team: this.g.myTeam }); }
  focusChat() { this.el('#chat').classList.add('active'); this.el('#chatin').focus(); }

  // ------------------------------------------------------------ painel do alvo
  showTarget(e) {
    const p = this.el('#target');
    if (!e) { p.classList.add('hidden'); return; }
    const c = e.kind === K.CHAMP ? CHAMPIONS[e.typeKey] : null;
    const ally = e.team === this.g.myTeam;
    p.classList.remove('hidden');
    p.innerHTML = `<b style="color:${e.team === 2 ? '#e8c547' : ally ? '#8fc4ff' : '#ff9aa4'}">${esc(c ? `${e.name} — ${c.name}` : e.name)}</b>
      <div class="tbar"><div style="width:${Math.max(0, e.hp / e.maxHp * 100)}%;background:${e.team === 2 ? '#e8c547' : ally ? '#3d9bff' : '#e8414f'}"></div><span>${Math.ceil(e.hp)} / ${Math.round(e.maxHp)}</span></div>
      ${c ? `<small>${esc(c.title)} · Nível ${e.level}</small>` : ''}${(e.flags & 64) ? '<small>🛡️ Invulnerável: destrua a estrutura anterior</small>' : ''}`;
  }

  // ------------------------------------------------------------ menu e fim
  toggleMenu(force) {
    const m = this.el('#menu');
    const on = force !== undefined ? force : m.classList.contains('hidden');
    m.classList.toggle('hidden', !on);
    if (!on) return;
    const s = this.g.settings;
    m.innerHTML = `
      <h2>Menu</h2>
      <label><input type="checkbox" id="opt-smart" ${s.smartCast ? 'checked' : ''}/> Conjuração rápida (lança a habilidade ao apertar a tecla)</label>
      <label><input type="checkbox" id="opt-edge" ${s.edgePan ? 'checked' : ''}/> Mover câmera pelas bordas da tela</label>
      <label><input type="checkbox" id="opt-shadow" ${s.shadows ? 'checked' : ''}/> Sombras (desligue se o jogo ficar lento)</label>
      <label><input type="checkbox" id="opt-fps" ${s.showFps ? 'checked' : ''}/> Mostrar FPS</label>
      <label><input type="checkbox" id="opt-sound" ${s.sound ? 'checked' : ''}/> Efeitos sonoros</label>
      <div class="menu-btns">
        <button id="m-resume">Continuar</button>
        <button id="m-help">Controles</button>
        <button id="m-surrender" class="warn">Render-se</button>
        <button id="m-leave" class="danger">Sair da partida</button>
      </div>
      <div class="menu-help hidden" id="m-helptext">
        <p><b>Botão direito</b>: mover / atacar · <b>A + clique</b>: ataque em movimento · <b>S</b>: parar</p>
        <p><b>Q W E R</b>: habilidades (segure para mirar, solte para lançar) · <b>Ctrl + Q/W/E/R</b>: subir habilidade</p>
        <p><b>D / F</b>: feitiços · <b>1-6</b>: usar item · <b>4</b>: totem de visão · <b>B</b>: voltar à base · <b>P</b>: loja</p>
        <p><b>Tab</b>: placar · <b>Y</b>: travar câmera · <b>Espaço</b>: centralizar · <b>Alt + clique</b>: sinalizar · <b>Enter</b>: chat</p>
      </div>`;
    m.querySelector('#opt-smart').onchange = (e) => this.g.setSetting('smartCast', e.target.checked);
    m.querySelector('#opt-edge').onchange = (e) => this.g.setSetting('edgePan', e.target.checked);
    m.querySelector('#opt-shadow').onchange = (e) => this.g.setSetting('shadows', e.target.checked);
    m.querySelector('#opt-fps').onchange = (e) => this.g.setSetting('showFps', e.target.checked);
    m.querySelector('#opt-sound').onchange = (e) => this.g.setSetting('sound', e.target.checked);
    m.querySelector('#m-resume').onclick = () => this.toggleMenu(false);
    m.querySelector('#m-help').onclick = () => m.querySelector('#m-helptext').classList.toggle('hidden');
    m.querySelector('#m-surrender').onclick = () => { this.g.net.send({ t: 'surrender' }); this.toggleMenu(false); };
    m.querySelector('#m-leave').onclick = () => { if (confirm('Sair da partida? Um bot vai assumir seu campeão.')) this.g.leave(); };
    m.addEventListener('mousedown', e => e.stopPropagation());
  }

  showEnd(summary) {
    const win = summary.winner === this.g.myTeam;
    const rows = (team) => summary.players.filter(p => p.team === team).map(p => {
      const c = CHAMPIONS[p.champId];
      return `<tr class="${p.playerId === this.g.playerId ? 'me' : ''}"><td><span class="chip" style="--c:${c.color}">${esc(c.name[0])}</span></td><td>${esc(p.name)}${p.isBot ? ' 🤖' : ''}</td><td>${p.level}</td><td>${p.kills}/${p.deaths}/${p.assists}</td><td>${p.cs}</td><td>${p.gold}</td><td>${p.damage}</td><td>${p.items.map(i => ITEMS[i]?.icon || '').join('')}</td></tr>`;
    }).join('');
    const el = this.el('#end');
    el.classList.remove('hidden');
    el.innerHTML = `
      <div class="end-banner ${win ? 'win' : 'lose'}">${win ? 'VITÓRIA' : 'DERROTA'}</div>
      <div class="end-sub">Duração: ${fmtTime(summary.duration)} · Abates ${summary.teams[0].kills} × ${summary.teams[1].kills}</div>
      <div class="end-tables">
        ${[0, 1].map(t => `<table><caption style="color:${TEAM_CSS[t]}">${TEAM_NAMES[t]}${summary.winner === t ? ' 🏆' : ''}</caption><thead><tr><th></th><th>Jogador</th><th>Nv</th><th>A/M/Ass</th><th>CS</th><th>Ouro</th><th>Dano</th><th>Itens</th></tr></thead><tbody>${rows(t)}</tbody></table>`).join('')}
      </div>
      <button class="big" id="endback">Voltar ao menu</button>`;
    el.querySelector('#endback').onclick = () => this.g.leave(true);
  }

  // ------------------------------------------------------------ minimapa
  buildMinimapBg() {
    const nav = new NavGrid();
    const n = nav.n;
    const c = document.createElement('canvas');
    c.width = c.height = n * 2;
    const g = c.getContext('2d');
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const k = j * n + i;
      let col = '#13251a';
      if (nav.baseWalk[k]) col = nav.river[k] ? '#1e5566' : nav.brush[k] >= 0 ? '#2f6b34' : '#4f5a3e';
      g.fillStyle = col;
      g.fillRect(i * 2, j * 2, 2, 2);
    }
    this.mmBg = c;
    this.mmCanvas = this.el('#mm');
  }

  drawMinimap(ents, frustum, pings) {
    const cv = this.mmCanvas;
    const size = cv.clientWidth || 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== size * dpr) { cv.width = cv.height = size * dpr; }
    const g = cv.getContext('2d');
    const W = cv.width;
    const k = W / MAP_SIZE;
    g.drawImage(this.mmBg, 0, 0, W, W);
    const my = this.g.myTeam;
    // estruturas
    for (const e of ents.values()) {
      if (e.kind !== K.TOWER && e.kind !== K.INHIB && e.kind !== K.NEXUS) continue;
      const dead = (e.flags & 512) && e.hp <= 0;
      const s = e.kind === K.NEXUS ? 9 : e.kind === K.INHIB ? 6 : 5;
      g.fillStyle = dead ? '#555' : TEAM_CSS[e.team];
      g.strokeStyle = '#000';
      g.lineWidth = 1;
      if (e.kind === K.INHIB) { g.beginPath(); g.arc(e.x * k, e.y * k, s * dpr / 1.5, 0, Math.PI * 2); g.fill(); g.stroke(); }
      else { g.fillRect(e.x * k - s * dpr / 2, e.y * k - s * dpr / 2, s * dpr, s * dpr); g.strokeRect(e.x * k - s * dpr / 2, e.y * k - s * dpr / 2, s * dpr, s * dpr); }
    }
    // acampamentos (do placar)
    if (this.sb) {
      for (const [id, alive, resp] of this.sb.camps) {
        const camp = CAMPS.find(c => c.id === id);
        if (!camp) continue;
        const epic = camp.side === 2;
        if (alive) {
          g.fillStyle = epic ? (id === 'draco' ? '#2ad1c9' : '#b57bff') : '#e8c547';
          g.beginPath(); g.arc(camp.pos[0] * k, camp.pos[1] * k, (epic ? 4.5 : 2.5) * dpr, 0, Math.PI * 2); g.fill();
        } else if (epic && resp < 90) {
          g.fillStyle = '#ddd'; g.font = `${9 * dpr}px Inter`; g.textAlign = 'center';
          g.fillText(fmtTime(resp), camp.pos[0] * k, camp.pos[1] * k + 3 * dpr);
        }
      }
    }
    // unidades
    for (const e of ents.values()) {
      if (e.dying) continue;
      if (e.kind === K.MINION) {
        g.fillStyle = e.team === my ? '#7fb6ff' : '#ff7a85';
        g.fillRect(e.x * k - 1.5 * dpr, e.y * k - 1.5 * dpr, 3 * dpr, 3 * dpr);
      } else if (e.kind === K.MONSTER) {
        g.fillStyle = '#e8c547';
        g.beginPath(); g.arc(e.x * k, e.y * k, 2.5 * dpr, 0, Math.PI * 2); g.fill();
      } else if (e.kind === K.WARD) {
        g.fillStyle = '#ffe680';
        g.beginPath(); g.arc(e.x * k, e.y * k, 2 * dpr, 0, Math.PI * 2); g.fill();
      }
    }
    for (const e of ents.values()) {
      if (e.kind !== K.CHAMP || e.dying) continue;
      const c = CHAMPIONS[e.typeKey];
      const r = (e.id === this.g.myId ? 7 : 6) * dpr;
      g.beginPath(); g.arc(e.x * k, e.y * k, r, 0, Math.PI * 2);
      g.fillStyle = c ? c.color : '#fff'; g.fill();
      g.lineWidth = 2 * dpr;
      g.strokeStyle = e.id === this.g.myId ? '#ffffff' : e.team === my ? '#3d9bff' : '#ff3b4b';
      g.stroke();
      g.fillStyle = '#111'; g.font = `700 ${8 * dpr}px Inter`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(c ? c.name[0] : '?', e.x * k, e.y * k + 0.5);
    }
    // sinais
    const now = performance.now();
    for (const p of pings) {
      const t = (now - p.at) / 1000;
      if (t > 3) continue;
      g.strokeStyle = p.color; g.lineWidth = 2 * dpr;
      g.beginPath(); g.arc(p.x * k, p.y * k, (4 + (t % 1) * 10) * dpr, 0, Math.PI * 2); g.stroke();
    }
    // câmera
    if (frustum) {
      g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.2 * dpr;
      g.beginPath();
      frustum.forEach(([x, y], i) => (i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)));
      g.closePath(); g.stroke();
    }
  }
}

export { STRUCTURES, CAMP_DEFS };
