// =============================================================
//  Loja — itens de Vórtice
//  stats: ad, ap, hp, mp, armor, mr, as (% vel. ataque), ms (fixo), msPct,
//         haste (aceleração de habilidade), crit (%), lifesteal (0-1),
//         apen / mpen (penetração % de armadura / resist. mágica), hpRegen, mpRegen
// =============================================================

export const ITEMS = {
  // ---------- Básicos ----------
  lamina:   { name: 'Lâmina Curta', cost: 350, icon: '🗡️', tier: 1, stats: { ad: 10 } },
  grimorio: { name: 'Grimório Antigo', cost: 435, icon: '📘', tier: 1, stats: { ap: 20 } },
  cristal:  { name: 'Cristal de Vida', cost: 400, icon: '💎', tier: 1, stats: { hp: 150 } },
  cota:     { name: 'Cota de Couro', cost: 300, icon: '🦺', tier: 1, stats: { armor: 15 } },
  manto:    { name: 'Manto Rúnico', cost: 450, icon: '🧣', tier: 1, stats: { mr: 25 } },
  adaga:    { name: 'Adaga Veloz', cost: 300, icon: '🔪', tier: 1, stats: { as: 12 } },
  pedra:    { name: 'Pedra de Mana', cost: 400, icon: '🔮', tier: 1, stats: { mp: 300 } },
  gema:     { name: 'Fragmento do Vórtice', cost: 400, icon: '🔹', tier: 1, stats: { haste: 10 } },
  capa:     { name: 'Capa da Sorte', cost: 600, icon: '🍀', tier: 1, stats: { crit: 15 } },
  botas:    { name: 'Botas Simples', cost: 300, icon: '👢', tier: 1, stats: { ms: 25 }, group: 'boots' },
  pocao:    { name: 'Poção de Cura', cost: 50, icon: '🧪', tier: 0, consumable: true, maxStack: 5,
    desc: 'Clique (ou tecla 1-6) para beber: recupera 120 de vida em 5s.' },

  // ---------- Botas ----------
  botas_velozes: { name: 'Botas Velozes', cost: 900, icon: '🥾', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 60 } },
  botas_arcanas: { name: 'Botas Arcanas', cost: 1000, icon: '👟', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, haste: 15 } },
  grevas:        { name: 'Grevas de Basalto', cost: 1100, icon: '🦿', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, armor: 25 } },
  botas_bruma:   { name: 'Botas da Bruma', cost: 1100, icon: '🌫️', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, mr: 25 } },
  botas_furia:   { name: 'Botas da Fúria', cost: 1100, icon: '⚡', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, as: 25 } },

  // ---------- Ataque ----------
  fio_crepusculo: { name: 'Fio do Crepúsculo', cost: 3000, icon: '🌘', tier: 3, from: ['lamina', 'gema'], stats: { ad: 55, haste: 20, apen: 0.15 } },
  gume_sangue:    { name: 'Gume Sanguinário', cost: 3200, icon: '🩸', tier: 3, from: ['lamina', 'lamina'], stats: { ad: 60, lifesteal: 0.15 } },
  arco_tempestade:{ name: 'Arco da Tempestade', cost: 2900, icon: '🏹', tier: 3, from: ['adaga', 'capa'], stats: { ad: 20, as: 35, crit: 25 } },
  ceifador:       { name: 'Ceifadora Infinita', cost: 3400, icon: '⚔️', tier: 3, from: ['lamina', 'capa'], stats: { ad: 70, crit: 25 } },
  lamina_fantasma:{ name: 'Lâmina Fantasma', cost: 2800, icon: '👻', tier: 3, from: ['adaga', 'capa'], stats: { as: 40, crit: 25, msPct: 0.07 } },
  quebra_escudo:  { name: 'Quebra-Escudos', cost: 3000, icon: '🔨', tier: 3, from: ['lamina', 'adaga'], stats: { ad: 40, as: 25, apen: 0.3 } },

  // ---------- Magia ----------
  cetro_aurora:  { name: 'Cetro da Aurora', cost: 3000, icon: '🪄', tier: 3, from: ['grimorio', 'pedra'], stats: { ap: 80, mp: 400, haste: 20 } },
  chama_eterna:  { name: 'Chama Eterna', cost: 2900, icon: '🕯️', tier: 3, from: ['grimorio', 'cristal'], stats: { ap: 70, hp: 300 } },
  coroa_abismo:  { name: 'Coroa do Abismo', cost: 3500, icon: '👑', tier: 3, from: ['grimorio', 'grimorio'], stats: { ap: 125 } },
  cajado_vazio:  { name: 'Cajado do Vazio', cost: 3000, icon: '🌌', tier: 3, from: ['grimorio', 'grimorio'], stats: { ap: 80, mpen: 0.35 } },
  orbe_tempo:    { name: 'Orbe do Tempo', cost: 2700, icon: '⏳', tier: 3, from: ['grimorio', 'gema'], stats: { ap: 60, haste: 25, msPct: 0.05 } },

  // ---------- Defesa ----------
  couraca:      { name: 'Couraça de Basalto', cost: 2700, icon: '🛡️', tier: 3, from: ['cota', 'cristal'], stats: { armor: 70, hp: 300 } },
  manto_nevoa:  { name: 'Manto da Névoa', cost: 2700, icon: '🧥', tier: 3, from: ['manto', 'cristal'], stats: { mr: 60, hp: 300 } },
  coracao_tita: { name: 'Coração de Titã', cost: 3000, icon: '❤️', tier: 3, from: ['cristal', 'cristal'], stats: { hp: 800, hpRegen: 10 } },
  egide:        { name: 'Égide Ancestral', cost: 2800, icon: '🔰', tier: 3, from: ['cota', 'manto'], stats: { armor: 40, mr: 40, hp: 250, haste: 10 } },

  // ---------- Lutador / Suporte ----------
  machado:      { name: 'Machado Errante', cost: 3200, icon: '🪓', tier: 3, from: ['lamina', 'cristal'], stats: { ad: 45, hp: 400, haste: 15 } },
  martelo:      { name: 'Martelo de Guerra', cost: 3100, icon: '⚒️', tier: 3, from: ['lamina', 'cristal'], stats: { ad: 40, hp: 300, as: 25 } },
  amuleto_mare: { name: 'Amuleto da Maré', cost: 2300, icon: '📿', tier: 3, from: ['grimorio', 'gema'], stats: { ap: 45, hp: 200, haste: 20, mpRegen: 4 } },
  estandarte:   { name: 'Estandarte da Aurora', cost: 2400, icon: '🚩', tier: 3, from: ['cristal', 'gema'], stats: { hp: 350, armor: 20, mr: 20, haste: 15 } },
};

