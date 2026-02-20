#!/bin/bash
echo "========================================"
echo "  CHOPPED MEAT – Video Editor Setup"
echo "========================================"
echo ""

# Check Node.js
if ! command -v node &> /dev/null; then
    echo "[FEHLER] Node.js ist nicht installiert!"
    echo ""
    echo "Bitte Node.js installieren:"
    echo "  https://nodejs.org/"
    echo ""
    echo "Oder mit Homebrew:  brew install node"
    echo ""
    exit 1
fi

echo "[OK] Node.js: $(node --version)"
echo ""

# Install dependencies
echo "Installiere Abhängigkeiten (kann einige Minuten dauern)..."
echo ""
npm install

if [ $? -ne 0 ]; then
    echo ""
    echo "[FEHLER] npm install fehlgeschlagen."
    echo "Bitte Internetverbindung prüfen und erneut versuchen."
    exit 1
fi

echo ""
echo "========================================"
echo "  Installation abgeschlossen! ✓"
echo "========================================"
echo ""
echo "Starten mit:  npm start"
echo "  oder:       ./START.command"
echo ""

# Create start script
cat > START.command << 'EOF'
#!/bin/bash
cd "$(dirname "$0")"
npm start
EOF
chmod +x START.command

echo "[OK] START.command erstellt."
echo ""
