// =============================================================
//  Loja — itens de Vórtice (com árvore de evolução)
//
//  Três níveis:  Básico  →  Intermediário  →  Lendário
//  Cada item tem "from" (receita). Ao comprar, os componentes que você JÁ TEM
//  (em qualquer nível da árvore) são usados e o valor deles é descontado.
//  Ex.: Coroa do Abismo = Tomo Arcano + Tomo Arcano, e cada Tomo = 2 Grimórios.
//       Se você já tem 3 Grimórios, a Coroa fica 3 × 435 mais barata.
//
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
  pedra:    { name: 'Pedra de Mana', cost: 400, icon: '🔮', tier: 1, stats: { mp: 250 } },
  gema:     { name: 'Fragmento do Vórtice', cost: 400, icon: '🔹', tier: 1, stats: { haste: 8 } },
  capa:     { name: 'Capa da Sorte', cost: 600, icon: '🍀', tier: 1, stats: { crit: 15 } },
  botas:    { name: 'Botas Simples', cost: 300, icon: '👢', tier: 1, stats: { ms: 25 }, group: 'boots' },
  pocao:    { name: 'Poção de Cura', cost: 50, icon: '🧪', tier: 0, consumable: true, maxStack: 5,
    desc: 'Clique (ou tecla 1-6) para beber: recupera 120 de vida em 5s.' },

  // ---------- Intermediários ----------
  espada_larga: { name: 'Espada Larga', cost: 875, icon: '⚔️', tier: 2, from: ['lamina', 'lamina'], stats: { ad: 25 } },
  tomo:         { name: 'Tomo Arcano', cost: 1100, icon: '📚', tier: 2, from: ['grimorio', 'grimorio'], stats: { ap: 45 } },
  orbe_mana:    { name: 'Orbe de Mana', cost: 900, icon: '🫧', tier: 2, from: ['pedra', 'grimorio'], stats: { ap: 25, mp: 300 } },
  cinturao:     { name: 'Cinturão do Gigante', cost: 900, icon: '🎗️', tier: 2, from: ['cristal'], stats: { hp: 350 } },
  malha:        { name: 'Malha de Correntes', cost: 800, icon: '⛓️', tier: 2, from: ['cota', 'cota'], stats: { armor: 35 } },
  capuz:        { name: 'Capuz Rúnico', cost: 900, icon: '🎭', tier: 2, from: ['manto'], stats: { mr: 40 } },
  arco_curvo:   { name: 'Arco Curvo', cost: 1000, icon: '🎯', tier: 2, from: ['adaga', 'adaga'], stats: { as: 25 } },
  pingente:     { name: 'Pingente do Foco', cost: 850, icon: '📿', tier: 2, from: ['gema'], stats: { haste: 15, mp: 150 } },
  martelo_ferro:{ name: 'Martelo de Ferro', cost: 1100, icon: '🔨', tier: 2, from: ['lamina', 'cristal'], stats: { ad: 20, hp: 200 } },
  adaga_vamp:   { name: 'Adaga Vampírica', cost: 900, icon: '🩸', tier: 2, from: ['lamina'], stats: { ad: 15, lifesteal: 0.08 } },
  sabre:        { name: 'Sabre Ágil', cost: 1300, icon: '🌙', tier: 2, from: ['capa', 'adaga'], stats: { crit: 15, as: 15 } },
  serrilhada:   { name: 'Lâmina Serrilhada', cost: 1100, icon: '🪚', tier: 2, from: ['lamina'], stats: { ad: 20, apen: 0.1 } },

  // ---------- Botas ----------
  botas_velozes: { name: 'Botas Velozes', cost: 900, icon: '🥾', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 60 } },
  botas_arcanas: { name: 'Botas Arcanas', cost: 1000, icon: '👟', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, haste: 15 } },
  grevas:        { name: 'Grevas de Basalto', cost: 1100, icon: '🦿', tier: 2, from: ['botas', 'cota'], group: 'boots', stats: { ms: 45, armor: 25 } },
  botas_bruma:   { name: 'Botas da Bruma', cost: 1100, icon: '🌫️', tier: 2, from: ['botas'], group: 'boots', stats: { ms: 45, mr: 25 } },
  botas_furia:   { name: 'Botas da Fúria', cost: 1100, icon: '⚡', tier: 2, from: ['botas', 'adaga'], group: 'boots', stats: { ms: 45, as: 25 } },

  // ---------- Lendários: Ataque ----------
  fio_crepusculo: { name: 'Fio do Crepúsculo', cost: 3000, icon: '🌘', tier: 3, from: ['espada_larga', 'pingente'], stats: { ad: 55, haste: 20, apen: 0.15 } },
  gume_sangue:    { name: 'Gume Sanguinário', cost: 3200, icon: '🗡️', tier: 3, from: ['espada_larga', 'adaga_vamp'], stats: { ad: 60, lifesteal: 0.15 } },
  arco_tempestade:{ name: 'Arco da Tempestade', cost: 2900, icon: '🏹', tier: 3, from: ['arco_curvo', 'sabre'], stats: { ad: 20, as: 35, crit: 25 } },
  ceifador:       { name: 'Ceifadora Infinita', cost: 3400, icon: '☄️', tier: 3, from: ['espada_larga', 'sabre', 'lamina'], stats: { ad: 70, crit: 25 } },
  lamina_fantasma:{ name: 'Lâmina Fantasma', cost: 2800, icon: '👻', tier: 3, from: ['sabre', 'adaga', 'adaga'], stats: { as: 40, crit: 25, msPct: 0.07 } },
  quebra_escudo:  { name: 'Quebra-Escudos', cost: 3000, icon: '💥', tier: 3, from: ['serrilhada', 'arco_curvo'], stats: { ad: 40, as: 25, apen: 0.3 } },

  // ---------- Lendários: Magia ----------
  cetro_aurora:  { name: 'Cetro da Aurora', cost: 3000, icon: '🪄', tier: 3, from: ['orbe_mana', 'tomo'], stats: { ap: 80, mp: 400, haste: 20 } },
  chama_eterna:  { name: 'Chama Eterna', cost: 2900, icon: '🕯️', tier: 3, from: ['tomo', 'cinturao'], stats: { ap: 70, hp: 300 } },
  coroa_abismo:  { name: 'Coroa do Abismo', cost: 3500, icon: '👑', tier: 3, from: ['tomo', 'tomo'], stats: { ap: 125 } },
  cajado_vazio:  { name: 'Cajado do Vazio', cost: 3000, icon: '🌌', tier: 3, from: ['tomo', 'grimorio', 'grimorio'], stats: { ap: 80, mpen: 0.35 } },
  orbe_tempo:    { name: 'Orbe do Tempo', cost: 2700, icon: '⏳', tier: 3, from: ['pingente', 'tomo'], stats: { ap: 60, haste: 25, msPct: 0.05 } },

  // ---------- Lendários: Defesa ----------
  couraca:      { name: 'Couraça de Basalto', cost: 2700, icon: '🛡️', tier: 3, from: ['malha', 'cinturao'], stats: { armor: 70, hp: 300 } },
  manto_nevoa:  { name: 'Manto da Névoa', cost: 2700, icon: '🧥', tier: 3, from: ['capuz', 'cinturao'], stats: { mr: 60, hp: 300 } },
  coracao_tita: { name: 'Coração de Titã', cost: 3000, icon: '❤️', tier: 3, from: ['cinturao', 'cinturao'], stats: { hp: 800, hpRegen: 10 } },
  egide:        { name: 'Égide Ancestral', cost: 2800, icon: '🔰', tier: 3, from: ['malha', 'capuz'], stats: { armor: 40, mr: 40, hp: 250, haste: 10 } },

  // ---------- Lendários: Lutador / Suporte ----------
  machado:      { name: 'Machado Errante', cost: 3200, icon: '🪓', tier: 3, from: ['martelo_ferro', 'pingente'], stats: { ad: 45, hp: 400, haste: 15 } },
  martelo:      { name: 'Martelo de Guerra', cost: 3100, icon: '⚒️', tier: 3, from: ['martelo_ferro', 'arco_curvo'], stats: { ad: 40, hp: 300, as: 25 } },
  amuleto_mare: { name: 'Amuleto da Maré', cost: 2300, icon: '🐚', tier: 3, from: ['pingente', 'grimorio', 'cristal'], stats: { ap: 45, hp: 200, haste: 20, mpRegen: 4 } },
  estandarte:   { name: 'Estandarte da Aurora', cost: 2400, icon: '🚩', tier: 3, from: ['cinturao', 'pingente'], stats: { hp: 350, armor: 20, mr: 20, haste: 15 } },
};

