// Simula uma partida completa só com bots (teste de estabilidade e balanceamento)
// Uso: node server/tools/simulate.js [minutosMax] [dificuldade]
import { Game } from '../game/Game.js';
import { ROLE_ORDER, ROLE_PICKS } from '../../shared/champions.js';
import { fmtTime, TEAM_NAMES } from '../../shared/constants.js';

const maxMin = Number(process.argv[2] || 50);
const diff = process.argv[3] || 'normal';

export function makeBotPlayers() {
  const players = [];
  const used = new Set();
  for (const team of [0, 1]) {
    for (const role of ROLE_ORDER) {
      const opts = ROLE_PICKS[role].filter(c => !used.has(`${team}_${c}`));
      const champId = opts[Math.floor(Math.random() * opts.length)];
      used.add(`${team}_${champId}`);
      players.push({ playerId: `bot_${team}_${role}`, name: `Bot ${role.toUpperCase()}`, champId, team, isBot: true, role });
    }
  }
  return players;
}

const g = new Game({ players: makeBotPlayers(), botDifficulty: diff });
const t0 = Date.now();
let lastReport = 0;
let maxStep = 0;
while (!g.over && g.time < maxMin * 60) {
  const s = performance.now();
  g.step();
  const el = performance.now() - s;
  if (el > maxStep) maxStep = el;
  g.events.length = 0;
  if (g.time - lastReport >= 120) {
    lastReport = g.time;
    const champs = g.champions();
    const line = champs.map(c => `${c.champId}:${c.level}/${c.kills}-${c.deaths}-${c.assists}/${c.cs}cs/${Math.round(c.goldEarned)}g`).join(' ');
    console.log(`[${fmtTime(g.time)}] abates ${g.teams[0].kills}x${g.teams[1].kills} torres ${g.teams[0].towers}x${g.teams[1].towers} draco ${g.teams[0].draco}x${g.teams[1].draco} unidades=${g.units.size}`);
    console.log('   ', line);
  }
}
const wall = (Date.now() - t0) / 1000;
console.log('----');
console.log(g.over ? `Vencedor: ${TEAM_NAMES[g.winner]} em ${fmtTime(g.time)}` : `Sem vencedor após ${fmtTime(g.time)}`);
console.log(`tempo real ${wall.toFixed(1)}s  (${(g.tick / wall).toFixed(0)} ticks/s, pior tick ${maxStep.toFixed(1)}ms)`);
for (const c of g.champions()) console.log(` ${TEAM_NAMES[c.team].padEnd(10)} ${c.champId.padEnd(9)} nv${c.level} ${c.kills}/${c.deaths}/${c.assists} cs${c.cs} itens: ${c.items.filter(Boolean).map(s => s.id).join(',')}`);
