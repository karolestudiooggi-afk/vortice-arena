# Vórtice: Arena das Lendas — Documento de Design (GDD)

## 1. Visão
MOBA 5v5 em 3D no navegador com o "loop" clássico do gênero: farmar tropas, ganhar ouro e níveis, comprar itens, derrubar torres e destruir a base inimiga. Tudo (nome, mundo, mapa, campeões, poderes, itens e arte) é original. A arte é **low‑poly gerada por código**, sem nenhum arquivo de modelo externo.

## 2. Pesquisa: o que define a jogabilidade de um MOBA clássico
Pesquisamos o modo 5v5 de três rotas popularizado pelo League of Legends e anotamos as mecânicas que dão a "sensação" do gênero. Cada uma foi adaptada com números e nomes próprios:

| Mecânica pesquisada | Como funciona no gênero | Como ficou no Vórtice |
|---|---|---|
| Ondas de tropas | Primeira onda pouco depois de 1 min, nova onda a cada 30 s. 3 corpo a corpo + 3 à distância, e uma de cerco a cada 3 ondas (depois a cada 2 e, mais tarde, toda onda). Super tropas quando um inibidor cai | 1ª onda aos **0:45**, depois a cada **30 s**. Mesma composição. **Aríete do Vórtice** (cerco) e **Colosso Menor** (super tropa). Tropas ficam mais fortes a cada 90 s |
| Último golpe | Só quem dá o golpe final ganha o ouro da tropa. XP é dividido entre quem está perto | Igual: ouro para quem abate. XP dividido num raio de 1500 (com bônus quando dividido) |
| Torres | Priorizam tropas, mas trocam de alvo se você atacar um campeão aliado perto delas. O dano aumenta a cada acerto seguido em campeões | Torre com "chamado de ajuda" (1400 de alcance) e aquecimento de **+40% por acerto (máx. +120%)**. Tropas levam % fixo da vida por tiro |
| Placas | As torres externas dão ouro extra quando perdem pedaços no início do jogo | 5 placas por torre externa até os **14:00** (125 de ouro cada) |
| Ordem das estruturas | Externa → Interna → Torre do inibidor → Inibidor → Torres do Nexus → Nexus | Externa → Interna → Torre do Selo → **Selo Arcano** → Torres do Núcleo → **Núcleo do Vórtice** |
| Experiência | Nível máximo 18. A XP para subir cresce 100 por nível (280, 380, 480...) | Mesma curva. Suprema (R) nos níveis 6/11/16. Habilidades básicas até nível 5 |
| Armadura / RM | Dano reduzido por 100/(100+resistência) | Mesma fórmula, com penetração em % |
| Abates | Recompensa base ~300 de ouro, bônus de primeiro abate, assistência para quem causou dano nos últimos 10 s, recompensa maior por sequência de abates | 300 de ouro, +100 no **Primeiro Abate**, assistências em 10 s, recompensa sobe com a sequência e cai para quem morre muito |
| Tempo de renascer | Cresce com o nível e, no fim de jogo, com o tempo de partida | 8 s (nv 1) → 42 s (nv 18), +até 50% após os 15 min |
| Selva | Acampamentos com renascimento, dois "buffs" (azul/vermelho), monstros que voltam pra casa (leash) | 8 acampamentos por lado, **Sentinela Arcana** (azul) e **Brutamontes Rubro** (vermelho), leash de 900 |
| Objetivos épicos | Dragões (bônus permanentes acumulativos) e Barão (buff temporário que fortalece tropas) | **Draco das Marés** (5:00, +5% de dano por abate, até 4) e **Colosso do Vórtice** (15:00, +DA/PH e tropas fortalecidas por 2:30) |
| Visão | Névoa de guerra, moitas, totens | Névoa por time com linha de visão (paredes bloqueiam), moitas, **Totem de Visão** (tecla 4) |
| Retorno à base | Canalização de 8 s, interrompida por dano | 8 s (4 s com o Colosso) |
| Classes | Tanque, Lutador, Assassino, Mago, Atirador, Suporte | Os 10 campeões cobrem todas as classes |
| Funções/rotas | Topo, Selva, Meio, Atirador, Suporte | Rota Norte, Selva, Rota Central, Rota Sul (atirador), Suporte |

