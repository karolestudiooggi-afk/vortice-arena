// =============================================================
//  Tropas, monstros e estruturas
// =============================================================

// Tropas ("Servos do Vórtice"). Crescem a cada 90 segundos.
export const MINIONS = {
  melee:  { name: 'Servo Guerreiro', hp: 477, hpGrow: 22, ad: 12, adGrow: 3.5, armor: 0, mr: 0, as: 1.25, range: 110, ms: 325, radius: 48, xp: 60, gold: 21, goldGrow: 0.5, aggro: 700 },
  caster: { name: 'Servo Arcano', hp: 296, hpGrow: 8.5, ad: 23, adGrow: 1.5, armor: 0, mr: 0, as: 0.667, range: 550, ms: 325, radius: 48, xp: 30, gold: 14, goldGrow: 0.25, aggro: 700, projSpeed: 650 },
  siege:  { name: 'Aríete do Vórtice', hp: 920, hpGrow: 60, ad: 41, adGrow: 1.5, armor: 0, mr: 0, as: 1.0, range: 300, ms: 325, radius: 65, xp: 93, gold: 60, goldGrow: 1, aggro: 700, projSpeed: 1200 },
  super:  { name: 'Colosso Menor', hp: 1600, hpGrow: 100, ad: 215, adGrow: 5, armor: 30, mr: -30, as: 0.85, range: 170, ms: 325, radius: 75, xp: 97, gold: 60, goldGrow: 0, aggro: 800 },
};
export const MINION_VS_CHAMP = 0.75;   // tropas causam menos dano a campeões
export const MINION_VS_STRUCT = 1.5;   // e mais dano a estruturas
// dano de torre em tropas como % da vida máxima
export const TOWER_VS_MINION = { melee: 0.45, caster: 0.7, siege: 0.14, super: 0.07 };

// Estruturas
export const STRUCT_STATS = {
  tower: {
    1: { name: 'Torre Externa', hp: 3600, ad: 160, armor: 40, mr: 40, as: 0.83 },
    2: { name: 'Torre Interna', hp: 3300, ad: 170, armor: 45, mr: 45, as: 0.83 },
    3: { name: 'Torre do Selo', hp: 3300, ad: 180, armor: 50, mr: 50, as: 0.83 },
    4: { name: 'Torre do Núcleo', hp: 2700, ad: 180, armor: 50, mr: 50, as: 0.83 },
  },
  inhib: { name: 'Selo Arcano', hp: 4000, armor: 20, mr: 20 },
  nexus: { name: 'Núcleo do Vórtice', hp: 5500, armor: 0, mr: 0, regen: 5 },
};
export const STRUCT_RADIUS = { tower: 110, inhib: 170, nexus: 260 };
export const TOWER_DMG_GROWTH = 4; // por minuto

