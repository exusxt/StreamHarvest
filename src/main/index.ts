// Electron main-process entry point: app lifecycle, the frameless window and
// the IPC surface that drives the yt-dlp download engine.

import { app, BrowserWindow, clipboard, dialog, ipcMain, nativeImage, Notification, shell } from 'electron'
import { dirname, join, resolve } from 'node:path'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import type { AppStatus, FfmpegCheckResult, Follow, LibrarySnapshot, WebStatus, YtDlpCheckResult } from '../shared/types'
import { extractUrls } from '../shared/urls'
import { translate } from '../shared/i18n'
import { DownloadManager } from './downloads'
import { LibraryService } from './library'
import { WebServer } from './web'
import { registerMediaProtocol, registerMediaScheme } from './media'
import { ackFollow, addFollow, checkAllFollows, checkFollow, listFollows, removeFollow, setOnNewVideos, updateFollow } from './follows'
import { ClipboardMonitor } from './clipboard'
import { TrayController } from './tray'
import { HotkeyController } from './hotkey'
import { checkFfmpegUpdate, downloadFfmpeg, ffmpegPath, ffmpegStatus, ffprobePath, removeFfmpeg } from './ffmpeg'
import { getSettings, loadSettings, setSettings } from './settings'
import { scheduleState } from '../shared/schedule'
import { downloadYtDlp, latestReleaseTag, ytDlpBinaryPath, ytDlpPath, ytDlpStatus, ytDlpVersion } from './ytdlp'
import { checkForUpdates, initUpdater, installUpdate } from './updater'

let mainWindow: BrowserWindow | null = null
let manager: DownloadManager | null = null
let library: LibraryService | null = null
let webServer: WebServer | null = null
let clipboardMonitor: ClipboardMonitor | null = null
let trayController: TrayController | null = null
let hotkeyController: HotkeyController | null = null
let quitting = false

// The embedded player streams library files through this scheme.
registerMediaScheme()

// --- yt-dlp background auto-update ------------------------------------------
// yt-dlp breaks whenever a site changes its extraction logic and upstream
// ships fixes near-daily, so the managed binary is kept fresh automatically:
// check GitHub shortly after launch, then once a day. Newer releases install
// silently while no download runs (Windows locks a running .exe, so updates
// wait for an idle queue). Network failures retry hourly instead of waiting.

const ENGINE_FIRST_CHECK_MS = 45 * 1000
const ENGINE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000
const ENGINE_RETRY_MS = 60 * 60 * 1000

let engineTimer: NodeJS.Timeout | null = null
let engineOpBusy = false

/** Serializes engine binary operations between auto-update and manual IPC. */
function acquireEngineLock(): boolean {
  if (engineOpBusy) return false
  engineOpBusy = true
  return true
}

function releaseEngineLock(): void {
  engineOpBusy = false
}

function scheduleEngineUpdate(delayMs: number): void {
  if (engineTimer) clearTimeout(engineTimer)
  engineTimer = setTimeout(() => {
    engineTimer = null
    void runAutoEngineUpdate()
  }, delayMs)
}

/** Runs one auto-update pass and reschedules itself. */
async function runAutoEngineUpdate(): Promise<void> {
  let nextDelay = ENGINE_CHECK_INTERVAL_MS
  try {
    const s = getSettings()
    const bin = ytDlpPath()
    // No managed binary yet → first-run install stays user-driven.
    if (s.autoUpdateEngine && bin && !(manager?.busy ?? false) && acquireEngineLock()) {
      try {
        const current = await ytDlpVersion(bin)
        const latestRaw = await latestReleaseTag()
        if (!latestRaw) {
          nextDelay = ENGINE_RETRY_MS
        } else {
          const latest = latestRaw.replace(/^v/, '')
          if (current && versionLess(current, latest)) {
            await downloadYtDlp(() => {}, () => {})
            const version = await ytDlpVersion(ytDlpBinaryPath())
            mainWindow?.webContents.send('dl:ytdlpStatus', { present: true, version, busy: false, message: null })
            if (version && s.notifications && Notification.isSupported()) {
              try {
                new Notification({
                  title: 'StreamHarvest',
                  body: translate(s.language, 'engine.ytdlpUpdated', { version }),
                  silent: false
                }).show()
              } catch {
                // notifications are best-effort
              }
            }
          }
        }
      } finally {
        releaseEngineLock()
      }
    }
  } catch {
    // Download/network failure — retry sooner than the next daily tick.
    nextDelay = ENGINE_RETRY_MS
  }
  scheduleEngineUpdate(nextDelay)
}

