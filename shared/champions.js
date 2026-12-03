// =============================================================
//  Campeões de Vórtice: Arena das Lendas
//  Tudo é dirigido por dados: para criar um campeão novo, copie um bloco,
//  mude nome, atributos e habilidades. O servidor entende estes tipos de habilidade:
//    skillshot  projétil em linha reta (acerta o 1º inimigo, ou atravessa com pierce)
//    line       raio instantâneo em linha (com atraso opcional)
//    cone       cone na frente do campeão
//    ground     área num ponto do chão (com atraso e/ou zona persistente)
//    self       área ao redor do próprio campeão
//    targeted   alvo único (inimigo ou aliado)
//    dash       avanço até um ponto (pode parar no 1º inimigo)
//    blink      teleporte curto
//    leap       salta até uma unidade alvo
//    buff       fortalece o próprio campeão
//    global     afeta todos os campeões aliados no mapa
//  Efeitos: dmg, slow, stun, root, knockup, silence, knockback, pull, heal, shield, buff, mark
// =============================================================

const R5 = (a, step) => [0, 1, 2, 3, 4].map(i => +(a + step * i).toFixed(2));

const MAGE = { hp: 580, hpL: 100, hpRegen: 6, hpRegenL: 0.6, mp: 420, mpL: 30, mpRegen: 8, mpRegenL: 0.8, ad: 52, adL: 3, as: 0.625, asL: 2, armor: 21, armorL: 4.7, mr: 30, mrL: 1.3, ms: 330, range: 550, projSpeed: 1600 };
const MARKSMAN = { hp: 600, hpL: 98, hpRegen: 4, hpRegenL: 0.5, mp: 340, mpL: 35, mpRegen: 7, mpRegenL: 0.7, ad: 60, adL: 2.8, as: 0.66, asL: 3, armor: 25, armorL: 4.4, mr: 30, mrL: 1.3, ms: 330, range: 600, projSpeed: 2000 };
const TANK = { hp: 660, hpL: 118, hpRegen: 9, hpRegenL: 0.9, mp: 330, mpL: 40, mpRegen: 7, mpRegenL: 0.7, ad: 62, adL: 3.4, as: 0.625, asL: 2.4, armor: 36, armorL: 5, mr: 32, mrL: 2, ms: 340, range: 150 };
const FIGHTER = { hp: 640, hpL: 110, hpRegen: 8, hpRegenL: 0.8, mp: 320, mpL: 38, mpRegen: 7, mpRegenL: 0.7, ad: 66, adL: 3.6, as: 0.65, asL: 2.8, armor: 33, armorL: 4.8, mr: 32, mrL: 2, ms: 345, range: 175 };
const ASSASSIN = { hp: 590, hpL: 100, hpRegen: 7, hpRegenL: 0.7, mp: 340, mpL: 35, mpRegen: 8, mpRegenL: 0.6, ad: 64, adL: 3.4, as: 0.65, asL: 3, armor: 30, armorL: 4.5, mr: 32, mrL: 2, ms: 345, range: 150 };
const SUPPORT = { hp: 560, hpL: 95, hpRegen: 6, hpRegenL: 0.6, mp: 420, mpL: 35, mpRegen: 9, mpRegenL: 0.9, ad: 50, adL: 2.6, as: 0.625, asL: 2, armor: 24, armorL: 4.5, mr: 30, mrL: 1.3, ms: 330, range: 550, projSpeed: 1500 };