## 3. O mapa: Vale do Vórtice (levemente diferente)
- As bases ficam a **oeste (Aurora)** e a **leste (Crepúsculo)**, e não nos cantos.
- **Rota Central** reta. **Rotas Norte e Sul em arco**, formando um mapa em forma de "olho".
- O **rio corre de norte a sul** pelo meio e cruza as três rotas. No centro fica o **Olho do Vórtice**.
- **Covil do Colosso** no rio norte e **Covil do Draco** no rio sul.
- A selva tem quatro quadrantes. Cada time tem os dois do seu lado (8 acampamentos), com trilhas, moitas e cogumelos brilhantes.
- O mapa é espelhado (leste/oeste e norte/sul), então é justo para os dois times.

## 4. Campeões
Todos têm passiva + Q/W/E/R. As habilidades são **dirigidas por dados** (`shared/champions.js`). Os tipos disponíveis são projétil, raio, cone, área no chão, área ao redor, alvo único, avanço, teleporte, salto, fortalecimento e global. Os efeitos disponíveis são dano, lentidão, atordoamento, raiz, arremesso, empurrão, puxão, cura, escudo, buffs e marca.

| Campeão | Classe | Passiva | Q | W | E | R |
|---|---|---|---|---|---|---|
| Brasa | Maga | Combustão (queima) | Esfera Ígnea | Chão em Brasas | Rastro Flamejante | Coração do Vulcão |
| Nara | Atiradora | Olho de Falcão (4º ataque) | Flecha Perfurante | Ritmo de Caça | Salto Acrobático | Flecha do Horizonte |
| Torvak | Tanque | Pele de Basalto | Martelo Sísmico | Fortaleza | Avalanche | Terremoto |
| Vesper | Assassina | Golpe nas Sombras | Lâminas Gêmeas | Véu das Sombras | Passo Sombrio | Marca da Morte |
| Iara | Suporte | Maré Curativa | Bolha Aprisionante | Fonte Viva | Escudo de Coral | Maremoto |
| Ravok | Lutador | Sede de Batalha | Redemoinho | Grito de Guerra | Corrente de Ferro | Execução |
| Ventania | Maga | Correntes de Ar | Lâmina de Vento | Ciclone | Rajada | Olho da Tempestade |
| Kairo | Atirador | Sobrecarga | Rajada de Plasma | Granada Eletromagnética | Propulsor | Canhão Orbital |
| Boreal | Tanque | Frio Cortante | Lança de Gelo | Armadura Glacial | Deslize Gélido | Prisão Glacial |
| Lumen | Suporte | Marca Solar | Raio Solar | Barreira Prismática | Estrela Cadente | Alvorada |

## 5. Itens e feitiços
- **51 itens em 3 níveis de evolução:** Básico (ex.: Grimório Antigo, 435) → Intermediário (ex.: Tomo Arcano = 2 Grimórios + 230) → Lendário (ex.: Coroa do Abismo = 2 Tomos + 1300). Ao comprar, todo componente que você já tem, em qualquer nível da árvore, é usado e descontado do preço. Assim dá para ir comprando aos poucos. A loja mostra a árvore com as peças que você já tem em verde e tem a aba "Dá para evoluir". Venda por 70%.
- **Feitiços de invocador:** Lampejo, Curar, Ímpeto, Incendiar, Barreira, **Punir** (para a selva: quem leva Punir causa +40% de dano a monstros e recebe 35% menos dano deles) e Purificar.

## 6. Bots
Cada bot tem uma função:
- **Rotas:** ficam atrás das próprias tropas, dão o último golpe, respeitam o alcance da torre inimiga e provocam o rival.
- **Selva:** limpam os acampamentos do próprio lado, usam Punir e fazem emboscadas em rotas com inimigo ferido.
- **Suporte:** acompanha o atirador, cura e protege aliados.

Todos avaliam lutas (vida e força dos dois lados), recuam quando estão fracos, voltam à base para comprar e seguem a ordem de habilidades e itens do campeão. A partir do nível médio 6 vão ao Draco e, mais tarde, ao Colosso. Há três dificuldades: Fácil, Normal e Difícil.

## 7. Técnica
- **Servidor autoritativo** (Node.js) a 30 ticks/s. Envia estados a 15/s, com compressão por diferença e filtrados pela névoa de guerra de cada time. Navegação por A* numa grade de 140×140.
- **Cliente** em Three.js: interpolação, modelos procedurais animados, partículas, indicadores de mira, névoa no shader, HUD em HTML.
- **PostgreSQL** para contas (bcrypt + JWT), partidas e estatísticas.
- Uma partida simulada só com bots (`npm run sim`) termina em ~30 min de jogo e roda a ~4000 ticks/s, ou seja, cada partida real usa menos de 1% de um núcleo da CPU.

## 8. Próximas ideias
Sons e música, mais campeões, skins de cor, fila de ranqueada com MMR, espectador e replays.