// Followed channels/playlists are polled on a slower cadence than the engine
// update — a few checks per day is plenty and keeps the network quiet.
const FOLLOW_FIRST_CHECK_MS = 2 * 60 * 1000
const FOLLOW_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000

let followTimer: NodeJS.Timeout | null = null

function scheduleFollowCheck(delayMs: number): void {
  if (followTimer) clearTimeout(followTimer)
  followTimer = setTimeout(() => {
    followTimer = null
    void runFollowChecks()
  }, delayMs)
}

/** Checks every follow (skipping while a download is active) and reschedules. */
async function runFollowChecks(): Promise<void> {
  try {
    if (ytDlpPath() && !(manager?.busy ?? false)) {
      await checkAllFollows()
      broadcastFollows(await listFollows())
    }
  } catch {
    // best-effort — a failed pass retries on the next interval
  }
  scheduleFollowCheck(FOLLOW_CHECK_INTERVAL_MS)
}

function broadcastFollows(list: Follow[]): void {
  mainWindow?.webContents.send('follows:updated', list)
}

function librarySnapshot(): LibrarySnapshot {
  return library?.snapshot() ?? { items: [], count: 0, totalBytes: 0, missingIds: [] }
}

function broadcastLibrary(): void {
  mainWindow?.webContents.send('library:updated', librarySnapshot())
  webServer?.broadcast()
}