export const CHAMPIONS = {
  // ---------------------------------------------------------
  brasa: {
    id: 'brasa', name: 'Brasa', title: 'A Chama Rebelde', role: 'Maga', lanes: ['mid'],
    color: '#ff6a2a', accent: '#ffd27a', difficulty: 2,
    lore: 'Forjada no coração de um vulcão adormecido, Brasa canaliza o fogo primordial do Vórtice.',
    base: { ...MAGE },
    passive: { name: 'Combustão', icon: '🔥', desc: 'Habilidades de Brasa incendeiam os inimigos, causando dano mágico por 3 segundos.' },
    abilities: {
      Q: { name: 'Esfera Ígnea', icon: '☄️', type: 'skillshot', range: 1050, speed: 1500, width: 70,
        cost: R5(50, 5), cd: R5(7, -0.5), desc: 'Lança uma esfera de fogo que explode no primeiro inimigo atingido.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(80, 45), ap: 0.7 }] },
      W: { name: 'Chão em Brasas', icon: '🌋', type: 'ground', range: 850, radius: 280, delay: 0.25,
        cost: R5(70, 5), cd: R5(14, -1), desc: 'Incendeia uma área por 3s, queimando e retardando quem estiver nela.',
        zone: { duration: 3, tick: 0.5, effects: [{ t: 'dmg', type: 'magic', base: R5(12, 6), ap: 0.08 }, { t: 'slow', pct: 0.3, dur: 0.6 }] } },
      E: { name: 'Rastro Flamejante', icon: '💨', type: 'dash', range: 425, speed: 1400,
        cost: 60, cd: R5(18, -2), desc: 'Avança rapidamente e ganha um escudo de chamas.',
        selfEffects: [{ t: 'shield', base: R5(50, 30), ap: 0.3, dur: 2 }] },
      R: { name: 'Coração do Vulcão', icon: '🌠', type: 'ground', range: 900, radius: 350, delay: 0.9,
        cost: 100, cd: [100, 85, 70], desc: 'Após um breve atraso, um meteoro cai na área, causando muito dano e atordoando.',
        effects: [{ t: 'dmg', type: 'magic', base: [250, 375, 500], ap: 0.8 }, { t: 'stun', dur: 1 }] },
    },
    skillOrder: ['Q', 'W', 'E'],
    build: ['grimorio', 'botas', 'cetro_aurora', 'botas_arcanas', 'coroa_abismo', 'cajado_vazio', 'chama_eterna', 'orbe_tempo'],
    spells: ['lampejo', 'incendiar'],
  },

  // ---------------------------------------------------------
  nara: {
    id: 'nara', name: 'Nara', title: 'A Flecha do Horizonte', role: 'Atiradora', lanes: ['bot'],
    color: '#5fd38a', accent: '#e7ffd9', difficulty: 1,
    lore: 'Caçadora das planícies do sul, Nara nunca erra um alvo que consegue enxergar.',
    base: { ...MARKSMAN, range: 625 },
    passive: { name: 'Olho de Falcão', icon: '🦅', desc: 'A cada 4º ataque básico, Nara causa 60% de dano adicional.' },
    abilities: {
      Q: { name: 'Flecha Perfurante', icon: '🏹', type: 'skillshot', range: 1100, speed: 2000, width: 60, pierce: true,
        cost: R5(40, 5), cd: R5(9, -1), desc: 'Dispara uma flecha que atravessa todos os inimigos na linha.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(40, 35), ad: 1.1 }] },
      W: { name: 'Ritmo de Caça', icon: '🎯', type: 'buff',
        cost: 40, cd: R5(16, -1), desc: 'Aumenta muito a velocidade de ataque e um pouco a de movimento por 4s.',
        selfEffects: [{ t: 'buff', id: 'nara_w', dur: 4, as: R5(30, 10), msPct: 0.15 }] },
      E: { name: 'Salto Acrobático', icon: '🤸', type: 'dash', range: 350, speed: 1200,
        cost: 30, cd: R5(14, -1.5), desc: 'Rola para uma direção; o próximo ataque causa dano adicional.',
        selfEffects: [{ t: 'buff', id: 'empower', dur: 4, empower: { type: 'phys', base: R5(30, 15), ad: 0.3 } }] },
      R: { name: 'Flecha do Horizonte', icon: '🌅', type: 'skillshot', range: 3500, speed: 1700, width: 130, onlyChampions: true,
        cost: 100, cd: [100, 85, 70], desc: 'Dispara uma flecha encantada através do mapa que atordoa o primeiro campeão atingido.',
        effects: [{ t: 'dmg', type: 'magic', base: [250, 350, 450], ap: 1.0, bonusAd: 0.5 }, { t: 'stun', dur: 1.6 }] },
    },
    skillOrder: ['Q', 'W', 'E'],
    build: ['lamina', 'botas', 'arco_tempestade', 'botas_furia', 'ceifador', 'gume_sangue', 'lamina_fantasma', 'quebra_escudo'],
    spells: ['lampejo', 'curar'],
  },

  // ---------------------------------------------------------
  torvak: {
    id: 'torvak', name: 'Torvak', title: 'O Muro de Basalto', role: 'Tanque', lanes: ['top', 'sup'],
    color: '#8a7f73', accent: '#ffb347', difficulty: 1,
    lore: 'Um golem ancestral que despertou quando o Vórtice se abriu. Protege quem considera família.',
    base: { ...TANK },
    passive: { name: 'Pele de Basalto', icon: '🪨', desc: 'Recebe 8% menos dano. Abaixo de 30% de vida, ganha um escudo de pedra (recarga 60s).' },
    abilities: {
      Q: { name: 'Martelo Sísmico', icon: '🔨', type: 'self', radius: 325, delay: 0.25,
        cost: 50, cd: R5(8, -0.5), desc: 'Golpeia o chão, causando dano e retardando inimigos próximos.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(60, 40), ad: 0.6, selfHp: 0.03 }, { t: 'slow', pct: 0.4, dur: 1.5 }] },
      W: { name: 'Fortaleza', icon: '🛡️', type: 'buff',
        cost: 60, cd: R5(18, -1), desc: 'Ganha um escudo e resistências por 4s.',
        selfEffects: [{ t: 'shield', base: R5(80, 40), selfHp: 0.1, dur: 4 }, { t: 'buff', id: 'torvak_w', dur: 4, armor: R5(15, 5), mr: R5(15, 5) }] },
      E: { name: 'Avalanche', icon: '🏔️', type: 'dash', range: 650, speed: 1300, stopAtEnemy: true, endRadius: 180,
        cost: 70, cd: R5(14, -1), desc: 'Avança e para no primeiro inimigo, atordoando-o.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(70, 40), ap: 0.5, selfHp: 0.03 }, { t: 'stun', dur: 1 }] },
      R: { name: 'Terremoto', icon: '🌍', type: 'self', radius: 475, delay: 0.5,
        cost: 100, cd: [120, 100, 80], desc: 'Faz a terra tremer, arremessando todos os inimigos próximos para o alto.',
        effects: [{ t: 'dmg', type: 'magic', base: [200, 300, 400], ap: 0.6, selfHp: 0.05 }, { t: 'knockup', dur: 1.25 }] },
    },
    skillOrder: ['Q', 'E', 'W'],
    build: ['cristal', 'botas', 'couraca', 'grevas', 'coracao_tita', 'egide', 'manto_nevoa', 'estandarte'],
    spells: ['lampejo', 'incendiar'],
  },

  // ---------------------------------------------------------
  vesper: {
    id: 'vesper', name: 'Vesper', title: 'A Lâmina do Crepúsculo', role: 'Assassina', lanes: ['mid', 'jg'],
    color: '#8d5cff', accent: '#2a1a4a', difficulty: 3,
    lore: 'Ninguém sabe de onde Vesper veio. Só se sabe que, quando o sol se põe, alguém não volta para casa.',
    base: { ...ASSASSIN },
    passive: { name: 'Golpe nas Sombras', icon: '🌑', desc: 'Depois de usar uma habilidade, o próximo ataque básico causa dano físico adicional.' },
    abilities: {
      Q: { name: 'Lâminas Gêmeas', icon: '⚔️', type: 'targeted', target: 'enemy', range: 325,
        cost: 40, cd: R5(6, -0.5), desc: 'Golpeia um inimigo com as duas lâminas.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(70, 35), bonusAd: 0.9 }] },
      W: { name: 'Véu das Sombras', icon: '🌫️', type: 'buff',
        cost: 60, cd: R5(20, -2), desc: 'Fica invisível por 2,5s e ganha velocidade de movimento. Atacar revela.',
        selfEffects: [{ t: 'buff', id: 'stealth', dur: 2.5, stealth: true, msPct: 0.3 }] },
      E: { name: 'Passo Sombrio', icon: '👣', type: 'leap', target: 'any', range: 600,
        cost: 50, cd: R5(14, -1.5), desc: 'Salta até uma unidade. Se for inimiga, causa dano.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(50, 30), bonusAd: 0.5 }] },
      R: { name: 'Marca da Morte', icon: '💀', type: 'leap', target: 'enemy', champOnly: true, range: 450,
        cost: 100, cd: [90, 75, 60], desc: 'Salta até um campeão e o marca. Após 3s, a marca explode com parte de todo o dano causado.',
        effects: [{ t: 'mark', id: 'vesper_r', dur: 3, base: [150, 250, 350], bonusAd: 0.8, stored: 0.25 }] },
    },
    skillOrder: ['Q', 'E', 'W'],
    build: ['lamina', 'botas', 'fio_crepusculo', 'botas_velozes', 'quebra_escudo', 'gume_sangue', 'machado', 'egide'],
    spells: ['lampejo', 'incendiar'],
  },

  // ---------------------------------------------------------
  iara: {
    id: 'iara', name: 'Iara', title: 'A Guardiã das Águas', role: 'Suporte', lanes: ['sup'],
    color: '#33c7d6', accent: '#d9fbff', difficulty: 1,
    lore: 'Senhora dos rios do Vale, Iara protege seus aliados com a força das marés.',
    base: { ...SUPPORT },
    passive: { name: 'Maré Curativa', icon: '🌊', desc: 'Curas e escudos de Iara também dão 20% de velocidade de movimento por 2s.' },
    abilities: {
      Q: { name: 'Bolha Aprisionante', icon: '🫧', type: 'skillshot', range: 1000, speed: 1250, width: 75,
        cost: 60, cd: R5(13, -1), desc: 'Lança uma bolha que prende o primeiro inimigo atingido.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(70, 45), ap: 0.6 }, { t: 'root', dur: R5(1.2, 0.1) }] },
      W: { name: 'Fonte Viva', icon: '💧', type: 'targeted', target: 'ally', range: 700, allowSelf: true,
        cost: 70, cd: R5(10, -0.5), desc: 'Cura um aliado (ou a si mesma).',
        effects: [{ t: 'heal', base: R5(60, 30), ap: 0.45 }] },
      E: { name: 'Escudo de Coral', icon: '🐚', type: 'targeted', target: 'ally', range: 750, allowSelf: true,
        cost: 60, cd: R5(12, -1), desc: 'Protege um aliado com um escudo e o acelera.',
        effects: [{ t: 'shield', base: R5(70, 35), ap: 0.5, dur: 2.5 }, { t: 'buff', id: 'iara_e', dur: 1.5, msPct: 0.25 }] },
      R: { name: 'Maremoto', icon: '🌀', type: 'self', radius: 650, delay: 0.2,
        cost: 100, cd: [120, 105, 90], desc: 'Uma onda gigante cura aliados próximos e empurra inimigos para longe.',
        effects: [{ t: 'dmg', type: 'magic', base: [100, 175, 250], ap: 0.4 }, { t: 'knockback', dist: 400 }],
        allyEffects: [{ t: 'heal', base: [150, 250, 350], ap: 0.5 }] },
    },
    skillOrder: ['E', 'W', 'Q'],
    build: ['grimorio', 'botas', 'amuleto_mare', 'botas_arcanas', 'estandarte', 'orbe_tempo', 'chama_eterna', 'egide'],
    spells: ['lampejo', 'curar'],
  },

  // ---------------------------------------------------------
  ravok: {
    id: 'ravok', name: 'Ravok', title: 'O Machado Errante', role: 'Lutador', lanes: ['top', 'jg'],
    color: '#c9473a', accent: '#f2d8b0', difficulty: 2,
    lore: 'Mercenário sem bandeira, Ravok luta por ouro, glória e pelo prazer de uma boa batalha.',
    base: { ...FIGHTER },
    passive: { name: 'Sede de Batalha', icon: '🩸', desc: 'Ravok se cura em 10% de todo o dano que causa.' },
    abilities: {
      Q: { name: 'Redemoinho', icon: '🌪️', type: 'self', radius: 350, delay: 0.15,
        cost: 40, cd: R5(8, -0.5), desc: 'Gira o machado, causando dano a todos ao redor.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(50, 35), ad: 0.9 }] },
      W: { name: 'Grito de Guerra', icon: '📯', type: 'buff',
        cost: 40, cd: R5(12, -1), desc: 'Ganha velocidade de ataque; o próximo ataque causa dano extra e retarda.',
        selfEffects: [{ t: 'buff', id: 'ravok_w', dur: 4, as: R5(30, 10) },
          { t: 'buff', id: 'empower', dur: 4, empower: { type: 'phys', base: R5(30, 20), ad: 0.5, slow: 0.4 } }] },
      E: { name: 'Corrente de Ferro', icon: '⛓️', type: 'skillshot', range: 850, speed: 1600, width: 80,
        cost: 60, cd: R5(16, -1), desc: 'Arremessa uma corrente que puxa o primeiro inimigo atingido.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(60, 30), bonusAd: 0.6 }, { t: 'pull' }, { t: 'stun', dur: 0.3 }] },
      R: { name: 'Execução', icon: '🪓', type: 'leap', target: 'enemy', champOnly: true, range: 550,
        cost: 100, cd: [100, 80, 60], desc: 'Salta sobre um campeão, causando dano aumentado pela vida que falta. Abater zera a recarga.',
        effects: [{ t: 'dmg', type: 'phys', base: [150, 250, 350], bonusAd: 0.8, missingHp: 0.25 }], resetOnKill: true },
    },
    skillOrder: ['Q', 'E', 'W'],
    build: ['lamina', 'botas', 'machado', 'grevas', 'martelo', 'couraca', 'manto_nevoa', 'coracao_tita'],
    spells: ['lampejo', 'punir'],
  },

  // ---------------------------------------------------------
  ventania: {
    id: 'ventania', name: 'Ventania', title: 'A Voz da Tempestade', role: 'Maga', lanes: ['mid', 'sup'],
    color: '#9fd4ff', accent: '#ffffff', difficulty: 2,
    lore: 'Ela nasceu no olho de um furacão e fala com os ventos como quem fala com irmãos.',
    base: { ...MAGE, ms: 335 },
    passive: { name: 'Correntes de Ar', icon: '🍃', desc: 'Ao acertar um campeão com habilidade, ganha 20% de velocidade de movimento por 2s.' },
    abilities: {
      Q: { name: 'Lâmina de Vento', icon: '🌬️', type: 'skillshot', range: 1000, speed: 1700, width: 110, pierce: true,
        cost: 50, cd: R5(6, -0.5), desc: 'Corta o ar com uma lâmina que atravessa os inimigos.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(70, 40), ap: 0.6 }] },
      W: { name: 'Ciclone', icon: '🌪️', type: 'ground', range: 900, radius: 240, delay: 0.75,
        cost: 80, cd: R5(15, -1), desc: 'Invoca um ciclone que arremessa os inimigos para o alto.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(80, 40), ap: 0.5 }, { t: 'knockup', dur: 0.9 }] },
      E: { name: 'Rajada', icon: '💫', type: 'blink', range: 450,
        cost: 60, cd: R5(16, -1.5), desc: 'Se teleporta numa rajada de vento e ganha velocidade.',
        selfEffects: [{ t: 'buff', id: 'vent_e', dur: 1.5, msPct: 0.2 }] },
      R: { name: 'Olho da Tempestade', icon: '⛈️', type: 'ground', range: 900, radius: 420, delay: 0.3,
        cost: 100, cd: [110, 95, 80], desc: 'Cria uma tempestade que causa dano e retarda continuamente por 3s.',
        effects: [{ t: 'dmg', type: 'magic', base: [100, 150, 200], ap: 0.3 }],
        zone: { duration: 3, tick: 0.5, effects: [{ t: 'dmg', type: 'magic', base: [40, 60, 80], ap: 0.12 }, { t: 'slow', pct: 0.45, dur: 0.6 }] } },
    },
    skillOrder: ['Q', 'W', 'E'],
    build: ['grimorio', 'botas', 'orbe_tempo', 'botas_arcanas', 'cetro_aurora', 'cajado_vazio', 'coroa_abismo', 'manto_nevoa'],
    spells: ['lampejo', 'barreira'],
  },

  // ---------------------------------------------------------
  kairo: {
    id: 'kairo', name: 'Kairo', title: 'O Pistoleiro de Plasma', role: 'Atirador', lanes: ['bot', 'mid'],
    color: '#ffd23f', accent: '#2b2d42', difficulty: 2,
    lore: 'Inventor exilado, Kairo construiu suas pistolas com fragmentos de cristal do Vórtice.',
    base: { ...MARKSMAN, range: 575, ad: 62 },
    passive: { name: 'Sobrecarga', icon: '⚡', desc: 'Após usar uma habilidade, os 2 próximos ataques causam dano mágico adicional.' },
    abilities: {
      Q: { name: 'Rajada de Plasma', icon: '🔆', type: 'cone', range: 700, angle: 50,
        cost: 50, cd: R5(8, -1), desc: 'Dispara uma rajada em cone à frente.',
        effects: [{ t: 'dmg', type: 'phys', base: R5(60, 35), ad: 0.8 }] },
      W: { name: 'Granada Eletromagnética', icon: '💣', type: 'ground', range: 900, radius: 260, delay: 0.5,
        cost: 60, cd: R5(14, -1), desc: 'Arremessa uma granada que causa dano e retarda bastante.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(60, 40), ap: 0.5 }, { t: 'slow', pct: 0.4, dur: 2 }] },
      E: { name: 'Propulsor', icon: '🚀', type: 'dash', range: 400, speed: 1500,
        cost: 40, cd: R5(16, -2), desc: 'Usa propulsores nas botas para avançar rapidamente.' },
      R: { name: 'Canhão Orbital', icon: '🛰️', type: 'line', range: 2500, width: 180, delay: 1.0,
        cost: 100, cd: [90, 75, 60], desc: 'Após 1s, um raio orbital atravessa uma longa linha, causando enorme dano.',
        effects: [{ t: 'dmg', type: 'magic', base: [250, 400, 550], bonusAd: 0.9, ap: 0.6 }] },
    },
    skillOrder: ['Q', 'W', 'E'],
    build: ['lamina', 'botas', 'lamina_fantasma', 'botas_furia', 'ceifador', 'quebra_escudo', 'gume_sangue', 'manto_nevoa'],
    spells: ['lampejo', 'curar'],
  },

  // ---------------------------------------------------------
  boreal: {
    id: 'boreal', name: 'Boreal', title: 'O Titã do Gelo', role: 'Tanque', lanes: ['sup', 'top'],
    color: '#7fd6ff', accent: '#e8f8ff', difficulty: 1,
    lore: 'Das geleiras eternas do norte, Boreal marcha lento — mas nada o faz recuar.',
    base: { ...TANK, hp: 650, range: 160 },
    passive: { name: 'Frio Cortante', icon: '❄️', desc: 'Ataques básicos retardam o alvo em 20% por 1s.' },
    abilities: {
      Q: { name: 'Lança de Gelo', icon: '🧊', type: 'skillshot', range: 950, speed: 1500, width: 80,
        cost: 55, cd: R5(10, -1), desc: 'Arremessa uma lança de gelo que retarda muito o primeiro inimigo.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(70, 40), ap: 0.5 }, { t: 'slow', pct: 0.5, dur: 2 }] },
      W: { name: 'Armadura Glacial', icon: '🧥', type: 'buff',
        cost: 50, cd: R5(16, -1), desc: 'Cobre-se de gelo, ganhando muita armadura e resistência mágica por 5s.',
        selfEffects: [{ t: 'buff', id: 'boreal_w', dur: 5, armor: R5(20, 10), mr: R5(20, 10) }] },
      E: { name: 'Deslize Gélido', icon: '⛸️', type: 'dash', range: 500, speed: 1300, endRadius: 230,
        cost: 60, cd: R5(14, -1), desc: 'Desliza no gelo e arremessa para o alto os inimigos no ponto final.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(60, 35), ap: 0.4 }, { t: 'knockup', dur: 0.6 }] },
      R: { name: 'Prisão Glacial', icon: '🏔️', type: 'ground', range: 700, radius: 400, delay: 0.6,
        cost: 100, cd: [110, 95, 80], desc: 'Congela uma grande área, atordoando todos os inimigos.',
        effects: [{ t: 'dmg', type: 'magic', base: [150, 250, 350], ap: 0.6 }, { t: 'stun', dur: 1.5 }] },
    },
    skillOrder: ['Q', 'E', 'W'],
    build: ['cristal', 'botas', 'estandarte', 'grevas', 'egide', 'coracao_tita', 'couraca', 'manto_nevoa'],
    spells: ['lampejo', 'barreira'],
  },

  // ---------------------------------------------------------
  lumen: {
    id: 'lumen', name: 'Lumen', title: 'O Arauto da Aurora', role: 'Suporte', lanes: ['sup', 'mid'],
    color: '#ffe680', accent: '#fff7d6', difficulty: 2,
    lore: 'Monge da Ordem da Aurora, Lumen acredita que até a noite mais escura termina em luz.',
    base: { ...SUPPORT, range: 575 },
    passive: { name: 'Marca Solar', icon: '☀️', desc: 'Inimigos atingidos por habilidades ficam marcados; o próximo ataque de Lumen consome a marca e causa dano mágico adicional.' },
    abilities: {
      Q: { name: 'Raio Solar', icon: '🔆', type: 'line', range: 1100, width: 110, delay: 0.35,
        cost: 60, cd: R5(9, -0.5), desc: 'Dispara um raio de luz em linha que causa dano e retarda.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(70, 40), ap: 0.6 }, { t: 'slow', pct: 0.35, dur: 1.5 }] },
      W: { name: 'Barreira Prismática', icon: '🔷', type: 'targeted', target: 'ally', range: 750, allowSelf: true,
        cost: 60, cd: R5(14, -1), desc: 'Protege um aliado e a si mesmo com um escudo de luz.',
        effects: [{ t: 'shield', base: R5(60, 30), ap: 0.4, dur: 2.5 }],
        selfEffects: [{ t: 'shield', base: R5(60, 30), ap: 0.4, dur: 2.5 }] },
      E: { name: 'Estrela Cadente', icon: '⭐', type: 'ground', range: 950, radius: 260, delay: 0.8,
        cost: 70, cd: R5(14, -1), desc: 'Uma estrela cai do céu, atordoando os inimigos na área.',
        effects: [{ t: 'dmg', type: 'magic', base: R5(80, 40), ap: 0.6 }, { t: 'stun', dur: 1 }] },
      R: { name: 'Alvorada', icon: '🌄', type: 'global',
        cost: 100, cd: [140, 120, 100], desc: 'Cura todos os campeões aliados no mapa e fere inimigos próximos a eles.',
        allyEffects: [{ t: 'heal', base: [150, 225, 300], ap: 0.5 }],
        aroundAllyRadius: 300,
        effects: [{ t: 'dmg', type: 'magic', base: [100, 150, 200], ap: 0.4 }] },
    },
    skillOrder: ['Q', 'E', 'W'],
    build: ['grimorio', 'botas', 'amuleto_mare', 'botas_arcanas', 'cetro_aurora', 'orbe_tempo', 'estandarte', 'coroa_abismo'],
    spells: ['lampejo', 'barreira'],
  },
};

export const CHAMPION_LIST = Object.values(CHAMPIONS);

// Composição padrão dos bots por função
export const ROLE_ORDER = ['top', 'jg', 'mid', 'bot', 'sup'];
export const ROLE_NAMES = { top: 'Rota Norte', jg: 'Selva', mid: 'Rota Central', bot: 'Rota Sul (atirador)', sup: 'Suporte' };
export const ROLE_PICKS = {
  top: ['torvak', 'ravok', 'boreal'],
  jg: ['ravok', 'vesper'],
  mid: ['brasa', 'ventania', 'vesper', 'kairo'],
  bot: ['nara', 'kairo'],
  sup: ['iara', 'lumen', 'boreal', 'torvak'],
};

// Valor de um parâmetro por rank (aceita número ou lista)
export function rankVal(v, rank) {
  if (Array.isArray(v)) return v[Math.max(0, Math.min(v.length - 1, rank - 1))];
  return v ?? 0;
}
