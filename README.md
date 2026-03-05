# ⚡ Sportler-Duell – PC App Setup

## Was du brauchst (einmalig installieren)
1. **Node.js** → https://nodejs.org (LTS Version)
2. **Git** → https://git-scm.com
3. **GitHub Account** → https://github.com (kostenlos)

---

## Einrichtung (einmalig, ~10 Minuten)

### Schritt 1 – GitHub Repository erstellen
1. Geh zu https://github.com/new
2. Repository Name: `sportler-duell`
3. **Private** oder Public (egal)
4. Klick "Create repository"

### Schritt 2 – GitHub Token erstellen (für Auto-Updates)
1. GitHub → Profil → Settings → Developer settings → Personal access tokens → Tokens (classic)
2. "Generate new token" → Name: `sportler-duell-releases`
3. Haken bei: `repo` (ganzer Bereich)
4. Token kopieren und sicher speichern!

### Schritt 3 – package.json anpassen
Öffne `package.json` und ersetze:
```
"owner": "DEIN_GITHUB_USERNAME"
```
mit deinem echten GitHub-Benutzernamen.

### Schritt 4 – App-Ordner einrichten
```bash
# Terminal/CMD im sportler-duell-app Ordner öffnen
npm install
```

### Schritt 5 – Icon erstellen (optional aber empfohlen)
- Erstelle einen `assets/` Ordner
- Lege dort `icon.png` (256x256px) und `icon.ico` (Windows-Icon) ab
- Kostenloses Tool: https://convertio.co/png-ico/

---

## App starten (zum Testen)
```bash
npm start
```

---

## Erste Version builden und veröffentlichen

```bash
# GitHub Token als Umgebungsvariable setzen
# Windows CMD:
set GH_TOKEN=dein_token_hier

# Dann bauen und auf GitHub hochladen:
npm run release
```

Das erstellt:
- Eine `.exe` Installationsdatei in `dist/`
- Einen GitHub Release mit der Installationsdatei
- Alle Nutzer die die App haben bekommen automatisch ein Update-Popup

---

## Update veröffentlichen (wenn du einen Bug gefixt hast)

1. **Version hochzählen** in `package.json`:
   ```json
   "version": "1.0.1"   ← war 1.0.0
   ```

2. **Dateien aktualisieren** in `src/` (game.js, profile.js, etc.)

3. **Release bauen und hochladen:**
   ```bash
   set GH_TOKEN=dein_token_hier
   npm run release
   ```

4. **Fertig!** Alle Nutzer bekommen beim nächsten App-Start automatisch:
   - Im Hintergrund wird das Update heruntergeladen
   - Ein Popup erscheint: "Update bereit – Jetzt neustarten?"
   - Nach Neustart läuft die neue Version

---

## Ordnerstruktur
```
sportler-duell-app/
├── main.js          ← Electron Hauptprozess (nicht anfassen)
├── package.json     ← Einstellungen + Version
├── src/
│   ├── index.html   ← Deine HTML-Datei
│   ├── style.css
│   ├── game.js
│   └── profile.js
├── assets/
│   ├── icon.png     ← App-Icon (PNG)
│   └── icon.ico     ← App-Icon (Windows)
└── dist/            ← Wird beim Build erstellt
    └── Sportler-Duell Setup 1.0.0.exe
```

---

## Häufige Fragen

**Muss ich Node.js auf dem PC des Nutzers installieren?**
Nein! Die `.exe` bringt alles mit.

**Kostet GitHub Releases etwas?**
Nein, für öffentliche Repos komplett kostenlos. Für private Repos gibt es 500MB Speicher gratis.

**Wie gross wird die .exe?**
Ca. 80–120 MB (Electron bringt Chromium mit).

**Kann ich die App auch für Mac/Linux bauen?**
Ja, in package.json unter "target" `"dmg"` für Mac oder `"AppImage"` für Linux hinzufügen.
