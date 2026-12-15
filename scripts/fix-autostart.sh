#!/bin/bash
# ═══════════════════════════════════════════════════════════════════
# Fix Browser Autostart — Sokong semua desktop environment
# Jalankan: bash ~/signage/scripts/fix-autostart.sh
# ═══════════════════════════════════════════════════════════════════

GREEN='\033[0;32m'
GOLD='\033[0;33m'
NC='\033[0m'

CURRENT_USER="$(whoami)"
CURRENT_HOME="$(eval echo ~$CURRENT_USER)"
SIGNAGE_URL="http://localhost:3000/display"

echo -e "${GOLD}=== Fix Browser Autostart ===${NC}"
echo "User: $CURRENT_USER | Home: $CURRENT_HOME"
echo "Desktop: $XDG_CURRENT_DESKTOP | Session: $XDG_SESSION_TYPE"
echo ""

# ─── Detect desktop environment ──────────────────────────────────
DE="${XDG_CURRENT_DESKTOP,,}"  # lowercase

# ─── Method 1: .config/autostart (LXDE/GNOME/XFCE) ──────────────
AUTOSTART_DIR="$CURRENT_HOME/.config/autostart"
mkdir -p "$AUTOSTART_DIR"
cat > "$AUTOSTART_DIR/signage-display.desktop" << DEOF
[Desktop Entry]
Type=Application
Name=Signage Display
Exec=bash -c 'sleep 8 && chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-restore-session-state --autoplay-policy=no-user-gesture-required $SIGNAGE_URL'
X-GNOME-Autostart-enabled=true
DEOF
echo -e "${GREEN}✓ Method 1: .config/autostart${NC}"

# ─── Method 2: LXDE autostart (Pi OS Buster/Bullseye lama) ───────
LXDE_DIR="$CURRENT_HOME/.config/lxsession/LXDE-pi"
mkdir -p "$LXDE_DIR"
# Preserve existing autostart content, add chromium if not there
if [ ! -f "$LXDE_DIR/autostart" ]; then
    cp /etc/xdg/lxsession/LXDE-pi/autostart "$LXDE_DIR/autostart" 2>/dev/null || touch "$LXDE_DIR/autostart"
fi
# Remove old signage entry
sed -i '/signage\|chromium.*localhost/d' "$LXDE_DIR/autostart"
echo "@bash -c 'sleep 8 && chromium-browser --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required $SIGNAGE_URL'" >> "$LXDE_DIR/autostart"
echo -e "${GREEN}✓ Method 2: LXDE autostart${NC}"

# ─── Method 3: Wayfire/Labwc (Pi OS Bookworm baru) ────────────────
# Wayfire
WAYFIRE_CONF="$CURRENT_HOME/.config/wayfire.ini"
if [ -f "$WAYFIRE_CONF" ]; then
    # Remove old autostart section entries for signage
    sed -i '/signage_browser/d' "$WAYFIRE_CONF"
    # Add to [autostart] section
    if grep -q '^\[autostart\]' "$WAYFIRE_CONF"; then
        sed -i '/^\[autostart\]/a signage_browser = bash -c '"'"'sleep 8 && chromium-browser --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required '"$SIGNAGE_URL"''"'" "$WAYFIRE_CONF"
    else
        echo "" >> "$WAYFIRE_CONF"
        echo "[autostart]" >> "$WAYFIRE_CONF"
        echo "signage_browser = bash -c 'sleep 8 && chromium-browser --kiosk --noerrdialogs --disable-infobars --autoplay-policy=no-user-gesture-required $SIGNAGE_URL'" >> "$WAYFIRE_CONF"
    fi
    echo -e "${GREEN}✓ Method 3: Wayfire config${NC}"
fi

# ─── Method 4: Labwc autostart (Pi OS Bookworm default) ──────────
LABWC_DIR="$CURRENT_HOME/.config/labwc"
mkdir -p "$LABWC_DIR"
LABWC_AUTOSTART="$LABWC_DIR/autostart"
# Remove old signage entry
sed -i '/signage\|chromium.*localhost/d' "$LABWC_AUTOSTART" 2>/dev/null || true
echo "sleep 8 && chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --autoplay-policy=no-user-gesture-required $SIGNAGE_URL &" >> "$LABWC_AUTOSTART"
echo -e "${GREEN}✓ Method 4: Labwc autostart${NC}"

# ─── Method 5: systemd user service (paling reliable) ────────────
mkdir -p "$CURRENT_HOME/.config/systemd/user"
cat > "$CURRENT_HOME/.config/systemd/user/signage-browser.service" << SEOF
[Unit]
Description=Signage Chromium Kiosk
After=graphical-session.target
Wants=graphical-session.target

[Service]
Type=simple
Environment=DISPLAY=:0
Environment=WAYLAND_DISPLAY=wayland-0
ExecStartPre=/bin/sleep 10
ExecStart=chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --disable-restore-session-state --autoplay-policy=no-user-gesture-required $SIGNAGE_URL
Restart=on-failure
RestartSec=5

[Install]
WantedBy=graphical-session.target
SEOF

systemctl --user daemon-reload
systemctl --user enable signage-browser.service
echo -e "${GREEN}✓ Method 5: systemd user service${NC}"

# ─── Method 6: Tambah dalam /etc/rc.local sebagai fallback ────────
# Start chromium after desktop loads via xdotool workaround
cat > /tmp/signage-kiosk.sh << KEOF
#!/bin/bash
# Wait for display to be ready
for i in \$(seq 1 30); do
    if DISPLAY=:0 xset q &>/dev/null 2>&1; then
        break
    fi
    sleep 1
done
sleep 5
su - $CURRENT_USER -c "DISPLAY=:0 chromium-browser --kiosk --noerrdialogs --disable-infobars --disable-session-crashed-bubble --autoplay-policy=no-user-gesture-required $SIGNAGE_URL" &
KEOF
sudo mv /tmp/signage-kiosk.sh /usr/local/bin/signage-kiosk.sh
sudo chmod +x /usr/local/bin/signage-kiosk.sh

# Add to rc.local if not already there
if ! grep -q "signage-kiosk" /etc/rc.local 2>/dev/null; then
    sudo sed -i 's|^exit 0|/usr/local/bin/signage-kiosk.sh\nexit 0|' /etc/rc.local 2>/dev/null || true
fi
echo -e "${GREEN}✓ Method 6: /etc/rc.local fallback${NC}"

echo ""
echo -e "${GOLD}╔══════════════════════════════════════════════╗${NC}"
echo -e "${GOLD}║  Semua method autostart telah dikonfigurasi  ║${NC}"
echo -e "${GOLD}╠══════════════════════════════════════════════╣${NC}"
echo -e "${GOLD}║  Jalankan: sudo reboot                       ║${NC}"
echo -e "${GOLD}║  Browser akan buka dalam ~10 saat            ║${NC}"
echo -e "${GOLD}╚══════════════════════════════════════════════╝${NC}"
echo ""
echo "Kalau masih tak buka, test manual:"
echo "  chromium-browser --kiosk http://localhost:3000/display"
