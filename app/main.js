// Janela overlay: sempre no topo, sem bordas, semitransparente.
// Mostra só conteúdo estático (pré-jogo / pós-jogo). Não lê a tela nem o cliente do jogo.
const { app, BrowserWindow, globalShortcut, ipcMain, screen } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

let win;
const cfgPath = () => path.join(app.getPath('userData'), 'config.json');
const loadCfg = () => { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch { return {}; } };
const saveCfg = c => fs.writeFileSync(cfgPath(), JSON.stringify(c, null, 2));

function createWindow() {
  const cfg = loadCfg();
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  win = new BrowserWindow({
    width: cfg.w || 460, height: cfg.h || Math.min(820, height - 80),
    x: cfg.x ?? width - (cfg.w || 460) - 20, y: cfg.y ?? 40,
    frame: false, transparent: true, alwaysOnTop: true, skipTaskbar: false,
    resizable: true, show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.loadFile('index.html');
  win.once('ready-to-show', () => win.show());
  // Só para testes automatizados: TFT_SHOT=arquivo.png [TFT_TAB=unidades] tira um print e fecha.
  if (process.env.TFT_SHOT) win.webContents.once('did-finish-load', async () => {
    if (process.env.TFT_JS) await win.webContents.executeJavaScript(process.env.TFT_JS);
    setTimeout(async () => { fs.writeFileSync(process.env.TFT_SHOT, (await win.webContents.capturePage()).toPNG()); app.quit(); }, 1500);
  });
  const remember = () => { const b = win.getBounds(); saveCfg({ ...loadCfg(), x: b.x, y: b.y, w: b.width, h: b.height }); };
  win.on('moved', remember); win.on('resized', remember);
}

function toggle() {
  if (!win) return;
  if (win.isVisible()) win.hide(); else { win.showInactive(); win.setAlwaysOnTop(true, 'screen-saver'); }
}

// Atualização automática: busca versões novas no GitHub Releases, baixa em segundo plano
// e instala ao fechar o app (ou na hora, se você clicar em "Reiniciar" no aviso).
function autoUpdate() {
  if (!app.isPackaged) return;
  const { autoUpdater } = require('electron-updater');
  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.on('update-downloaded', info => win?.webContents.send('update', info.version));
  autoUpdater.on('error', () => {});
  autoUpdater.checkForUpdates().catch(() => {});
  setInterval(() => autoUpdater.checkForUpdates().catch(() => {}), 3 * 3600e3);
  ipcMain.on('update:install', () => autoUpdater.quitAndInstall(true, true));
}

app.whenReady().then(() => {
  createWindow();
  autoUpdate();
  globalShortcut.register('Alt+Q', toggle);                       // mostrar/esconder
  globalShortcut.register('Alt+W', () => win?.webContents.send('opacity')); // alternar transparência
  globalShortcut.register('Alt+F', () => { win?.show(); win?.focus(); win?.webContents.send('focus-search'); });
});
app.on('will-quit', () => globalShortcut.unregisterAll());
app.on('window-all-closed', () => app.quit());

ipcMain.handle('data', () => JSON.parse(fs.readFileSync(path.join(__dirname, 'data/app-data.json'), 'utf8')));
// MetaTFT + TFT Academy: atualiza no máximo a cada 3h; se falhar, usa o último cache ou o snapshot embutido.
ipcMain.handle('sites', async (_, forcar) => {
  const cache = path.join(app.getPath('userData'), 'sites-cache.json');
  const snap = path.join(__dirname, 'data/sites-snapshot.json');
  let atual = null;
  try { atual = JSON.parse(fs.readFileSync(cache, 'utf8')); } catch {}
  const idade = atual ? Date.now() - new Date(atual.buscadoEm).getTime() : Infinity;
  if (forcar || idade > 3 * 3600e3 || !atual?.metatft?.itensCampeoes) {
    try {
      const novo = await require('./sites.js').fetchAll(19);
      for (const k of ['metatft', 'academy']) if (novo[k].erro && atual?.[k] && !atual[k].erro) novo[k] = { ...atual[k], aviso: 'Falha ao atualizar: ' + novo[k].erro };
      if (!novo.metatft.erro || !novo.academy.erro) { fs.writeFileSync(cache, JSON.stringify(novo)); atual = novo; }
    } catch {}
  }
  return atual || JSON.parse(fs.readFileSync(snap, 'utf8'));
});
ipcMain.handle('cfg:get', () => { const c = loadCfg(); return { riotId: c.riotId || '', temChave: !!c.apiKey, plataforma: c.plataforma || 'br1' }; });
ipcMain.handle('cfg:set', (_, patch) => { saveCfg({ ...loadCfg(), ...patch }); return true; });
ipcMain.on('win:hide', () => win.hide());
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.on('win:quit', () => app.quit());

// Pós-jogo: suas últimas partidas pela API oficial (chave fica só no seu PC, em config.json).
const REGION = { br1: 'americas', la1: 'americas', la2: 'americas', na1: 'americas', euw1: 'europe', eun1: 'europe', kr: 'asia', jp1: 'asia' };
ipcMain.handle('minhas-partidas', async () => {
  const c = loadCfg();
  if (!c.apiKey || !c.riotId?.includes('#')) throw new Error('Configure Riot ID e chave na aba Ajustes.');
  const reg = REGION[c.plataforma || 'br1'] || 'americas';
  const get = async u => { const r = await fetch(u, { headers: { 'X-Riot-Token': c.apiKey } }); if (!r.ok) throw new Error(`Riot API respondeu ${r.status}${r.status === 401 || r.status === 403 ? ' (chave expirada ou inválida)' : ''}`); return r.json(); };
  const [name, tag] = c.riotId.split('#');
  const acc = await get(`https://${reg}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`);
  const ids = await get(`https://${reg}.api.riotgames.com/tft/match/v1/matches/by-puuid/${acc.puuid}/ids?count=10`);
  const out = [];
  for (const id of ids) {
    const m = await get(`https://${reg}.api.riotgames.com/tft/match/v1/matches/${id}`);
    const me = m.info.participants.find(p => p.puuid === acc.puuid);
    out.push({ id, data: m.info.game_datetime, fila: m.info.queue_id, colocacao: me.placement, nivel: me.level,
      traits: me.traits.filter(t => t.tier_current > 0).map(t => ({ name: t.name, units: t.num_units, style: t.style })),
      units: me.units.map(u => ({ id: u.character_id, star: u.tier, items: u.itemNames || [] })) });
  }
  return out;
});
