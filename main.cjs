const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const initSqlJs = require('sql.js');
const { autoUpdater } = require('electron-updater');
const { dialog } = require('electron');
app.setName('Pool');

let database;
let databasePath;

async function openDatabase() {
  const SQL = await initSqlJs({
    locateFile: (file) => require.resolve('sql.js/dist/' + file)
  });
  const folder = app.getPath('userData');
  fs.mkdirSync(folder, { recursive: true });
  databasePath = path.join(folder, 'pool.sqlite');
  database = fs.existsSync(databasePath)
    ? new SQL.Database(new Uint8Array(fs.readFileSync(databasePath)))
    : new SQL.Database();

  database.run(`
    CREATE TABLE IF NOT EXISTS app_state (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )
  `);
  if (!database.exec('SELECT payload FROM app_state WHERE id = 1').length) {
    const initial = JSON.stringify({
      transactions: [], projects: [], goals: [], reserve: 0, openingBalance: 0
    });
    database.run(
      'INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, ?)',
      [initial, new Date().toISOString()]
    );
    persistDatabase();
  }
}

function persistDatabase() {
  const temporaryPath = databasePath + '.tmp';
  fs.writeFileSync(temporaryPath, Buffer.from(database.export()));
  fs.renameSync(temporaryPath, databasePath);
}

function readData() {
  const result = database.exec('SELECT payload FROM app_state WHERE id = 1');
  if (!result.length || !result[0].values.length) {
    return { transactions: [], projects: [], goals: [], reserve: 0, openingBalance: 0 };
  }
  return JSON.parse(result[0].values[0][0]);
}

function configureAutoUpdates() {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on('error', (error) => {
    console.error('Pool update error:', error);
  });

  autoUpdater.on('update-downloaded', async (info) => {
    const result = await dialog.showMessageBox({
      type: 'info',
      title: 'به‌روزرسانی Pool آماده است',
      message: `نسخه ${info.version} دانلود شد.`,
      detail: 'برای نصب به‌روزرسانی، برنامه اکنون بسته و دوباره اجرا می‌شود. اطلاعات مالی شما روی همین کامپیوتر باقی می‌ماند.',
      buttons: ['راه‌اندازی مجدد و نصب', 'بعداً'],
      defaultId: 0,
      cancelId: 1,
      noLink: true
    });
    if (result.response === 0) {
      autoUpdater.quitAndInstall(false, true);
    }
  });

  // Give the main window time to appear before contacting GitHub Releases.
  setTimeout(() => {
    autoUpdater.checkForUpdates().catch((error) => {
      console.error('Pool update check failed:', error);
    });
  }, 5000);
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 940,
    minWidth: 980,
    minHeight: 680,
    title: 'Pool — مدیریت مالی شخصی',
    backgroundColor: '#f5f6f8',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('pool:load', () => readData());
ipcMain.handle('pool:save', (_event, payload) => {
  if (!payload || !Array.isArray(payload.transactions) ||
      !Array.isArray(payload.projects) || !Array.isArray(payload.goals)) {
    throw new Error('ساختار اطلاعات برای ذخیره معتبر نیست.');
  }
  database.run(
    'INSERT INTO app_state (id, payload, updated_at) VALUES (1, ?, ?) ' +
    'ON CONFLICT(id) DO UPDATE SET payload = excluded.payload, updated_at = excluded.updated_at',
    [JSON.stringify(payload), new Date().toISOString()]
  );
  persistDatabase();
  return { saved: true };
});

app.whenReady().then(async () => {
  try {
    await openDatabase();
    Menu.setApplicationMenu(null);
    createWindow();
    configureAutoUpdates();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  } catch (error) {
    console.error('Pool database initialization failed:', error);
    app.quit();
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
