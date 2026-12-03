// Feitiços de Invocador (teclas D e F)
export const SPELLS = {
  lampejo:   { name: 'Lampejo', icon: '✨', cd: 240, range: 425, desc: 'Teleporta seu campeão uma curta distância na direção do cursor.' },
  curar:     { name: 'Curar', icon: '💚', cd: 200, desc: 'Cura você e o aliado mais ferido próximo, e acelera ambos por 1s.' },
  impeto:    { name: 'Ímpeto', icon: '💨', cd: 180, desc: 'Ganha 35% de velocidade de movimento por 8s e atravessa unidades.' },
  incendiar: { name: 'Incendiar', icon: '🔥', cd: 180, range: 600, desc: 'Incendeia um campeão inimigo, causando dano verdadeiro por 5s.' },
  barreira:  { name: 'Barreira', icon: '🛡️', cd: 180, desc: 'Ganha um escudo temporário por 2,5s.' },
  punir:     { name: 'Punir', icon: '⚡', cd: 60, range: 550, desc: 'Causa dano verdadeiro a um monstro ou tropa. Essencial para a selva.' },
  purificar: { name: 'Purificar', icon: '🌟', cd: 210, desc: 'Remove atordoamentos, raízes e lentidões de você.' },
};
export const SPELL_IDS = Object.keys(SPELLS);

export function smiteDamage(level) { return 450 + 30 * (level - 1); }
export function igniteTotal(level) { return 70 + 20 * level; }
export function healAmount(level) { return 90 + 15 * level; }
export function barrierAmount(level) { return 105 + 20 * level; }