function registerIpc(): void {
  // App basics.
  ipcMain.handle('app:getVersion', () => app.getVersion())
  ipcMain.handle('app:reveal', (_e, path: string) => {
    if (!path) return
    const real = resolveOnDisk(path, getSettings().downloadsDir)
    if (real) {
      void shell.showItemInFolder(real)
    } else {
      try {
        void shell.openPath(dirname(path))
      } catch {
        // best-effort
      }
    }
  })
  ipcMain.handle('app:openDownloadsFolder', async () => {
    const dir = getSettings().downloadsDir
    try {
      await shell.openPath(dir)
    } catch {
      // best-effort
    }
  })
  ipcMain.handle('app:copyText', (_e, text: string) => {
    clipboard.writeText(String(text ?? ''))
  })

  // Media library (0.9.0).
  ipcMain.handle('library:get', () => librarySnapshot())
  ipcMain.handle('library:tracks', (_e, id: string) => library?.tracksOf(String(id)) ?? [])
  ipcMain.handle('library:remove', async (_e, ids: string[] | string) => {
    const list = Array.isArray(ids) ? ids.map(String) : [String(ids)]
    await library?.remove(list)
    broadcastLibrary()
    return librarySnapshot()
  })
  ipcMain.handle('library:removeMissing', async () => {
    await library?.removeMissing()
    broadcastLibrary()
    return librarySnapshot()
  })
  ipcMain.handle('library:deleteFile', async (_e, id: string) => {
    await library?.deleteFile(String(id))
    broadcastLibrary()
    return librarySnapshot()
  })
  ipcMain.handle('library:open', async (_e, id: string) => {
    const path = library?.fileOf(String(id))
    if (path) await shell.openPath(path)
  })
  ipcMain.handle('library:reveal', (_e, id: string) => {
    const path = library?.fileOf(String(id))
    if (path) shell.showItemInFolder(path)
  })

  // Combined engine + settings status for the renderer shell.
  ipcMain.handle('dl:getStatus', async (): Promise<AppStatus> => {
    const [yd, ffmpeg] = await Promise.all([ytDlpStatus(), ffmpegStatus()])
    return {
      ytDlp: yd,
      ffmpeg,
      downloadsDir: getSettings().downloadsDir,
      pythonStatus: null,
      platform: process.platform,
      schedule: scheduleState(getSettings(), new Date())
    }
  })

  // Download flow.
  ipcMain.handle('dl:fetchMetadata', (_e, url: string) => {
    const u = String(url ?? '')
    clipboardMonitor?.consume(u)
    return manager?.fetchMetadata(u)
  })
  ipcMain.handle('dl:start', (_e, params) => {
    clipboardMonitor?.consume(String((params as { url?: string } | undefined)?.url ?? ''))
    return manager?.start(params ?? {})
  })
  ipcMain.handle('dl:pause', (_e, id: string) => manager?.pause(String(id)))
  ipcMain.handle('dl:resume', (_e, id: string) => manager?.resume(String(id)))
  ipcMain.handle('dl:cancel', (_e, id: string) => manager?.cancel(String(id)))
  ipcMain.handle('dl:list', () => manager?.list() ?? [])
  ipcMain.handle('dl:clearHistory', () => manager?.clearHistory())
  ipcMain.handle('dl:move', (_e, id: string, direction: -1 | 1) => manager?.move(String(id), direction === -1 ? -1 : 1) ?? [])
  ipcMain.handle('dl:addUrls', (_e, urls: string[]) => {
    const clean = Array.isArray(urls) ? (urls as unknown[]).filter((u): u is string => typeof u === 'string' && !!u.trim()) : []
    const preset = getSettings().audioOnly ? 'audio-mp3' : getSettings().defaultFormat
    return manager?.startMany(clean, preset) ?? []
  })
  ipcMain.handle('dl:chooseUrlFile', async (): Promise<string[]> => {
    const lang = getSettings().language
    const options: Electron.OpenDialogOptions = {
      title: translate(lang, 'dialog.importUrls'),
      properties: ['openFile'],
      filters: [{ name: translate(lang, 'dialog.textFiles'), extensions: ['txt', 'text'] }]
    }
    const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return []
    try {
      const content = await readFile(result.filePaths[0], 'utf-8')
      return extractUrls(content)
    } catch {
      return []
    }
  })

  // Followed channels/playlists.
  ipcMain.handle('follows:list', () => listFollows())
  ipcMain.handle('follows:add', async (_e, url: string) => {
    const preset = getSettings().audioOnly ? 'audio-mp3' : getSettings().defaultFormat
    const res = await addFollow(String(url ?? ''), preset)
    if (res.ok) broadcastFollows(await listFollows())
    return res
  })
  ipcMain.handle('follows:remove', async (_e, id: string) => {
    const list = await removeFollow(String(id))
    broadcastFollows(list)
    return list
  })
  ipcMain.handle('follows:update', async (_e, id: string, patch: { autoDownload?: boolean; presetId?: string }) => {
    const list = await updateFollow(String(id), patch ?? {})
    broadcastFollows(list)
    return list
  })
  ipcMain.handle('follows:ack', async (_e, id: string) => {
    const list = await ackFollow(String(id))
    broadcastFollows(list)
    return list
  })
  ipcMain.handle('follows:check', async (_e, id: string) => {
    const res = await checkFollow(String(id))
    broadcastFollows(await listFollows())
    return res
  })

  // Clipboard monitoring.
  ipcMain.handle('clipboard:consume', (_e, url: string) => clipboardMonitor?.consume(String(url ?? '')))
  // Settings.
  ipcMain.handle('settings:get', () => getSettings())
  ipcMain.handle('settings:set', async (_e, patch) => {
    const next = await setSettings(patch ?? {})
    trayController?.sync()
    hotkeyController?.sync()
    manager?.wake()
    return next
  })
  ipcMain.handle('settings:chooseDownloadsDir', async (): Promise<string | null> => {
    const lang = getSettings().language
    const options: Electron.OpenDialogOptions = {
      title: translate(lang, 'dialog.chooseFolder'),
      buttonLabel: translate(lang, 'dialog.useFolder'),
      properties: ['openDirectory', 'createDirectory']
    }
    const result = mainWindow ? await dialog.showOpenDialog(mainWindow, options) : await dialog.showOpenDialog(options)
    if (result.canceled || result.filePaths.length === 0) return null
    return result.filePaths[0]
  })

  // Opt-in web interface (0.10.0). The server reconciles itself with settings
  // after every change; the desktop UI polls/reads status through these.
  ipcMain.handle('web:getStatus', (): WebStatus => webServer?.status() ?? {
    enabled: getSettings().webEnabled,
    running: false,
    port: getSettings().webPort,
    bind: getSettings().webBind,
    token: getSettings().webToken,
    urls: [],
    error: null
  })
  ipcMain.handle('web:apply', async (_e, patch: { enabled?: boolean; port?: number; bind?: 'localhost' | 'lan' }): Promise<WebStatus> => {
    const next = await setSettings({
      ...(patch?.enabled !== undefined ? { webEnabled: patch.enabled } : {}),
      ...(patch?.port !== undefined ? { webPort: patch.port } : {}),
      ...(patch?.bind !== undefined ? { webBind: patch.bind } : {})
    })
    webServer?.apply()
    trayController?.sync()
    hotkeyController?.sync()
    manager?.wake()
    return webServer?.status() ?? {
      enabled: next.webEnabled,
      running: false,
      port: next.webPort,
      bind: next.webBind,
      token: next.webToken,
      urls: [],
      error: null
    }
  })
  ipcMain.handle('web:regenerateToken', async (): Promise<WebStatus> => {
    const token = webServer?.rotateToken() ?? getSettings().webToken
    await setSettings({ webToken: token })
    return webServer?.status() ?? {
      enabled: getSettings().webEnabled,
      running: false,
      port: getSettings().webPort,
      bind: getSettings().webBind,
      token,
      urls: [],
      error: null
    }
  })
  ipcMain.handle('web:openBrowser', () => {
    const status = webServer?.status()
    const url = status?.urls[0]
    if (url) void shell.openExternal(url)
  })

  // yt-dlp binary management. Install/update stream progress + status to the
  // renderer and refresh the status snapshot when done.
  ipcMain.handle('ytdlp:install', async () => {
    if (!acquireEngineLock()) return { ok: false, message: translate(getSettings().language, 'engine.busy'), version: null }
    const send = (channel: string, payload: unknown): void => {
      mainWindow?.webContents.send(channel, payload)
    }
    try {
      const bin = await downloadYtDlp(
        (p) => send('ytdlp:progress', p),
        (msg) => send('dl:ytdlpStatus', { present: false, version: null, busy: true, message: msg })
      )
      const version = await ytDlpVersion(bin)
      send('dl:ytdlpStatus', { present: true, version, busy: false, message: null })
      const lang = getSettings().language
      const message = version ? translate(lang, 'engine.ytdlpInstalled', { version }) : translate(lang, 'engine.ytdlpInstalledPlain')
      return { ok: true, message, version }
    } catch (e) {
      send('dl:ytdlpStatus', { present: ytDlpPath() !== null, version: null, busy: false, message: e instanceof Error ? e.message : String(e) })
      return { ok: false, message: e instanceof Error ? e.message : String(e), version: null }
    } finally {
      releaseEngineLock()
    }
  })

  ipcMain.handle('ytdlp:update', async () => {
    if (!acquireEngineLock()) return { ok: false, message: translate(getSettings().language, 'engine.busy'), version: null }
    const send = (channel: string, payload: unknown): void => {
      mainWindow?.webContents.send(channel, payload)
    }
    try {
      const bin = await downloadYtDlp(
        (p) => send('ytdlp:progress', p),
        (msg) => send('dl:ytdlpStatus', { present: ytDlpPath() !== null, version: null, busy: true, message: msg })
      )
      const version = await ytDlpVersion(bin)
      send('dl:ytdlpStatus', { present: true, version, busy: false, message: null })
      const lang = getSettings().language
      const message = version ? translate(lang, 'engine.ytdlpUpdated', { version }) : translate(lang, 'engine.ytdlpUpdatedPlain')
      return { ok: true, message, version }
    } catch (e) {
      send('dl:ytdlpStatus', { present: ytDlpPath() !== null, version: null, busy: false, message: e instanceof Error ? e.message : String(e) })
      return { ok: false, message: e instanceof Error ? e.message : String(e), version: null }
    } finally {
      releaseEngineLock()
    }
  })

  ipcMain.handle('ytdlp:checkUpdate', async (): Promise<YtDlpCheckResult> => {
    const bin = ytDlpPath()
    if (!bin) return { current: null, latest: null, upToDate: false, error: 'yt-dlp is not installed.' }
    const [current, latest] = await Promise.all([ytDlpVersion(bin), latestReleaseTag()])
    if (!latest) return { current, latest: null, upToDate: false, error: 'Could not reach the GitHub release feed.' }
    const normalized = latest.replace(/^v/, '')
    const upToDate = current === normalized || !versionLess(current, normalized)
    return { current, latest: normalized, upToDate, error: null }
  })

  // ffmpeg binary management (managed copy under userData\ffmpeg). Streaming
  // events use ffmpeg:progress and dl:ffmpegStatus, mirroring the yt-dlp flow.
  const sendFfmpegOp = (channel: string, payload: unknown): void => {
    mainWindow?.webContents.send(channel, payload)
  }

  const runFfmpegInstall = async (): Promise<{ ok: boolean; message: string; version: string | null }> => {
    try {
      await downloadFfmpeg(
        (p) => sendFfmpegOp('ffmpeg:progress', p),
        (msg) => sendFfmpegOp('dl:ffmpegStatus', { present: false, version: null, source: null, busy: true, message: msg })
      )
      const status = await ffmpegStatus()
      sendFfmpegOp('dl:ffmpegStatus', { ...status, busy: false, message: null })
      const lang = getSettings().language
      const message = status.version ? translate(lang, 'engine.ffmpegInstalled', { version: status.version }) : translate(lang, 'engine.ffmpegInstalledPlain')
      return { ok: true, message, version: status.version }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      sendFfmpegOp('dl:ffmpegStatus', { present: ffmpegPath() !== null, version: null, source: null, busy: false, message: msg })
      return { ok: false, message: msg, version: null }
    }
  }

  ipcMain.handle('ffmpeg:install', async () => runFfmpegInstall())

  ipcMain.handle('ffmpeg:update', async () => {
    const res = await runFfmpegInstall()
    return res.ok ? { ...res, message: `ffmpeg updated to ${res.version ?? ''}`.trim() } : res
  })

  ipcMain.handle('ffmpeg:remove', async (): Promise<{ ok: boolean; message: string; version: string | null }> => {
    try {
      await removeFfmpeg()
      const status = await ffmpegStatus()
      sendFfmpegOp('dl:ffmpegStatus', { ...status, busy: false, message: null })
      const lang = getSettings().language
      const message = status.present ? translate(lang, 'engine.ffmpegRemovedSystem') : translate(lang, 'engine.ffmpegRemoved')
      return { ok: true, message, version: status.version }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e)
      return { ok: false, message: msg, version: null }
    }
  })

  ipcMain.handle('ffmpeg:checkUpdate', async (): Promise<FfmpegCheckResult> => checkFfmpegUpdate())

  // App auto-updates (electron-updater for installers, portable self-update).
  ipcMain.handle('updates:check', () => checkForUpdates())
  ipcMain.handle('updates:install', () => installUpdate())

  // Frameless-window controls.
  ipcMain.handle('win:minimize', () => mainWindow?.minimize())
  ipcMain.handle('win:toggleMaximize', () => {
    if (!mainWindow) return false
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
    return mainWindow.isMaximized()
  })
  ipcMain.handle('win:isMaximized', () => mainWindow?.isMaximized() ?? false)
  ipcMain.handle('win:close', () => mainWindow?.close())
}

