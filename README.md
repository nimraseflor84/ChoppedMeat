# 🥩 CHOPPED MEAT – Video Editor

Eine native Desktop-Anwendung für Video-Bearbeitung auf **Mac** und **Windows**.  
Basiert auf Electron + ffmpeg für volle Dateisystem-Unterstützung und echten MP4-Export.

---

## Voraussetzung

**Node.js** (Version 18 oder höher) muss installiert sein:
- Download: https://nodejs.org/
- Mac alternativ: `brew install node`

---

## Installation

### Windows
1. Den `ChoppedMeat`-Ordner entpacken
2. **`INSTALL.bat`** doppelklicken
3. Warten bis die Installation fertig ist
4. **`START.bat`** doppelklicken zum Starten

### Mac
1. Den `ChoppedMeat`-Ordner entpacken
2. Terminal öffnen, in den Ordner navigieren:
   ```bash
   cd ~/Downloads/ChoppedMeat
   chmod +x INSTALL.command
   ./INSTALL.command
   ```
3. Starten mit: `./START.command` oder `npm start`

### Alternativ (beide Systeme)
```bash
cd ChoppedMeat
npm install
npm start
```

---

## Features

### 📂 Nativer Datei-Import
- **Dateiauswahl-Dialog** vom Betriebssystem (kein Browser-Sandbox!)
- **Drag & Drop** direkt vom Desktop/Finder/Explorer
- Unterstützt: MP4, WebM, MOV, AVI, MKV, MP3, WAV, OGG, AAC, FLAC, PNG, JPG, GIF...

### 🎬 Multi-Track Timeline
- **Video-Spuren** – Videoclips mit Waveform-Darstellung
- **Audio-Spuren** – Separate Audiospuren
- **Overlay-Spuren** – Bild-Overlays
- Clips verschieben, Länge anpassen, per Drag & Drop platzieren

### 🔄 Track-Loop System
- Jede Spur hat einen eigenen **Loop-Schalter** (⟳)
- Aktivierte Spuren wiederholen sich automatisch über die gesamte Länge der längsten Spur
- Loop-Wiederholungen werden als transparente Ghost-Clips dargestellt

### 🔇 Audio aus Video entfernen
- Pro Video-Spur: **🔇-Button** entfernt den Ton
- ffmpeg entfernt den Audio-Stream beim Export sauber

### 🔍 Timeline-Zoom
- Zoom von **1 px/s bis 500 px/s** – jede Timeline-Länge passt
- **⇔ Einpassen** Button zeigt die gesamte Timeline
- **+/−** Buttons und Slider für feines Zoomen
- Tastenkürzel: `+` / `-` / `F`

### ⏮ Navigation
- **Zum Anfang / Ende springen** – Buttons in Preview und Timeline
- Tastenkürzel: `Home` / `End`
- Click/Drag auf der Fortschrittsleiste

### 📊 Videoqualität
- Auflösung: 480p bis 4K UHD
- FPS: 24 (Kino) bis 60 fps
- Helligkeit, Kontrast, Sättigung in Echtzeit
- Qualitäts-Badge zeigt aktuelle Einstellung

### 💾 Echter MP4-Export (via ffmpeg)
- **Dateiname frei wählbar** vor dem Export
- Betriebssystem-Dialog zum Speicherort wählen
- Formate: MP4 (H.264) oder WebM (VP9)
- Qualitätsstufen: Hoch / Mittel / Niedrig
- Fortschrittsanzeige mit Prozent
- Datei wird nach Export im Ordner angezeigt

---

## Tastenkürzel

| Taste              | Funktion                    |
|--------------------|-----------------------------|
| `Leertaste`        | Play / Pause                |
| `Home`             | Zum Anfang springen         |
| `End`              | Zum Ende springen           |
| `Entf` / `Backspace` | Clip löschen             |
| `Strg+Z` / `⌘+Z`  | Rückgängig                 |
| `Strg+Shift+Z`     | Wiederherstellen           |
| `Strg+E` / `⌘+E`   | Export-Dialog              |
| `+` / `-`          | Timeline zoomen             |
| `F`                | Timeline einpassen          |

---

## Als Desktop-App paketieren (optional)

Um eine eigenständige .exe (Windows) oder .app (Mac) zu erstellen:

```bash
# Windows
npm run build:win

# Mac
npm run build:mac

# Beide
npm run build
```

Die fertige App erscheint im `dist/` Ordner.

---

## Technische Details

- **Frontend:** HTML/CSS/JS (Electron Renderer)
- **Backend:** Node.js (Electron Main Process)
- **Video-Processing:** ffmpeg (via fluent-ffmpeg + ffmpeg-static)
- **Datei-Dialoge:** Native OS-Dialoge (kein Browser-Sandbox)

---

*Chopped Meat – Schneiden wie ein Profi* 🥩