export const ITEM_IDS = Object.keys(ITEMS);

export const STAT_LABELS = {
  ad: 'Dano de Ataque', ap: 'Poder de Habilidade', hp: 'Vida', mp: 'Mana', armor: 'Armadura', mr: 'Resist. Mágica',
  as: '% Vel. de Ataque', ms: 'Vel. de Movimento', msPct: '% Vel. de Movimento', haste: 'Aceleração de Habilidade',
  crit: '% Chance de Crítico', lifesteal: '% Roubo de Vida', apen: '% Penetração de Armadura', mpen: '% Penetração Mágica',
  hpRegen: 'Regen. de Vida/s', mpRegen: 'Regen. de Mana/s',
};

export function formatStat(key, val) {
  if (key === 'lifesteal' || key === 'apen' || key === 'mpen' || key === 'msPct') return `+${Math.round(val * 100)}% ${STAT_LABELS[key].replace('% ', '')}`;
  if (key === 'as' || key === 'crit') return `+${val}${STAT_LABELS[key]}`;
  return `+${val} ${STAT_LABELS[key]}`;
}

// Custo de compra considerando componentes que o jogador já tem
export function purchasePlan(itemId, inventory) {
  const item = ITEMS[itemId];
  if (!item) return null;
  const inv = inventory.map(s => s && s.id);
  const used = [];
  let cost = item.cost;
  for (const comp of item.from || []) {
    const idx = inv.findIndex((id, i) => id === comp && !used.includes(i));
    if (idx >= 0) { used.push(idx); cost -= ITEMS[comp].cost; }
  }
  return { cost, consume: used };
}