// Monstros da selva
export const MONSTERS = {
  arcana:   { name: 'Sentinela Arcana', hp: 1500, ad: 42, armor: 12, mr: 12, as: 0.5, range: 175, radius: 110, xp: 200, gold: 100, color: '#4aa8ff', buff: 'arcana' },
  rubro:    { name: 'Brutamontes Rubro', hp: 1500, ad: 45, armor: 12, mr: 12, as: 0.5, range: 175, radius: 110, xp: 200, gold: 100, color: '#ff5533', buff: 'rubro' },
  sapo:     { name: 'Sapo das Brumas', hp: 1300, ad: 38, armor: 10, mr: 10, as: 0.6, range: 300, radius: 95, xp: 140, gold: 80, color: '#5fae6a' },
  lobo_alfa:{ name: 'Lobo Sombrio Alfa', hp: 1000, ad: 30, armor: 15, mr: 10, as: 0.625, range: 150, radius: 80, xp: 95, gold: 55, color: '#555a7a' },
  lobo:     { name: 'Lobo Sombrio', hp: 300, ad: 12, armor: 5, mr: 5, as: 0.625, range: 125, radius: 55, xp: 20, gold: 15, color: '#6b7090' },
  corvo_rei:{ name: 'Corvo-Rei de Cinza', hp: 850, ad: 24, armor: 15, mr: 10, as: 0.667, range: 300, radius: 75, xp: 60, gold: 35, color: '#8a8a8a' },
  corvo:    { name: 'Corvo de Cinza', hp: 220, ad: 9, armor: 5, mr: 5, as: 1.0, range: 300, radius: 45, xp: 20, gold: 8, color: '#a0a0a0' },
  golem:    { name: 'Golem de Pedra', hp: 1000, ad: 36, armor: 25, mr: 10, as: 0.6, range: 150, radius: 95, xp: 90, gold: 50, color: '#8a7a6a' },
  javali_lider:{ name: 'Javali Selvagem', hp: 1000, ad: 30, armor: 15, mr: 10, as: 0.625, range: 150, radius: 85, xp: 95, gold: 55, color: '#8a5a3a' },
  javali:   { name: 'Leitão Selvagem', hp: 300, ad: 12, armor: 5, mr: 5, as: 0.625, range: 125, radius: 55, xp: 20, gold: 15, color: '#a0704a' },
  morcego_rei:{ name: 'Morcego-Rei do Pântano', hp: 850, ad: 24, armor: 15, mr: 10, as: 0.667, range: 300, radius: 75, xp: 60, gold: 35, color: '#5a3a6a' },
  morcego:  { name: 'Morcego do Pântano', hp: 220, ad: 9, armor: 5, mr: 5, as: 1.0, range: 300, radius: 45, xp: 20, gold: 8, color: '#7a5a8a' },
  draco:    { name: 'Draco das Marés', hp: 5000, ad: 110, armor: 30, mr: 40, as: 0.5, range: 500, radius: 230, xp: 400, gold: 25, teamGold: 150, color: '#2ad1c9', epic: true },
  colosso:  { name: 'Colosso do Vórtice', hp: 9000, ad: 180, armor: 110, mr: 70, as: 0.5, range: 350, radius: 280, xp: 800, gold: 25, teamGold: 300, color: '#9b4dff', epic: true },
};

// Composição de cada acampamento: [tipoMonstro, deslocX, deslocY]
export const CAMP_DEFS = {
  arcana:   { name: 'Sentinela Arcana', respawn: 300, members: [['arcana', 0, 0]] },
  rubro:    { name: 'Brutamontes Rubro', respawn: 300, members: [['rubro', 0, 0]] },
  sapo:     { name: 'Sapo das Brumas', respawn: 135, members: [['sapo', 0, 0]] },
  lobos:    { name: 'Lobos Sombrios', respawn: 135, members: [['lobo_alfa', 0, 0], ['lobo', -160, 140], ['lobo', 160, 140]] },
  corvos:   { name: 'Corvos de Cinza', respawn: 135, members: [['corvo_rei', 0, 0], ['corvo', -170, -120], ['corvo', 170, -120], ['corvo', 0, 190]] },
  golens:   { name: 'Golens de Pedra', respawn: 135, members: [['golem', -110, 0], ['golem', 110, 0]] },
  javalis:  { name: 'Javalis Selvagens', respawn: 135, members: [['javali_lider', 0, 0], ['javali', -160, -140], ['javali', 160, -140]] },
  morcegos: { name: 'Morcegos do Pântano', respawn: 135, members: [['morcego_rei', 0, 0], ['morcego', -170, 120], ['morcego', 170, 120], ['morcego', 0, -190]] },
  draco:    { name: 'Draco das Marés', epic: true, members: [['draco', 0, 0]] },
  colosso:  { name: 'Colosso do Vórtice', epic: true, members: [['colosso', 0, 0]] },
};

export const CAMP_LEASH = 900;
// Quem leva o feitiço Punir é o "caçador": causa mais dano e recebe menos dano de monstros
export const HUNTER_DMG_VS_MONSTER = 1.4;
export const HUNTER_DMG_TAKEN_FROM_MONSTER = 0.65;

// Bônus dos buffs da selva (duração em s)
export const JUNGLE_BUFFS = {
  arcana: { name: 'Bênção Arcana', dur: 120, haste: 20, mpRegenPct: 0.01, desc: '+20 de Aceleração e regeneração de mana' },
  rubro:  { name: 'Fúria Rubra', dur: 120, desc: 'Ataques queimam (dano verdadeiro) e retardam o alvo' },
};
