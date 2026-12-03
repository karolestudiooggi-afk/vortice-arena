# ◎ Vórtice: Arena das Lendas

MOBA 5v5 em **3D que roda no navegador**, com a jogabilidade clássica do gênero (três rotas, tropas, torres, selva, itens, níveis e habilidades Q/W/E/R) e **mundo, mapa, campeões e poderes 100% originais**.

- **10 campeões próprios**, cada um com passiva e 4 habilidades: Brasa, Nara, Torvak, Vesper, Iara, Ravok, Ventania, Kairo, Boreal e Lumen
- **Mapa próprio: o Vale do Vórtice.** Bases a oeste e a leste, rotas em arco, rio de norte a sul e dois covis épicos
- **Multiplayer em tempo real** (servidor autoritativo via WebSocket). **Bots** completam as vagas vazias, então dá para jogar sozinho ou com amigos
- **Itens com árvore de evolução** (Básico → Intermediário → Lendário): os componentes que você já tem descontam do preço. Ex.: 4 Grimórios viram 2 Tomos Arcanos, que viram a Coroa do Abismo
- **Névoa de guerra**, moitas que escondem, totens de visão, 51 itens, feitiços de invocador, Draco, Colosso, super tropas e mais
- **Contas, histórico de partidas e ranking** salvos em PostgreSQL
- **Docker Compose isolado**: um container do jogo e um do banco, em rede interna e sem a porta do banco exposta

---

## 🚀 Subir na VPS (passo a passo)

Funciona em qualquer VPS Linux com 1 vCPU e 1 GB de RAM ou mais (Ubuntu/Debian recomendados).

### Jeito rápido (recomendado): 3 comandos
```bash
git clone https://github.com/karolestudiooggi-afk/vortice-arena.git
cd vortice-arena
sudo bash instalar.sh
```
O `instalar.sh` faz tudo sozinho:
- instala o Docker, se precisar
- cria o `.env` com senhas aleatórias
- **escolhe uma porta livre na VPS** (começa na 7810 e pula as que estiverem ocupadas)
- libera a porta no firewall (ufw/firewalld)
- sobe o jogo e o PostgreSQL isolados

No final, ele mostra o endereço, algo como **`http://IP_DA_VPS:7810`** (ou o domínio provisório da VPS, se ela tiver um).

> Se não abrir no navegador, libere a porta também no **firewall do painel da hospedagem** (ex.: hPanel da Hostinger → VPS → Firewall → liberar a porta TCP mostrada pelo script).

### Jeito manual
```bash
cp .env.example .env
openssl rand -hex 24   # cole em POSTGRES_PASSWORD
openssl rand -hex 32   # cole em JWT_SECRET
nano .env              # ajuste GAME_PORT para uma porta livre
docker compose up -d --build
```

Para conferir se está tudo certo:
```bash
docker compose ps                 # os dois containers devem estar "healthy"/"running"
docker compose logs -f game       # logs do servidor do jogo
curl http://localhost:$(grep GAME_PORT .env | cut -d= -f2)/api/health
```

### Atualizar para uma nova versão
```bash
git pull
sudo bash instalar.sh      # mantém a mesma porta e as mesmas senhas
```

### Backup do banco
```bash
docker compose exec db pg_dump -U vortice vortice > backup_$(date +%F).sql
# restaurar:
cat backup.sql | docker compose exec -T db psql -U vortice vortice
```

### (Opcional) Domínio com HTTPS
Coloque `GAME_BIND=127.0.0.1` no `.env` (assim a porta só abre localmente) e use um proxy na frente, apontando para a porta do `.env` (exemplo: 7810). Exemplo com **Caddy** (HTTPS automático):
```
jogo.seudominio.com {
    reverse_proxy 127.0.0.1:7810
}
```
Exemplo com **Nginx** (o WebSocket precisa dos cabeçalhos de upgrade):
```nginx
server {
    server_name jogo.seudominio.com;
    location / {
        proxy_pass http://127.0.0.1:7810;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 3600s;
    }
}
```
Depois: `sudo certbot --nginx -d jogo.seudominio.com`.

---

## 🎮 Como jogar

| Tecla | Ação |
|---|---|
| **Botão direito** | Mover / atacar (segure para seguir o cursor) |
| **Q W E R** | Habilidades: segure para ver a mira, solte para lançar |
| **Ctrl + Q/W/E/R** | Subir habilidade de nível (ou clique no **+**) |
| **D / F** | Feitiços de invocador (Lampejo, Curar, Punir, Incendiar...) |
| **A + clique** | Ataque em movimento |
| **S** | Parar |
| **B** | Voltar à base |
| **P** | Loja (só compra na base ou morto). Clique num item para ver a árvore. Botão direito ou duplo clique compra |
| **1 – 6** | Usar item (poções) |
| **4** | Totem de visão |
| **Tab** | Placar |
| **Y** / **Espaço** | Travar câmera / centralizar |
| **Alt + clique** | Sinalizar no mapa |
| **Enter** | Chat (Shift+Enter fala com todos) |
| **Esc** | Menu (opções, render-se, sair) |

