#!/bin/bash
# ═══════════════════════════════════════════════════════════════════
# Signage System - Raspberry Pi Setup Script
# Untuk: Raspberry Pi 3/4/5 dengan Raspberry Pi OS
# ═══════════════════════════════════════════════════════════════════

set -e

GREEN='\033[0;32m'
GOLD='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GOLD}"
echo "╔═══════════════════════════════════════════╗"
echo "║   🕌  Papan Tanda Digital - Setup Pi     ║"
echo "╚═══════════════════════════════════════════╝"
echo -e "${NC}"

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CURRENT_USER="$(whoami)"
CURRENT_HOME="$(eval echo ~$CURRENT_USER)"

echo "Projek dir : $SCRIPT_DIR"
echo "User       : $CURRENT_USER"
echo "Home       : $CURRENT_HOME"
echo ""

cd "$SCRIPT_DIR"

# ─── 1. System update ────────────────────────────────────────────────
echo -e "${GREEN}[1/6] Mengemaskini sistem...${NC}"
sudo apt-get update -qq
sudo apt-get install -y curl wget git unattended-upgrades

# ─── 2. Node.js ──────────────────────────────────────────────────────
echo -e "${GREEN}[2/6] Memasang Node.js...${NC}"
if ! command -v node &> /dev/null; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi
echo "Node: $(node -v), NPM: $(npm -v)"

# ─── 3. PM2 process manager ──────────────────────────────────────────
echo -e "${GREEN}[3/6] Memasang PM2...${NC}"
sudo npm install -g pm2

# ─── 4. NPM dependencies ─────────────────────────────────────────────
echo -e "${GREEN}[4/6] Memasang pakej Node...${NC}"
npm install

# ─── 5. Configure display ────────────────────────────────────────────
echo -e "${GREEN}[5/6] Konfigurasi paparan...${NC}"

# Disable screen blanking via xorg config
sudo mkdir -p /etc/X11/xorg.conf.d/
sudo tee /etc/X11/xorg.conf.d/10-blanking.conf > /dev/null << 'XEOF'
Section "ServerFlags"
    Option "BlankTime"   "0"
    Option "StandbyTime" "0"
    Option "SuspendTime" "0"
    Option "OffTime"     "0"
EndSection
XEOF

# Autostart directory untuk user semasa (bukan hardcode /home/pi)
AUTOSTART_DIR="$CURRENT_HOME/.config/autostart"
mkdir -p "$AUTOSTART_DIR"

# Browser kiosk autostart
cat > "$AUTOSTART_DIR/signage-display.desktop" << DEOF
[Desktop Entry]
Type=Application
Name=Signage Display
Exec=bash -c 'sleep 8 && DISPLAY=:0 chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-restore-session-state --autoplay-policy=no-user-gesture-required http://localhost:3000/display'
X-GNOME-Autostart-enabled=true
DEOF

# PM2 server autostart — guna resurrect supaya ikut saved state
cat > "$AUTOSTART_DIR/signage-server.desktop" << DEOF
[Desktop Entry]
Type=Application
Name=Signage Server
Exec=bash -c 'sleep 3 && pm2 resurrect'
X-GNOME-Autostart-enabled=true
DEOF

echo "Autostart ditulis ke: $AUTOSTART_DIR"
ls -la "$AUTOSTART_DIR/"

# ─── 6. PM2 startup ──────────────────────────────────────────────────
echo -e "${GREEN}[6/6] Konfigurasi autostart PM2...${NC}"

cat > "$SCRIPT_DIR/pm2.config.js" << PMEOF
module.exports = {
  apps: [{
    name: 'signage',
    script: 'server/server.js',
    cwd: '$SCRIPT_DIR',
    env: { NODE_ENV: 'production', PORT: 3000 },
    restart_delay: 3000,
    max_restarts: 10,
    watch: false
  }]
};
PMEOF

# Stop existing instance jika ada
pm2 delete signage 2>/dev/null || true

# Start fresh
pm2 start "$SCRIPT_DIR/pm2.config.js"
pm2 save

# Setup systemd startup untuk user semasa
sudo pm2 startup systemd -u "$CURRENT_USER" --hp "$CURRENT_HOME" | tail -1 | sudo bash || true

# Get local IP
LOCAL_IP=$(hostname -I | awk '{print $1}')

echo ""
echo -e "${GOLD}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${GOLD}║          ✅  Pemasangan Berjaya!                         ║${NC}"
echo -e "${GOLD}╠══════════════════════════════════════════════════════════╣${NC}"
echo -e "${GOLD}║  🖥️  Display  : http://localhost:3000/display             ║${NC}"
echo -e "${GOLD}║  ⚙️  Admin    : http://${LOCAL_IP}:3000/admin              ║${NC}"
echo -e "${GOLD}╠══════════════════════════════════════════════════════════╣${NC}"
echo -e "${GOLD}║  Semak status server:  pm2 status                        ║${NC}"
echo -e "${GOLD}║  Semak log server  :  pm2 logs signage                   ║${NC}"
echo -e "${GOLD}╚══════════════════════════════════════════════════════════╝${NC}"
echo ""
echo "Jalankan: sudo reboot"
echo "Browser akan buka automatik selepas desktop muncul."