export const ITEM_IDS = Object.keys(ITEMS);
export const TIER_NAMES = { 0: 'Consumível', 1: 'Básico', 2: 'Intermediário', 3: 'Lendário' };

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

// Custo de compra considerando TODOS os componentes que o jogador já tem,
// em qualquer nível da árvore (recursivo).
export function purchasePlan(itemId, inventory) {
  const item = ITEMS[itemId];
  if (!item) return null;
  const inv = inventory.map(s => s && s.id);
  const used = new Set();
  let discount = 0;
  const take = (compId) => {
    const idx = inv.findIndex((id, i) => id === compId && !used.has(i));
    if (idx >= 0) { used.add(idx); discount += ITEMS[compId].cost; return; }
    for (const sub of ITEMS[compId].from || []) take(sub);
  };
  for (const c of item.from || []) take(c);
  return { cost: item.cost - discount, consume: [...used], discount };
}

// Árvore de receita com o que o jogador já tem marcado
// status: 'owned' (você já tem), 'partial' (tem parte), 'missing'
export function recipeTree(itemId, inventory) {
  const inv = inventory.map(s => s && s.id);
  const used = new Set();
  const build = (id, isRoot) => {
    if (!isRoot) {
      const idx = inv.findIndex((x, i) => x === id && !used.has(i));
      if (idx >= 0) { used.add(idx); return { id, status: 'owned', children: (ITEMS[id].from || []).map(c => ({ id: c, status: 'included', children: [] })) }; }
    }
    const children = (ITEMS[id].from || []).map(c => build(c, false));
    const anyOwned = children.some(c => c.status === 'owned' || c.status === 'partial');
    return { id, status: anyOwned ? 'partial' : 'missing', children };
  };
  return build(itemId, true);
}

// Itens que usam este item na receita
export function buildsInto(itemId) {
  return ITEM_IDS.filter(id => (ITEMS[id].from || []).includes(itemId));
}

// Componentes que ainda faltam (para comprar aos poucos), do mais caro ao mais barato
export function missingParts(itemId, inventory) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children) {
      if (c.status === 'missing' || c.status === 'partial') { out.push(c.id); walk(c); }
    }
  };
  walk(recipeTree(itemId, inventory));
  return out.sort((a, b) => ITEMS[b].cost - ITEMS[a].cost);
}