/**
 * Window icon. On Windows the packaged executable already carries the right
 * icon; handing Electron an `icon` option that resolves inside the asar can
 * make the taskbar fall back to the default Electron logo, so leave it
 * undefined there (documented: Windows then uses the executable's icon).
 * Everywhere else the icon is loaded directly and dropped if it fails.
 */
function windowIcon(): Electron.NativeImage | undefined {
  if (process.platform === 'win32' && app.isPackaged) return undefined
  const name = process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  const img = nativeImage.createFromPath(join(app.getAppPath(), 'resources', name))
  return img.isEmpty() ? undefined : img
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 820,
    minWidth: 940,
    minHeight: 620,
    title: 'StreamHarvest',
    icon: windowIcon(),
    backgroundColor: '#0b1020',
    frame: false,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  mainWindow.once('ready-to-show', () => mainWindow?.show())
  mainWindow.webContents.once('did-finish-load', () => {
    if (pendingProtocolUrl) {
      mainWindow?.webContents.send('protocol:url', pendingProtocolUrl)
      pendingProtocolUrl = null
    }
  })
  mainWindow.on('maximize', () => mainWindow?.webContents.send('win:maximized', true))
  mainWindow.on('unmaximize', () => mainWindow?.webContents.send('win:maximized', false))

  // Tray mode: hide to the tray instead of closing, so downloads keep running.
  mainWindow.on('close', (e) => {
    if (getSettings().minimizeToTray && !quitting) {
      e.preventDefault()
      mainWindow?.hide()
    }
  })
  mainWindow.on('minimize', () => {
    if (getSettings().minimizeToTray && !quitting) {
      mainWindow?.hide()
    }
  })
  // Tray lifecycle: the tray icon exists only while the window is hidden.
  mainWindow.on('hide', () => {
    if (!quitting) trayController?.onWindowHidden()
  })
  mainWindow.on('show', () => trayController?.onWindowShown())
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

/**
 * Extracts the target download URL from a `streamharvest://` protocol link.
 * Expected shape: `streamharvest://open?url=<encodeURIComponent(https://…)>`.
 */
function protocolTarget(arg: string): string {
  try {
    const u = new URL(arg)
    if (u.protocol !== 'streamharvest:') return ''
    return u.searchParams.get('url') ?? ''
  } catch {
    return ''
  }
}

/** Finds a `streamharvest://` link among the OS-provided argv (Windows). */
function parseProtocolFromArgv(argv: string[]): string {
  const arg = argv.find((a) => a.startsWith('streamharvest://'))
  return arg ? protocolTarget(arg) : ''
}

/** URL received over the protocol that is waiting for the window to load. */
let pendingProtocolUrl: string | null = null

/**
 * Registers StreamHarvest as the handler for `streamharvest://` links so the
 * browser (or any app) can send a download straight to the queue. In dev the
 * electron binary needs the app path as the first argv element.
 */
function registerProtocolClient(): void {
  try {
    if (process.defaultApp) {
      if (process.argv.length >= 2) {
        app.setAsDefaultProtocolClient('streamharvest', process.execPath, [resolve(process.argv[1])])
      }
    } else {
      app.setAsDefaultProtocolClient('streamharvest')
    }
  } catch {
    // best-effort; packaged installers register the scheme via electron-builder
  }
}

/** Focuses the main window and forwards a protocol link to the renderer. */
function handleProtocolLink(target: string): void {
  const win = mainWindow
  if (win) {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
    // Windows quirk: after hide()/show() the compositor can skip repainting a
    // frameless window, leaving only the background color. Force a repaint.
    if (process.platform === 'win32') win.webContents.invalidate()
  }
  if (!target) return
  if (win && win.webContents.isLoading()) pendingProtocolUrl = target
  else win?.webContents.send('protocol:url', target)
}

// Single instance: a second launch (e.g. clicking a streamharvest:// link while
// the app is open) must focus the running window instead of starting a copy.
const gotLock = app.requestSingleInstanceLock()
if (!gotLock) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    handleProtocolLink(parseProtocolFromArgv(argv))
  })
  app.on('open-url', (e, url) => {
    e.preventDefault()
    handleProtocolLink(protocolTarget(url))
  })
}

