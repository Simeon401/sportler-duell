const { app, BrowserWindow, dialog } = require('electron');
const { autoUpdater }                 = require('electron-updater');
const path                            = require('path');

// ── Auto-Updater Einstellungen ──────────────────────────────
autoUpdater.autoDownload    = true;   // Im Hintergrund herunterladen
autoUpdater.autoInstallOnAppQuit = true; // Beim nächsten Beenden installieren

function createWindow() {
  const win = new BrowserWindow({
    width:  1100,
    height: 820,
    minWidth:  400,
    minHeight: 600,
    title: '⚡ Sportler-Duell',
    icon: path.join(__dirname, 'assets', 'icon.png'),
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
    },
    backgroundColor: '#0f0f1a',
    show: false, // erst zeigen wenn geladen
  });

  win.loadFile(path.join(__dirname, 'src', 'index.html'));

  // Fenster erst anzeigen wenn bereit (verhindert weißes Flackern)
  win.once('ready-to-show', () => {
    win.show();
  });

  // Menüleiste entfernen (sieht sauberer aus)
  win.setMenuBarVisibility(false);
}

app.whenReady().then(() => {
  createWindow();

  // Nach Updates suchen (nur in Production, nicht beim Entwickeln)
  if (app.isPackaged) {
    autoUpdater.checkForUpdates();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

// ── Update-Events ───────────────────────────────────────────
autoUpdater.on('update-available', () => {
  // Update läuft still im Hintergrund herunter – Nutzer merkt nichts
  console.log('Update verfügbar – wird im Hintergrund heruntergeladen...');
});

autoUpdater.on('update-downloaded', () => {
  // Update ist bereit – Nutzer fragen ob er jetzt neustarten will
  dialog.showMessageBox({
    type: 'info',
    title: 'Update bereit',
    message: '⚡ Sportler-Duell Update',
    detail: 'Ein Update wurde heruntergeladen. Die App wird beim nächsten Neustart aktualisiert.\n\nJetzt neustarten?',
    buttons: ['Jetzt neustarten', 'Später'],
    defaultId: 0,
  }).then(result => {
    if (result.response === 0) {
      autoUpdater.quitAndInstall();
    }
  });
});

autoUpdater.on('error', (err) => {
  console.error('Update-Fehler:', err);
});
