// =============================================================
//  Vórtice: Arena das Lendas — telas (login, menu, salas) e início
// =============================================================
import './style.css';
import { Net } from './net.js';
import { GameClient } from './game/GameClient.js';
import { ChampionPreview } from './ui/preview.js';
import { abilityTooltip, passiveTooltip, esc } from './ui/describe.js';
import { CHAMPIONS, CHAMPION_LIST, ROLE_NAMES, ROLE_ORDER } from '@shared/champions.js';
import { SPELLS, SPELL_IDS } from '@shared/spells.js';
import { ITEMS } from '@shared/items.js';
import { GAME_NAME, VERSION, TEAM_NAMES, fmtTime } from '@shared/constants.js';

const $ = (sel, root = document) => root.querySelector(sel);

// ---------- cursores próprios (maiores e mais visíveis) ----------
function svgCursor(svg, x, y, fallback) {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, ${fallback}`;
}
const ARROW = (fill, glow) => `<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40' viewBox='0 0 40 40'>
  <defs><filter id='g' x='-30%' y='-30%' width='160%' height='160%'><feDropShadow dx='0' dy='1' stdDeviation='1.2' flood-color='${glow}' flood-opacity='.9'/></filter></defs>
  <path filter='url(#g)' d='M4 3 L4 31 L11.5 24 L17 36 L23 33.5 L17.5 22 L28 22 Z' fill='${fill}' stroke='#1a1206' stroke-width='2.4' stroke-linejoin='round'/>
  <path d='M7 9 L7 24 L11 20' fill='none' stroke='rgba(255,255,255,.55)' stroke-width='1.6' stroke-linecap='round'/></svg>`;
const SWORD = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'>
  <g stroke='#1a0507' stroke-width='2.4' stroke-linejoin='round' stroke-linecap='round'>
  <path d='M4 4 L9 4 L30 25 L25 30 L4 9 Z' fill='#ff4d5e'/>
  <path d='M22 33 L33 22 L36 25 L25 36 Z' fill='#ffd36b'/>
  <path d='M31 31 L40 40' stroke-width='5'/><path d='M31 31 L40 40' stroke='#8a5a2b' stroke-width='2.6'/></g></svg>`;
const AIM = `<svg xmlns='http://www.w3.org/2000/svg' width='44' height='44' viewBox='0 0 44 44'>
  <circle cx='22' cy='22' r='13' fill='none' stroke='#1a1206' stroke-width='5'/><circle cx='22' cy='22' r='13' fill='none' stroke='#ffd36b' stroke-width='2.5'/>
  <path d='M22 2 V12 M22 32 V42 M2 22 H12 M32 22 H42' stroke='#1a1206' stroke-width='5'/><path d='M22 2 V12 M22 32 V42 M2 22 H12 M32 22 H42' stroke='#ffd36b' stroke-width='2.5'/>
  <circle cx='22' cy='22' r='2.5' fill='#ffd36b' stroke='#1a1206'/></svg>`;
document.documentElement.style.setProperty('--cur-default', svgCursor(ARROW('#ffd36b', '#000'), 4, 3, 'auto'));
document.documentElement.style.setProperty('--cur-pointer', svgCursor(ARROW('#fff1b8', '#ffb000'), 4, 3, 'pointer'));
document.documentElement.style.setProperty('--cur-attack', svgCursor(SWORD, 4, 4, 'crosshair'));
document.documentElement.style.setProperty('--cur-aim', svgCursor(AIM, 22, 22, 'crosshair'));
const screens = $('#screens');
const net = new Net();
const state = {
  token: localStorage.getItem('vortice.token') || null,
  guestId: localStorage.getItem('vortice.guestId') || null,
  guestName: localStorage.getItem('vortice.guestName') || '',
  player: null,
  rooms: [],
  room: null,
  game: null,
  pick: JSON.parse(localStorage.getItem('vortice.pick') || 'null') || { champId: 'brasa', spells: ['lampejo', 'incendiar'], difficulty: 'normal', role: 'mid' },
  screen: null,
  preview: null,
};

function savePick() { localStorage.setItem('vortice.pick', JSON.stringify(state.pick)); }

export function toast(msg, kind = '') {
  const t = $('#toast');
  const d = document.createElement('div');
  d.className = `toast ${kind}`;
  d.textContent = msg;
  t.appendChild(d);
  setTimeout(() => d.classList.add('fade'), 3000);
  setTimeout(() => d.remove(), 3600);
}

// ------------------------------------------------------------ rede
net.on((m) => {
  if (state.game && (m.t === 's' || m.t === 'end')) { state.game.onMessage(m); return; }
  switch (m.t) {
    case 'welcome':
      state.player = m.player;
      if (m.player.guestId) { state.guestId = m.player.guestId; localStorage.setItem('vortice.guestId', m.player.guestId); }
      if (!state.game && (!state.screen || state.screen === 'login' || state.screen === 'connecting')) showMenu();
      break;
    case 'rooms': state.rooms = m.rooms; if (state.screen === 'rooms') renderRooms(); break;
    case 'room': state.room = m; if (!state.game && state.screen !== 'quick') showRoom(); break;
    case 'start': startGame(m); break;
    case 'error': toast(m.msg, 'bad'); break;
    case 'roomChat': if (state.screen === 'room') appendRoomChat(m); break;
    case '_close': if (!state.game && state.screen !== 'login') setStatus('Reconectando ao servidor...'); break;
    case '_open': setStatus(''); break;
  }
});

function setStatus(text) {
  let s = $('#netstatus');
  if (!s) { s = document.createElement('div'); s.id = 'netstatus'; document.body.appendChild(s); }
  s.textContent = text;
  s.classList.toggle('hidden', !text);
}

function connect() {
  const hello = state.token ? { t: 'hello', token: state.token } : { t: 'hello', guestId: state.guestId, name: state.guestName };
  if (net.ws) { net.hello = hello; net.ws.close(); return; }
  net.connect(hello);
}

// ------------------------------------------------------------ telas
function frame(inner, cls = '') {
  if (state.preview) { state.preview.destroy(); state.preview = null; }
  screens.classList.remove('hidden');
  screens.innerHTML = `
    <div class="bg-vortex"></div>
    <div class="screen ${cls}">
      <header class="topbar">
        <div class="logo" id="logo-home"><span class="logo-mark">◎</span><div><b>VÓRTICE</b><small>Arena das Lendas</small></div></div>
        ${state.player ? `<div class="userbox"><span>${state.player.guest ? '👤' : '🛡️'} ${esc(state.player.name)}</span>${state.player.guest ? '<button id="btn-login2" class="link">Criar conta</button>' : ''}<button id="btn-logout" class="link">Sair</button></div>` : ''}
      </header>
      ${inner}
      <footer class="foot">${GAME_NAME} · v${VERSION}</footer>
    </div>`;
  const home = $('#logo-home');
  if (home && state.player) home.onclick = showMenu;
  const lo = $('#btn-logout');
  if (lo) lo.onclick = () => { localStorage.removeItem('vortice.token'); state.token = null; state.player = null; net.close(); net.ws = null; showLogin(); };
  const l2 = $('#btn-login2');
  if (l2) l2.onclick = () => showLogin('register');
}

function showLogin(tab = 'login') {
  state.screen = 'login';
  frame(`
    <div class="login-wrap">
      <div class="hero">
        <h1>VÓRTICE</h1>
        <h2>Arena das Lendas</h2>
        <p>Cinco contra cinco. Três rotas. Um Núcleo para destruir.<br/>Escolha sua lenda e entre no Vale do Vórtice — direto do navegador.</p>
        <div class="hero-champs">${CHAMPION_LIST.map(c => `<span class="chip big" style="--c:${c.color}" title="${esc(c.name)}">${esc(c.name[0])}</span>`).join('')}</div>
      </div>
      <div class="card login-card">
        <div class="tabs"><button data-tab="login" class="${tab === 'login' ? 'on' : ''}">Entrar</button><button data-tab="register" class="${tab === 'register' ? 'on' : ''}">Criar conta</button><button data-tab="guest" class="${tab === 'guest' ? 'on' : ''}">Convidado</button></div>
        <form id="authform">
          ${tab === 'guest' ? `
            <label>Seu apelido<input name="name" maxlength="20" placeholder="Ex.: Mestre_do_Vórtice" value="${esc(state.guestName)}" /></label>
            <p class="muted">Jogue sem conta. Suas estatísticas não ficam salvas no perfil.</p>
            <button class="big" type="submit">Jogar como convidado</button>` : `
            <label>Usuário<input name="username" maxlength="20" autocomplete="username" required /></label>
            <label>Senha<input name="password" type="password" autocomplete="${tab === 'login' ? 'current-password' : 'new-password'}" required /></label>
            <button class="big" type="submit">${tab === 'login' ? 'Entrar' : 'Criar conta e jogar'}</button>`}
          <div class="err" id="autherr"></div>
        </form>
      </div>
    </div>`, 'login');
  screens.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => showLogin(b.dataset.tab));
  $('#authform').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    if (tab === 'guest') {
      state.guestName = String(fd.get('name') || '').trim();
      localStorage.setItem('vortice.guestName', state.guestName);
      state.token = null;
      state.screen = 'connecting';
      connect();
      return;
    }
    try {
      const r = await fetch(`/api/${tab === 'login' ? 'login' : 'register'}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }) });
      const data = await r.json();
      if (!r.ok) throw new Error(data.error || 'Erro');
      state.token = data.token;
      localStorage.setItem('vortice.token', data.token);
      state.screen = 'connecting';
      connect();
    } catch (err) { $('#autherr').textContent = err.message; }
  };
}

function showMenu() {
  state.screen = 'menu';
  state.room = null;
  frame(`
    <div class="menu-grid">
      <button class="tile primary" id="m-quick"><span>⚔️</span><b>Jogar contra bots</b><small>Partida 5v5 imediata. Bots completam os dois times.</small></button>
      <button class="tile" id="m-rooms"><span>🏰</span><b>Salas personalizadas</b><small>Crie uma sala e jogue com amigos (vagas vazias viram bots).</small></button>
      <button class="tile" id="m-champs"><span>🧙</span><b>Campeões</b><small>Conheça as 10 lendas, seus poderes e atributos.</small></button>
      <button class="tile" id="m-profile"><span>📜</span><b>Perfil e histórico</b><small>Vitórias, campeões favoritos e últimas partidas.</small></button>
      <button class="tile" id="m-help"><span>📖</span><b>Como jogar</b><small>Controles, objetivos e dicas do Vale do Vórtice.</small></button>
    </div>`);
  $('#m-quick').onclick = showQuick;
  $('#m-rooms').onclick = () => { state.screen = 'rooms'; net.send({ t: 'listRooms' }); renderRooms(); };
  $('#m-champs').onclick = showChampions;
  $('#m-profile').onclick = showProfile;
  $('#m-help').onclick = showHelp;
}

function champGrid(selected) {
  return `<div class="champ-grid">${CHAMPION_LIST.map(c => `
    <button class="champ-card${c.id === selected ? ' sel' : ''}" data-champ="${c.id}" style="--c:${c.color}">
      <span class="chip big">${esc(c.name[0])}</span><b>${esc(c.name)}</b><small>${esc(c.role)}</small>
    </button>`).join('')}</div>`;
}

function champDetail(c) {
  return `
    <div class="cd-head"><h3 style="color:${c.color}">${esc(c.name)}</h3><span>${esc(c.title)}</span></div>
    <div class="cd-tags"><span>${esc(c.role)}</span><span>${c.lanes.map(l => ROLE_NAMES[l]).join(' / ')}</span><span>Dificuldade: ${'★'.repeat(c.difficulty)}${'☆'.repeat(3 - c.difficulty)}</span></div>
    <p class="lore">${esc(c.lore)}</p>
    <div class="cd-stats">
      <span>❤️ Vida ${c.base.hp}</span><span>⚔️ Dano ${c.base.ad}</span><span>🛡️ Armadura ${c.base.armor}</span>
      <span>🏹 Alcance ${c.base.range}</span><span>👟 Velocidade ${c.base.ms}</span><span>💧 Mana ${c.base.mp}</span>
    </div>
    <div class="cd-abils">
      <div class="abil-desc">${passiveTooltip(c)}</div>
      ${['Q', 'W', 'E', 'R'].map(k => `<div class="abil-desc">${abilityTooltip(c, k, 0)}</div>`).join('')}
    </div>`;
}

function spellPicker(spells) {
  return `<div class="spell-pick">${SPELL_IDS.map(id => `<button class="spell-btn${spells.includes(id) ? ' on' : ''}" data-spell="${id}" title="${esc(SPELLS[id].desc)}"><span>${SPELLS[id].icon}</span>${esc(SPELLS[id].name)}</button>`).join('')}</div>`;
}

function bindSpellPicker(root, getSpells, setSpells) {
  root.querySelectorAll('[data-spell]').forEach(b => b.onclick = () => {
    let sp = getSpells().slice();
    const id = b.dataset.spell;
    if (sp.includes(id)) return;
    sp = [sp[1], id];
    setSpells(sp);
  });
}

function showQuick() {
  state.screen = 'quick';
  const p = state.pick;
  const c = CHAMPIONS[p.champId];
  frame(`
    <div class="select-layout">
      <div class="select-left">
        <h2>Escolha sua lenda</h2>
        ${champGrid(p.champId)}
        <h3>Função</h3>
        <div class="role-pick">${ROLE_ORDER.map(r => `<button class="${p.role === r ? 'on' : ''}" data-role="${r}">${ROLE_NAMES[r]}</button>`).join('')}</div>
        <h3>Feitiços de invocador <small>(escolha 2)</small></h3>
        ${spellPicker(p.spells)}
        <h3>Dificuldade dos bots</h3>
        <div class="role-pick">${[['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([d, n]) => `<button class="${p.difficulty === d ? 'on' : ''}" data-diff="${d}">${n}</button>`).join('')}</div>
        <div class="actions"><button class="ghost" id="back">← Voltar</button><button class="big" id="go">⚔️ Iniciar partida</button></div>
      </div>
      <div class="select-right">
        <div class="preview3d" id="preview"></div>
        <div class="champ-detail">${champDetail(c)}</div>
      </div>
    </div>`, 'wide');
  state.preview = new ChampionPreview($('#preview'));
  state.preview.show(p.champId);
  screens.querySelectorAll('[data-champ]').forEach(b => b.onclick = () => {
    p.champId = b.dataset.champ;
    p.spells = CHAMPIONS[p.champId].spells.slice();
    p.role = CHAMPIONS[p.champId].lanes[0];
    savePick();
    showQuick();
  });
  screens.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { p.role = b.dataset.role; if (p.role === 'jg' && !p.spells.includes('punir')) p.spells = ['lampejo', 'punir']; savePick(); showQuick(); });
  screens.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { p.difficulty = b.dataset.diff; savePick(); showQuick(); });
  bindSpellPicker(screens, () => p.spells, (sp) => { p.spells = sp; savePick(); showQuick(); });
  $('#back').onclick = showMenu;
  $('#go').onclick = () => {
    $('#go').disabled = true;
    $('#go').textContent = 'Carregando o Vale...';
    net.send({ t: 'quick', champId: p.champId, spells: p.spells, difficulty: p.difficulty, role: p.role });
  };
}

function renderRooms() {
  state.screen = 'rooms';
  frame(`
    <div class="rooms-wrap card">
      <div class="rooms-head"><h2>Salas personalizadas</h2><button id="refresh" class="ghost">↻ Atualizar</button></div>
      <div class="room-create"><input id="roomname" maxlength="32" placeholder="Nome da sala" /><button id="create" class="big">Criar sala</button></div>
      <div class="room-list">${state.rooms.length ? state.rooms.map(r => `
        <div class="room-item"><b>${esc(r.name)}</b><span>Anfitrião: ${esc(r.host)}</span><span>${r.players}/10 jogadores</span><span class="st ${r.state}">${r.state === 'lobby' ? 'Aguardando' : 'Em partida'}</span>
        <button data-join="${r.id}" ${r.state !== 'lobby' ? 'disabled' : ''}>Entrar</button></div>`).join('') : '<p class="muted">Nenhuma sala aberta. Crie a sua e chame os amigos!</p>'}</div>
      <div class="actions"><button class="ghost" id="back">← Voltar</button></div>
    </div>`);
  $('#refresh').onclick = () => net.send({ t: 'listRooms' });
  $('#create').onclick = () => net.send({ t: 'createRoom', name: $('#roomname').value || undefined });
  screens.querySelectorAll('[data-join]').forEach(b => b.onclick = () => net.send({ t: 'joinRoom', id: b.dataset.join }));
  $('#back').onclick = showMenu;
}

function showRoom() {
  const r = state.room;
  if (!r) return;
  const firstRender = state.screen !== 'room';
  state.screen = 'room';
  const myPid = state.player?.id;
  const isHost = r.host === myPid;
  const mySlot = r.slots.find(s => s && s.playerId === myPid);
  const slotHtml = (s, i) => s ? `
      <div class="slot-row filled${s.playerId === myPid ? ' me' : ''}"><span class="chip" style="--c:${CHAMPIONS[s.champId].color}">${esc(CHAMPIONS[s.champId].name[0])}</span>
      <b>${esc(s.name)}</b><span>${esc(CHAMPIONS[s.champId].name)}</span><span class="sp">${s.spells.map(x => SPELLS[x]?.icon || '').join('')}</span>${s.playerId === r.host ? '<span class="host">👑</span>' : ''}</div>`
    : `<button class="slot-row empty" data-slot="${i}">🤖 Bot (clique para mover-se para cá)</button>`;
  const chatLog = firstRender ? '' : ($('#roomchat')?.innerHTML || '');
  frame(`
    <div class="room-wrap">
      <div class="room-top"><h2>🏰 ${esc(r.name)}</h2><span class="muted">Código: ${esc(r.id)} · Bots: ${{ facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' }[r.difficulty]}</span></div>
      <div class="teams">
        <div class="team t0"><h3>${TEAM_NAMES[0]}</h3>${r.slots.slice(0, 5).map((s, i) => slotHtml(s, i)).join('')}</div>
        <div class="team t1"><h3>${TEAM_NAMES[1]}</h3>${r.slots.slice(5).map((s, i) => slotHtml(s, i + 5)).join('')}</div>
      </div>
      <div class="room-bottom">
        <div class="room-pick card">
          <h3>Seu campeão</h3>
          ${champGrid(mySlot?.champId)}
          <h3>Feitiços</h3>
          ${spellPicker(mySlot?.spells || [])}
        </div>
        <div class="room-side card">
          <div class="roomchat" id="roomchat">${chatLog}</div>
          <input id="roomchatin" maxlength="140" placeholder="Conversar na sala..." />
          ${isHost ? `<div class="role-pick">${[['facil', 'Fácil'], ['normal', 'Normal'], ['dificil', 'Difícil']].map(([d, n]) => `<button class="${r.difficulty === d ? 'on' : ''}" data-diff="${d}">${n}</button>`).join('')}</div>` : ''}
          <div class="actions">
            <button class="ghost" id="leave">Sair da sala</button>
            ${isHost ? '<button class="big" id="start">⚔️ Iniciar partida</button>' : '<span class="muted">Aguardando o anfitrião iniciar...</span>'}
          </div>
        </div>
      </div>
    </div>`, 'wide');
  screens.querySelectorAll('[data-slot]').forEach(b => b.onclick = () => net.send({ t: 'slot', idx: Number(b.dataset.slot) }));
  screens.querySelectorAll('[data-champ]').forEach(b => b.onclick = () => net.send({ t: 'pick', champId: b.dataset.champ, spells: CHAMPIONS[b.dataset.champ].spells }));
  bindSpellPicker(screens, () => mySlot?.spells || ['lampejo', 'curar'], (sp) => net.send({ t: 'pick', champId: mySlot?.champId, spells: sp }));
  screens.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => net.send({ t: 'difficulty', difficulty: b.dataset.diff }));
  $('#leave').onclick = () => { net.send({ t: 'leaveRoom' }); state.room = null; renderRooms(); };
  const st = $('#start');
  if (st) st.onclick = () => net.send({ t: 'start' });
  const ci = $('#roomchatin');
  ci.onkeydown = (e) => { if (e.key === 'Enter' && ci.value.trim()) { net.send({ t: 'roomChat', text: ci.value.trim() }); ci.value = ''; } };
}

function appendRoomChat(m) {
  const log = $('#roomchat');
  if (!log) return;
  const d = document.createElement('div');
  d.innerHTML = `<b>${esc(m.from)}:</b> ${esc(m.text)}`;
  log.appendChild(d);
  log.scrollTop = log.scrollHeight;
}

function showChampions(sel = 'brasa') {
  state.screen = 'champs';
  const c = CHAMPIONS[typeof sel === 'string' ? sel : 'brasa'];
  frame(`
    <div class="select-layout">
      <div class="select-left">
        <h2>Campeões do Vórtice</h2>
        ${champGrid(c.id)}
        <div class="actions"><button class="ghost" id="back">← Voltar</button><button class="big" id="playthis">Jogar com ${esc(c.name)}</button></div>
      </div>
      <div class="select-right">
        <div class="preview3d" id="preview"></div>
        <div class="champ-detail">${champDetail(c)}</div>
      </div>
    </div>`, 'wide');
  state.preview = new ChampionPreview($('#preview'));
  state.preview.show(c.id);
  screens.querySelectorAll('[data-champ]').forEach(b => b.onclick = () => showChampions(b.dataset.champ));
  $('#back').onclick = showMenu;
  $('#playthis').onclick = () => { state.pick.champId = c.id; state.pick.spells = c.spells.slice(); state.pick.role = c.lanes[0]; savePick(); showQuick(); };
}

async function showProfile() {
  state.screen = 'profile';
  if (!state.token) {
    frame(`<div class="card narrow"><h2>Perfil</h2><p>Você está jogando como convidado. Crie uma conta para salvar vitórias, campeões favoritos e histórico de partidas.</p><div class="actions"><button class="ghost" id="back">← Voltar</button><button class="big" id="reg">Criar conta</button></div></div>`);
    $('#back').onclick = showMenu;
    $('#reg').onclick = () => showLogin('register');
    return;
  }
  frame('<div class="card narrow"><p>Carregando perfil...</p></div>');
  try {
    const [r, lb] = await Promise.all([
      fetch('/api/profile', { headers: { Authorization: `Bearer ${state.token}` } }).then(x => x.json()),
      fetch('/api/leaderboard').then(x => x.json()),
    ]);
    if (r.error) throw new Error(r.error);
    const t = r.totals;
    const wr = t.games ? Math.round(t.wins / t.games * 100) : 0;
    frame(`
      <div class="profile">
        <div class="card"><h2>🛡️ ${esc(r.user.name)}</h2>
          <div class="pstats"><div><b>${t.games}</b><small>Partidas</small></div><div><b>${t.wins}</b><small>Vitórias</small></div><div><b>${wr}%</b><small>Taxa de vitória</small></div><div><b>${t.kills}/${t.deaths}/${t.assists}</b><small>A / M / Ass</small></div></div>
          <h3>Campeões mais jogados</h3>
          <div class="pchamps">${r.champions.map(c => `<span class="pc"><span class="chip" style="--c:${CHAMPIONS[c.champion]?.color}">${esc(CHAMPIONS[c.champion]?.name[0] || '?')}</span>${esc(CHAMPIONS[c.champion]?.name || c.champion)} · ${c.games} jogos · ${Math.round(c.wins / c.games * 100)}%</span>`).join('') || '<p class="muted">Jogue uma partida para aparecer aqui.</p>'}</div>
          <h3>Últimas partidas</h3>
          <table class="hist"><thead><tr><th></th><th>Campeão</th><th>A/M/Ass</th><th>CS</th><th>Nível</th><th>Duração</th><th>Itens</th></tr></thead><tbody>
            ${r.recent.map(m => `<tr class="${m.win ? 'win' : 'lose'}"><td>${m.win ? 'Vitória' : 'Derrota'}</td><td>${esc(CHAMPIONS[m.champion]?.name || m.champion)}</td><td>${m.kills}/${m.deaths}/${m.assists}</td><td>${m.cs}</td><td>${m.level}</td><td>${fmtTime(m.duration)}</td><td>${String(m.items || '').split(',').filter(Boolean).map(i => ITEMS[i]?.icon || '').join('')}</td></tr>`).join('')}
          </tbody></table>
        </div>
        <div class="card"><h3>🏆 Ranking</h3><ol class="lb">${lb.map(u => `<li><b>${esc(u.username)}</b><span>${u.wins} vitórias · ${u.games} jogos</span></li>`).join('') || '<p class="muted">Ainda sem partidas registradas.</p>'}</ol></div>
      </div>
      <div class="actions center"><button class="ghost" id="back">← Voltar</button></div>`, 'wide');
    $('#back').onclick = showMenu;
  } catch (e) {
    frame(`<div class="card narrow"><p>Não foi possível carregar o perfil: ${esc(e.message)}</p><button class="ghost" id="back">← Voltar</button></div>`);
    $('#back').onclick = showMenu;
  }
}

function showHelp() {
  state.screen = 'help';
  frame(`
    <div class="card help">
      <h2>📖 Como jogar</h2>
      <div class="help-cols">
        <div>
          <h3>Objetivo</h3>
          <p>Dois times de 5 lendas — <b style="color:#3d9bff">Aurora</b> (oeste) e <b style="color:#ff4d5e">Crepúsculo</b> (leste). Vence quem destruir o <b>Núcleo do Vórtice</b> inimigo.</p>
          <p>Cada rota (Norte, Central e Sul) tem 3 torres e um <b>Selo Arcano</b>. A ordem importa: uma estrutura só pode ser atacada quando a anterior cair. Destruir um Selo faz sua rota enviar <b>Super Tropas</b>.</p>
          <h3>Ouro e experiência</h3>
          <p>Dê o <b>último golpe</b> nas tropas e monstros para ganhar ouro. Estar perto quando elas morrem dá experiência. Suba até o nível 18 e libere a habilidade suprema (R) nos níveis 6, 11 e 16.</p>
          <h3>Selva e objetivos</h3>
          <p><b>Sentinela Arcana</b> (azul) dá aceleração e mana. <b>Brutamontes Rubro</b> (vermelho) faz seus ataques queimarem. No rio, o <b>Draco das Marés</b> (5:00) dá +5% de dano permanente ao time, e o <b>Colosso do Vórtice</b> (15:00) fortalece o time e as tropas próximas.</p>
          <p>Leve o feitiço <b>Punir</b> para caçar na selva: quem o carrega causa mais dano e sofre menos dos monstros.</p>
        </div>
        <div>
          <h3>Controles</h3>
          <ul class="keys">
            <li><kbd>Botão direito</kbd> mover / atacar (segure para seguir o cursor)</li>
            <li><kbd>Q</kbd> <kbd>W</kbd> <kbd>E</kbd> <kbd>R</kbd> habilidades — segure para mirar e solte para lançar</li>
            <li><kbd>Ctrl</kbd> + <kbd>Q/W/E/R</kbd> subir habilidade de nível</li>
            <li><kbd>D</kbd> <kbd>F</kbd> feitiços de invocador</li>
            <li><kbd>A</kbd> + clique: ataque em movimento · <kbd>S</kbd> parar</li>
            <li><kbd>B</kbd> voltar à base · <kbd>P</kbd> loja · <kbd>4</kbd> totem de visão · <kbd>1</kbd>-<kbd>6</kbd> usar item</li>
            <li><kbd>Tab</kbd> placar · <kbd>Y</kbd> travar câmera · <kbd>Espaço</kbd> centralizar · setas/bordas movem a câmera</li>
            <li><kbd>Alt</kbd> + clique: sinalizar · <kbd>Enter</kbd> chat · <kbd>Esc</kbd> menu</li>
          </ul>
          <h3>Dicas</h3>
          <p>Fique atrás das suas tropas na rota: as torres atacam primeiro as tropas. Se você atacar um campeão inimigo perto da torre dele, a torre mira você! Moitas escondem você de inimigos que estão fora dela.</p>
        </div>
      </div>
      <div class="actions"><button class="ghost" id="back">← Voltar</button></div>
    </div>`);
  $('#back').onclick = showMenu;
}

function startGame(m) {
  if (m.quick) state.room = null;
  if (state.game) { state.game.destroy(); state.game = null; }
  if (state.preview) { state.preview.destroy(); state.preview = null; }
  screens.classList.add('hidden');
  screens.innerHTML = '';
  state.screen = 'game';
  try {
    state.game = new GameClient({
      net, start: m, playerId: state.player?.id,
      onExit: (ended) => {
        state.game = null;
        if (ended && state.room && state.room.state === 'lobby' && !m.quick) showRoom();
        else { state.room = null; showMenu(); net.send({ t: 'listRooms' }); }
      },
    });
  } catch (e) {
    console.error(e);
    toast('Não foi possível iniciar o 3D (WebGL). Tente outro navegador.', 'bad');
    showMenu();
  }
}

// ------------------------------------------------------------ início
if (state.token || state.guestName) { state.screen = 'connecting'; frame('<div class="card narrow"><p>Conectando ao Vale do Vórtice...</p></div>'); connect(); }
else showLogin();
