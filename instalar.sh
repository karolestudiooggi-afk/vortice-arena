#!/usr/bin/env bash
# =============================================================
#  Vórtice: Arena das Lendas — instalador para VPS
#  Uso:   sudo bash instalar.sh            (primeira vez ou para atualizar)
#         sudo bash instalar.sh 9000       (sugere outra porta inicial)
#
#  O que ele faz:
#   1. instala o Docker se precisar
#   2. cria o .env com senhas aleatórias (só na primeira vez)
#   3. escolhe uma PORTA LIVRE na VPS (começando em 7810) e grava no .env
#   4. libera a porta no firewall (ufw/firewalld), se houver
#   5. sobe o jogo + PostgreSQL isolados com docker compose
# =============================================================
set -euo pipefail
cd "$(dirname "$0")"

PORTA_INICIAL="${1:-7810}"
verde() { printf '\033[1;32m%s\033[0m\n' "$*"; }
amarelo() { printf '\033[1;33m%s\033[0m\n' "$*"; }
vermelho() { printf '\033[1;31m%s\033[0m\n' "$*"; }

echo
verde "◎ Vórtice: Arena das Lendas — instalação"
echo

if [ "$(id -u)" -ne 0 ] && ! groups | grep -qw docker; then
  vermelho "Rode como root (ou com sudo):  sudo bash instalar.sh"
  exit 1
fi

# ---------- 1) Docker ----------
if ! command -v docker >/dev/null 2>&1; then
  amarelo "→ Docker não encontrado. Instalando..."
  curl -fsSL https://get.docker.com | sh
fi
if ! docker compose version >/dev/null 2>&1; then
  vermelho "O plugin 'docker compose' não está disponível. Instale com: apt-get install -y docker-compose-plugin"
  exit 1
fi
verde "✓ Docker pronto ($(docker --version | cut -d, -f1))"

# ---------- 2) .env ----------
aleatorio() {
  if command -v openssl >/dev/null 2>&1; then openssl rand -hex "$1"
  else head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; fi
}
NOVO_ENV=0
if [ ! -f .env ]; then
  cp .env.example .env
  sed -i "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(aleatorio 24)/" .env
  sed -i "s/^JWT_SECRET=.*/JWT_SECRET=$(aleatorio 32)/" .env
  NOVO_ENV=1
  verde "✓ Arquivo .env criado com senhas aleatórias"
else
  verde "✓ Usando o .env existente"
fi

# ---------- 3) porta livre ----------
porta_ocupada() {
  local p="$1"
  if command -v ss >/dev/null 2>&1; then
    ss -tlnH 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]${p}\$" && return 0
    ss -tln 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]${p}\$" && return 0
  elif command -v netstat >/dev/null 2>&1; then
    netstat -tln 2>/dev/null | awk '{print $4}' | grep -Eq "[:.]${p}\$" && return 0
  fi
  # teste direto: alguém responde nessa porta?
  if timeout 1 bash -c "exec 3<>/dev/tcp/127.0.0.1/${p}" 2>/dev/null; then return 0; fi
  # portas publicadas por outros containers (exceto o próprio jogo)
  docker ps --format '{{.Names}} {{.Ports}}' 2>/dev/null | grep -v '^vortice-game ' | grep -Eq "[:.]${p}->" && return 0
  return 1
}

PORTA_ATUAL="$(grep -E '^GAME_PORT=' .env | cut -d= -f2 | tr -d '[:space:]')"
JOGO_RODANDO=0
docker ps --format '{{.Names}}' 2>/dev/null | grep -qx vortice-game && JOGO_RODANDO=1

if [ "$JOGO_RODANDO" = 1 ] && [ -n "$PORTA_ATUAL" ]; then
  PORTA="$PORTA_ATUAL"
  verde "✓ Mantendo a porta atual do jogo: $PORTA"
else
  if [ "$NOVO_ENV" = 1 ] || [ -z "$PORTA_ATUAL" ]; then PORTA="$PORTA_INICIAL"; else PORTA="$PORTA_ATUAL"; fi
  TENTATIVAS=0
  while porta_ocupada "$PORTA"; do
    amarelo "  porta $PORTA já está em uso, tentando a próxima..."
    PORTA=$((PORTA + 1))
    TENTATIVAS=$((TENTATIVAS + 1))
    if [ "$TENTATIVAS" -gt 200 ]; then vermelho "Não achei porta livre."; exit 1; fi
  done
  sed -i "s/^GAME_PORT=.*/GAME_PORT=${PORTA}/" .env
  verde "✓ Porta livre escolhida: $PORTA"
fi

# ---------- 4) firewall ----------
if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow "${PORTA}/tcp" >/dev/null && verde "✓ Porta $PORTA liberada no ufw"
fi
if command -v firewall-cmd >/dev/null 2>&1 && firewall-cmd --state >/dev/null 2>&1; then
  firewall-cmd --permanent --add-port="${PORTA}/tcp" >/dev/null && firewall-cmd --reload >/dev/null && verde "✓ Porta $PORTA liberada no firewalld"
fi

# ---------- 5) subir ----------
echo
amarelo "→ Construindo e subindo os containers (a primeira vez leva alguns minutos)..."
docker compose up -d --build

echo
amarelo "→ Aguardando o jogo ficar pronto..."
OK=0
for i in $(seq 1 90); do
  if curl -fsS "http://127.0.0.1:${PORTA}/api/health" >/dev/null 2>&1; then OK=1; break; fi
  sleep 2
done

IP="$(curl -fsS --max-time 5 https://api.ipify.org 2>/dev/null || hostname -I | awk '{print $1}')"
HOST="$(hostname -f 2>/dev/null || hostname)"
echo
if [ "$OK" = 1 ]; then
  verde "════════════════════════════════════════════════════"
  verde "  ◎ Vórtice está no ar!"
  verde "  Acesse:  http://${IP}:${PORTA}"
  if [ -n "$HOST" ] && [ "$HOST" != "localhost" ]; then verde "  ou:      http://${HOST}:${PORTA}"; fi
  verde "════════════════════════════════════════════════════"
  echo
  echo "Comandos úteis:"
  echo "  docker compose logs -f game     # ver os logs do jogo"
  echo "  docker compose ps               # status dos containers"
  echo "  git pull && sudo bash instalar.sh   # atualizar"
  echo
  amarelo "Se não abrir no navegador, libere a porta ${PORTA}/TCP também no firewall do painel da sua hospedagem."
else
  vermelho "O jogo não respondeu a tempo. Veja os logs com:  docker compose logs --tail=80 game"
  exit 1
fi
