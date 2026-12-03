// =============================================================
//  Vórtice: Arena das Lendas — constantes globais do jogo
//  Todas as distâncias estão em "unidades de jogo" (o mapa tem 14000x14000).
//  No cliente 3D, 100 unidades de jogo = 1 unidade do Three.js.
// =============================================================

export const GAME_NAME = 'Vórtice: Arena das Lendas';
export const GAME_SHORT = 'Vórtice';
export const VERSION = '0.1.0';

// ---------- Mapa ----------
export const MAP_SIZE = 14000;
export const CELL = 100;                 // tamanho da célula de navegação
export const GRID = MAP_SIZE / CELL;     // 140 x 140 células
export const WORLD_SCALE = 0.01;         // jogo -> Three.js

// ---------- Rede / simulação ----------
export const TICK_RATE = 30;             // ticks por segundo no servidor
export const SNAPSHOT_EVERY = 2;         // envia estado a cada 2 ticks (15/s)
export const SCOREBOARD_EVERY = 30;      // placar a cada 1s

// ---------- Times ----------
export const TEAM_AURORA = 0;
export const TEAM_CREPUSCULO = 1;
export const TEAM_NEUTRAL = 2;
export const TEAM_NAMES = ['Aurora', 'Crepúsculo', 'Neutro'];
export const TEAM_COLORS = [0x3d9bff, 0xff4d5e, 0xe8c547];
export const TEAM_CSS = ['#3d9bff', '#ff4d5e', '#e8c547'];
export const TEAM_SIZE = 5;

// ---------- Progressão ----------
export const MAX_LEVEL = 18;
// XP necessário para ir do nível L para L+1 (índice = L-1)
export const XP_TO_NEXT = Array.from({ length: MAX_LEVEL - 1 }, (_, i) => 180 + 100 * (i + 1));
// XP dado ao abater um campeão, pelo nível da vítima (índice = nível-1)
export const CHAMP_KILL_XP = [42, 114, 144, 174, 204, 234, 308, 392, 486, 590, 640, 690, 740, 790, 840, 890, 940, 990];
export const XP_SHARE_RANGE = 1500;      // raio para ganhar XP de tropas/monstros
export const ULT_LEVELS = [6, 11, 16];

// ---------- Ouro ----------
export const START_GOLD = 500;
export const PASSIVE_GOLD_START = 65;    // segundos
export const PASSIVE_GOLD_PER_SEC = 2.04;
export const KILL_GOLD = 300;
export const FIRST_BLOOD_BONUS = 100;
export const ASSIST_WINDOW = 10;         // segundos
export const SELL_RATIO = 0.7;

// ---------- Tempo de renascimento (por nível) ----------
export const RESPAWN_BY_LEVEL = [8, 9, 10, 11, 12, 14, 16, 19, 22, 25, 28, 30, 32, 34, 36, 38, 40, 42];

// ---------- Tropas (Servos do Vórtice) ----------
export const FIRST_WAVE_AT = 45;         // s
export const WAVE_INTERVAL = 30;         // s
export const MINION_SPAWN_GAP = 0.8;     // s entre cada tropa da onda

// ---------- Monstros ----------
export const CAMP_FIRST_SPAWN = 75;      // s
export const DRACO_FIRST_SPAWN = 300;    // 5:00
export const DRACO_RESPAWN = 300;
export const COLOSSO_FIRST_SPAWN = 900;  // 15:00
export const COLOSSO_RESPAWN = 360;
export const COLOSSO_BUFF_DURATION = 150;
export const DRACO_STACK_BONUS = 0.05;   // +5% de dano por Draco abatido
export const DRACO_MAX_STACKS = 4;

// ---------- Estruturas ----------
export const INHIB_RESPAWN = 240;
export const TOWER_RANGE = 775;
export const TOWER_CALL_FOR_HELP = 1400;
export const TOWER_WARMUP_PER_HIT = 0.4; // +40% por acerto consecutivo em campeão
export const TOWER_WARMUP_MAX = 1.2;
export const PLATING_END = 840;          // placas caem aos 14:00
export const PLATE_GOLD = 125;
export const BACKDOOR_REDUCTION = 0.5;   // estruturas sem tropas inimigas por perto tomam 50% menos dano

// ---------- Fonte / Loja ----------
export const FOUNTAIN_RADIUS = 1250;
export const SHOP_RADIUS = 1400;
export const RECALL_TIME = 8;
export const RECALL_TIME_COLOSSO = 4;

// ---------- Visão ----------
export const VISION = {
  champion: 1250,
  minion: 800,
  tower: 1150,
  inhib: 800,
  nexus: 1000,
  ward: 900,
  fountain: 1400,
};
export const WARD_DURATION = 90;
export const WARD_RANGE = 600;
export const WARD_CHARGES = 2;
export const WARD_RECHARGE = 90;
export const MAX_WARDS = 3;

// ---------- Miscelânea ----------
export const MELEE_RANGE = 125;
export const ITEM_SLOTS = 6;
export const COMBAT_TIMEOUT = 4;         // s sem combate para "fora de combate"
export const MIN_ATTACK_SPEED = 0.2;
export const MAX_ATTACK_SPEED = 2.5;
export const MAX_HASTE = 200;

export const SPELL_KEYS = ['Q', 'W', 'E', 'R'];

export function xpForLevel(level) {
  // XP acumulado necessário para atingir "level"
  let total = 0;
  for (let i = 1; i < level; i++) total += XP_TO_NEXT[i - 1];
  return total;
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