app.whenReady().then(async () => {
  // Windows taskbar groups windows by AppUserModelId; setting it explicitly
  // also fixes the "black icon in taskbar" issue with packaged apps.
  if (process.platform === 'win32') app.setAppUserModelId('com.streamharvest.app')
  await loadSettings()
  registerProtocolClient()
  pendingProtocolUrl = parseProtocolFromArgv(process.argv)
  library = new LibraryService(getSettings)
  await library.init()
  registerMediaProtocol(() => library)
  manager = new DownloadManager(getSettings, (job) => {
    mainWindow?.webContents.send('dl:job', job)
    webServer?.broadcast()
    if (job.status === 'completed') {
      void library?.addFromJob(job).then(() => broadcastLibrary())
    }
  })
  await manager.init()
  webServer = new WebServer(getSettings, () => manager, () => library)
  webServer.apply()
  clipboardMonitor = new ClipboardMonitor(getSettings, (url) => {
    mainWindow?.webContents.send('clipboard:url', url)
  })
  clipboardMonitor.start()
  trayController = new TrayController(getSettings, () => mainWindow, () => {
    quitting = true
    app.quit()
  })
  trayController.sync()
  hotkeyController = new HotkeyController(getSettings, () => mainWindow)
  hotkeyController.sync()
  registerIpc()
  createWindow()
  initUpdater(mainWindow!)
  // Keep the yt-dlp engine fresh: first background check shortly after launch.
  scheduleEngineUpdate(ENGINE_FIRST_CHECK_MS)

  // New videos from followed channels/playlists: queue them (or notify) and
  // push the refreshed list to the renderer.
  setOnNewVideos(async (follow, videos) => {
    const s = getSettings()
    if (follow.autoDownload) {
      for (const v of videos) {
        manager?.start({ url: v.url, presetId: follow.presetId, title: v.title, thumbnail: v.thumbnail })
      }
    }
    if (s.notifications && Notification.isSupported()) {
      try {
        const one = videos.length === 1
        new Notification({
          title: translate(s.language, follow.autoDownload ? 'follows.notifyQueued' : 'follows.notifyFound'),
          body: translate(
            s.language,
            follow.autoDownload ? (one ? 'follows.queuedOne' : 'follows.queuedMany') : one ? 'follows.foundOne' : 'follows.foundMany',
            { count: videos.length, title: follow.title }
          ),
          silent: false
        }).show()
      } catch {
        // notifications are best-effort
      }
    }
    broadcastFollows(await listFollows())
  })
  scheduleFollowCheck(FOLLOW_FIRST_CHECK_MS)
  // Self-heal older installs that only extracted ffmpeg but no ffprobe —
  // yt-dlp's postprocessing requires both next to each other.
  setTimeout(() => {
    if (!ffmpegPath() || ffprobePath()) return
    void downloadFfmpeg(() => {}, () => {}).catch(() => {})
  }, 8000)
  // Check for app updates on startup (packaged only), after the window settles.
  if (app.isPackaged) {
    setTimeout(() => checkForUpdates(), 3000)
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('before-quit', () => {
  quitting = true
  manager?.dispose()
  hotkeyController?.unregister()
  trayController?.destroy()
  void webServer?.dispose()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && !getSettings().minimizeToTray) app.quit()
})

/**
 * Returns an existing path for a recorded file. The recorded path may be
 * stale (yt-dlp reports a name that differs from the file it wrote, e.g.
 * Windows-invalid title characters), so fall back to scanning the downloads
 * folder for the video id embedded in the template name.
 */
function resolveOnDisk(p: string, downloadsDir: string): string | null {
  if (existsSync(p)) return p
  try {
    const id = p.match(/\[([A-Za-z0-9_-]{6,24})\](?:\.part)?\.[^.]+$/)?.[1]
    if (id && downloadsDir) {
      let best: { name: string; mtime: number } | null = null
      for (const name of walkFilesSync(downloadsDir, (n) => n.includes(`[${id}]`) && !n.endsWith('.part'))) {
        let st
        try {
          st = statSync(name)
        } catch {
          continue
        }
        if (!best || st.mtimeMs > best.mtime) best = { name, mtime: st.mtimeMs }
      }
      if (best) return best.name
    }
  } catch {
    // ignore read errors — fall through
  }
  return null
}

/** Recursively collects file paths matching a predicate under a directory. */
function walkFilesSync(dir: string, match: (name: string) => boolean, depth = 0): string[] {
  if (depth > 6) return []
  const out: string[] = []
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch {
    return out
  }
  for (const e of entries) {
    if (e.isDirectory()) {
      out.push(...walkFilesSync(join(dir, e.name), match, depth + 1))
    } else if (e.isFile() && match(e.name)) {
      out.push(join(dir, e.name))
    }
  }
  return out
}

/** True when version a is strictly older than b (numeric segment compare). */
function versionLess(a: string | null, b: string): boolean {
  if (!a) return true
  const pa = a.split('.').map((s) => parseInt(s, 10) || 0)
  const pb = b.split('.').map((s) => parseInt(s, 10) || 0)
  const len = Math.max(pa.length, pb.length)
  for (let i = 0; i < len; i++) {
    const x = pa[i] ?? 0
    const y = pb[i] ?? 0
    if (x !== y) return x < y
  }
  return false
}


