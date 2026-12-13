const { app, BrowserWindow, ipcMain, screen, Notification } = require('electron')
const { join } = require('node:path')
const { readFileSync, writeFileSync, renameSync } = require('node:fs')
const { pathToFileURL } = require('node:url')
const page = pathToFileURL(join(__dirname, 'index.html')).href
app.setName('大肥鱼工作手帐')
app.setAppUserModelId('local.dafeiyu.planner')
let windowRef,
  store,
  compactPosition,
  lastExpanded = false
const notifications = new Set()
const saved = () => join(app.getPath('userData'), 'pet-position.json')
function readPosition() {
  try {
    return JSON.parse(readFileSync(saved(), 'utf8'))
  } catch {
    return null
  }
}
function sizeWindow(expanded) {
  if (!windowRef || windowRef.isDestroyed()) return
  const previous = windowRef.getBounds()
  if (expanded && !lastExpanded) compactPosition = { x: previous.x, y: previous.y }
  const anchor = compactPosition || readPosition()
  const valid = anchor && Number.isFinite(anchor.x) && Number.isFinite(anchor.y)
  const area = (
    valid
      ? screen.getDisplayNearestPoint({ x: Math.round(anchor.x + 130), y: Math.round(anchor.y + 160) })
      : screen.getPrimaryDisplay()
  ).workArea
  const width = Math.min(expanded ? 450 : 280, area.width),
    height = Math.min(expanded ? 660 : 376, area.height)
  const pin = (n, l, h) => Math.min(h, Math.max(l, Math.round(n)))
  const x = valid ? anchor.x + (expanded ? 280 - width : 0) : area.x + area.width - width - 24
  const y = valid ? anchor.y + (expanded ? 376 - height : 0) : area.y + area.height - height - 20
  lastExpanded = expanded
  windowRef.setBounds({
    x: pin(x, area.x, area.x + area.width - width),
    y: pin(y, area.y, area.y + area.height - height),
    width,
    height,
  })
}
function savePosition() {
  if (lastExpanded || !windowRef || windowRef.isDestroyed()) return
  const { x, y } = windowRef.getBounds()
  compactPosition = { x, y }
  try {
    writeFileSync(saved() + '.tmp', JSON.stringify({ x, y }))
    renameSync(saved() + '.tmp', saved())
  } catch {}
}
// A separate SQLite file holds an OS-released process lock. This also works on
// Linux desktops where Chromium cannot use Unix sockets for its singleton.
function takeDesktopLock() {
  if (process.platform !== 'linux') return app.requestSingleInstanceLock()
  const { DatabaseSync } = require('node:sqlite')
  const folder = app.getPath('userData')
  require('node:fs').mkdirSync(folder, { recursive: true, mode: 0o700 })
  const lock = new DatabaseSync(join(folder, 'instance.sqlite'))
  try {
    lock.exec('BEGIN EXCLUSIVE')
  } catch (error) {
    lock.close()
    if (error.errcode === 5 || error.errcode === 6) return false
    throw error
  }
  app.once('will-quit', () => lock.close())
  return true
}
if (!takeDesktopLock()) app.quit()
else {
  app.on('second-instance', () => {
    if (windowRef) {
      windowRef.show()
      windowRef.focus()
    }
  })
  app
    .whenReady()
    .then(async () => {
      const { Store } = await import('../host/store.js'),
        { nativeActivity } = await import('../host/bridge.js')
      store = new Store()
      const icon = join(__dirname, '../assets/icon.png')
      if (process.platform === 'darwin') app.dock?.setIcon(icon)
      windowRef = new BrowserWindow({
        icon,
        width: 280,
        height: 376,
        frame: false,
        transparent: true,
        backgroundColor: '#00000000',
        alwaysOnTop: true,
        resizable: false,
        show: false,
        hasShadow: false,
        webPreferences: {
          preload: join(__dirname, 'preload.cjs'),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
          backgroundThrottling: false,
          devTools: false,
        },
      })
      windowRef.setAlwaysOnTop(true, 'floating')
      if (process.platform === 'darwin')
        windowRef.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      compactPosition = readPosition()
      sizeWindow(false)
      windowRef.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
      windowRef.webContents.on('will-navigate', (event, url) => {
        if (url !== page) event.preventDefault()
      })
      const owned = (e) => e.sender === windowRef?.webContents && e.senderFrame?.url === page
      const handle = (name, fn) =>
        ipcMain.handle('fish:' + name, (event, value) => {
          if (!owned(event)) throw Error('窗口身份无效。')
          return fn(value)
        })
      handle('state', async (rev) => {
        const plan = store.get()
        return { ...(await nativeActivity()), draft: null, plan: rev === plan.revision ? null : plan }
      })
      handle('change', (op) => ({ plan: store.change(op) }))
      handle('claim', (key) => ({ won: store.claim(key) }))
      handle('notify-supported', () => Notification.isSupported())
      handle('notify', ({ title, body }) => {
        if (!Notification.isSupported()) return
        const n = new Notification({
          icon,
          title: String(title).slice(0, 180),
          body: String(body).slice(0, 320),
        })
        notifications.add(n)
        n.on('close', () => notifications.delete(n))
        n.on('click', () => {
          windowRef?.show()
          windowRef?.focus()
          notifications.delete(n)
        })
        n.show()
      })
      ipcMain.on('fish:panel', (event, v) => {
        if (owned(event)) sizeWindow(v === true)
      })
      ipcMain.on('fish:quit', (event) => {
        if (owned(event)) app.quit()
      })
      const { startMotion } = await import('./motion.js')
      const motion = startMotion(windowRef, screen, () => lastExpanded, savePosition)
      ipcMain.on('fish:route', (event, value, edge) => {
        if (owned(event) && ['pin', 'free', 'dock', 'preview'].includes(value))
          motion.setRoute(value, ['off', 'brief', 'stay'].includes(edge) ? edge : 'brief')
      })
      ipcMain.on('fish:reveal', (event) => {
        if (owned(event)) motion.reveal()
      })
      windowRef.once('closed', motion.dispose)
      windowRef.on('closed', () => {
        windowRef = null
        app.quit()
      })
      windowRef.once('ready-to-show', () => windowRef.show())
      await windowRef.loadFile(join(__dirname, 'index.html'))
    })
    .catch((e) => {
      require('electron').dialog.showErrorBox('大肥鱼启动失败', e.message)
      app.quit()
    })
  app.on('before-quit', savePosition)
  app.on('will-quit', () => store?.close())
}