**Objetivo:** destruir o **Núcleo do Vórtice** inimigo. Em cada rota, as estruturas precisam cair em ordem: Torre Externa → Torre Interna → Torre do Selo → **Selo Arcano**. Com um Selo caído, aquela rota passa a mandar **Super Tropas**. Para o Núcleo ficar vulnerável, um Selo e as duas Torres do Núcleo precisam cair.

**Selva:** a *Sentinela Arcana* dá aceleração e mana, e o *Brutamontes Rubro* faz seus ataques queimarem. No rio, o **Draco das Marés** (5:00) dá +5% de dano permanente ao time, até 4 vezes. O **Colosso do Vórtice** (15:00) fortalece o time e as tropas próximas por 2:30.

---

## 🧙 Campeões

| Campeão | Função | Estilo |
|---|---|---|
| 🔥 **Brasa**, a Chama Rebelde | Maga (central) | Bolas de fogo, chão em chamas e um meteoro que atordoa |
| 🏹 **Nara**, a Flecha do Horizonte | Atiradora | A cada 4º ataque, dano extra. A suprema é uma flecha que cruza o mapa |
| 🪨 **Torvak**, o Muro de Basalto | Tanque | Avanço que atordoa e um terremoto que arremessa inimigos |
| 🌑 **Vesper**, a Lâmina do Crepúsculo | Assassina | Invisibilidade, saltos e uma marca mortal que explode |
| 🌊 **Iara**, a Guardiã das Águas | Suporte | Prende inimigos em bolhas, cura e protege aliados |
| 🪓 **Ravok**, o Machado Errante | Lutador | Rouba vida, puxa com corrente e executa alvos feridos |
| 🌪️ **Ventania**, a Voz da Tempestade | Maga de controle | Ciclones que arremessam e uma tempestade que retarda |
| ⚡ **Kairo**, o Pistoleiro de Plasma | Atirador | Rajada em cone, granada e um canhão orbital de longo alcance |
| ❄️ **Boreal**, o Titã do Gelo | Tanque | Lentidões, deslize que arremessa e prisão glacial em área |
| ☀️ **Lumen**, o Arauto da Aurora | Suporte | Raio de luz, escudos e uma cura global para o time todo |

Os detalhes de cada habilidade (números por nível, proporções de dano) aparecem no jogo, na tela **Campeões**.

---

## 🛠️ Desenvolvimento local

Requisitos: Node.js 20+.

```bash
npm install
npm run build          # gera o cliente em dist/
npm start              # http://localhost:8080 (sem DATABASE_URL usa memória)
```

Para editar com recarga automática, use dois terminais:
```bash
npm run dev:server     # servidor na porta 8080
npm run dev:client     # cliente na porta 5173 (com proxy para o servidor)
```

Simular uma partida inteira só com bots (teste de balanceamento):
```bash
npm run sim            # ou: node server/tools/simulate.js 45 dificil
```

### Estrutura
```
shared/        dados e regras usados pelo servidor E pelo cliente
  champions.js   campeões e habilidades (tudo por dados)
  items.js       itens da loja
  map.js         mapa, rotas, estruturas, selva, moitas, navegação (A*)
  units.js       tropas, monstros e estruturas
  spells.js      feitiços de invocador
  constants.js   números gerais (XP, ouro, tempos...)
server/
  index.js       HTTP + WebSocket + contas
  rooms.js       salas, partida rápida e loop do jogo (30 ticks/s)
  db.js          PostgreSQL (ou memória em dev)
  game/          simulação: Game.js, habilidades, IA de tropas/torres/monstros, bots, visão
client/
  src/game/      cena 3D (Three.js): mapa, modelos, efeitos, névoa, controles
  src/ui/        HUD, loja, placar, minimapa, dicas
docs/GDD.md    documento de design do jogo
```

### Personalizar
- **Novo campeão:** copie um bloco em `shared/champions.js` (atributos + passiva + Q/W/E/R) e crie o modelo 3D em `client/src/game/models.js`, na função `CHAMP_BUILDERS`. Os tipos de habilidade disponíveis estão listados no topo do arquivo.
- **Novo item:** adicione em `shared/items.js` (com `from: [...]` para a receita) e coloque em uma aba da loja (`client/src/ui/hud.js`).
- **Mapa:** rotas, acampamentos, moitas e posições das torres ficam em `shared/map.js`.
- **Ritmo do jogo** (ouro, XP, tempos de tropas e objetivos): `shared/constants.js`.

---

Feito com Node.js, Three.js, WebSocket e PostgreSQL. Todos os nomes, personagens, arte (gerada por código) e textos são originais deste projeto.
