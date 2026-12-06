/**
 * Desktop-Hülle für K40 Web (Electron).
 * Lädt die gebaute Web-App (dist/) über ein eigenes, sicheres Protokoll und gibt WebUSB
 * für den K40-Controller (1a86:5512) frei – ohne Auswahldialog, ohne Chrome.
 */
const { app, BrowserWindow, Menu, net, protocol, shell } = require('electron');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const K40 = { vendorId: 0x1a86, productId: 0x5512 };
const DIST = path.join(__dirname, '..', 'dist');
const isK40 = (d) => d && d.vendorId === K40.vendorId && d.productId === K40.productId;

// app://k40/… ist ein "sicherer Kontext" (Voraussetzung für WebUSB) mit normalem Origin für localStorage
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 900,
    minHeight: 600,
    title: 'K40 Web',
    backgroundColor: '#15171b',
    webPreferences: { contextIsolation: true, sandbox: true },
  });
  const ses = win.webContents.session;

  // "Laser verbinden": statt Auswahldialog direkt den K40 nehmen
  ses.on('select-usb-device', (event, details, callback) => {
    event.preventDefault();
    const dev = details.deviceList.find(isK40);
    callback(dev ? dev.deviceId : '');
  });
  // Zugriff nur auf den K40-Controller erlauben (auch für automatisches Wiederverbinden)
  ses.setPermissionCheckHandler((_wc, permission, _origin, details) => {
    if (permission === 'usb') return !details?.device || isK40(details.device);
    return false;
  });
  ses.setDevicePermissionHandler((details) => details.deviceType === 'usb' && isK40(details.device));
  ses.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));

  // Externe Links im Standardbrowser öffnen
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('app://')) e.preventDefault();
  });

  void win.loadURL('app://k40/index.html');
}

app.whenReady().then(() => {
  protocol.handle('app', (request) => {
    const { pathname } = new URL(request.url);
    const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
    if (!file.startsWith(DIST)) return new Response('Nicht gefunden', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });

  if (process.platform === 'darwin') {
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        { role: 'appMenu' },
        { role: 'editMenu' },
        {
          label: 'Ansicht',
          submenu: [{ role: 'reload', label: 'Neu laden' }, { role: 'toggleDevTools', label: 'Entwicklerwerkzeuge' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }],
        },
        { role: 'windowMenu' },
      ]),
    );
  }
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => app.quit());
