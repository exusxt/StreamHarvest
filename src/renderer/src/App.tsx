/**
 * Renderer entry component: the top-level app shell. Applies the active theme,
 * shows the gallery background for glass themes, and routes between the
 * feature screens behind the frameless title bar and sidebar.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Download, ListChecks, RefreshCw, Shuffle, X } from 'lucide-react'
import type { AppSettings, AppStatus, BinaryProgress, DownloadJob, LibrarySnapshot, UpdateState, VideoMetadata } from '../../shared/types'
import { QUALITY_PRESETS } from '../../shared/types'
import { buildPlaylistItems } from '../../shared/playlist'
import { extractUrls, isExplicitPlaylistUrl } from '../../shared/urls'
import { applyTheme, formatDuration, isGalleryTheme, THEMES, type ThemeId } from './lib'
import { BACKGROUNDS } from './backgrounds'
import { TitleBar } from './components/TitleBar'
import { Header } from './components/Header'
import { Sidebar, type ScreenId } from './components/Sidebar'
import { Badge, Button, Panel, ProgressBar, Select, Spinner } from './components/ui'
import { UpdateToast } from './components/UpdateToast'
import { Onboarding } from './components/Onboarding'
import { I18nProvider, useT } from './i18n'
import { isRtlLanguage, languageLocale } from '../../shared/i18n'
import { HomeScreen } from './screens/HomeScreen'
import { LibraryScreen } from './screens/LibraryScreen'
import { FollowsScreen } from './screens/FollowsScreen'
import { SettingsScreen } from './screens/SettingsScreen'

const THEME_KEY = 'streamharvest-theme'

interface ClipItem {
  id: string
  url: string
  meta: VideoMetadata | null
  quality: string
  busy: boolean
  done: boolean
  error: string | null
  selected: Set<number>
  expanded: boolean
}

function loadTheme(): ThemeId {
  const saved = window.localStorage.getItem(THEME_KEY)
  return saved && saved in THEMES ? (saved as ThemeId) : 'gallery'
}

export default function App(): React.JSX.Element {
  const t = useT()
  const [theme, setTheme] = useState<ThemeId>(loadTheme)
  const [version, setVersion] = useState('')
  const [maximized, setMaximized] = useState(false)
  const [screen, setScreen] = useState<ScreenId>('home')
  const [status, setStatus] = useState<AppStatus | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [galleryBg, setGalleryBg] = useState<string | null>(null)
  const [jobs, setJobs] = useState<DownloadJob[]>([])
  const [library, setLibrary] = useState<LibrarySnapshot | null>(null)
  const [installing, setInstalling] = useState(false)
  const [installProgress, setInstallProgress] = useState<BinaryProgress | null>(null)
  const [installError, setInstallError] = useState<string | null>(null)
  const [ytDlpDenied, setYtDlpDenied] = useState(false)
  const [ffmpegBusy, setFfmpegBusy] = useState(false)
  const [ffmpegProgress, setFfmpegProgress] = useState<BinaryProgress | null>(null)
  const [ffmpegError, setFfmpegError] = useState<string | null>(null)
  const [ffmpegBannerDismissed, setFfmpegBannerDismissed] = useState(false)
  const [update, setUpdate] = useState<UpdateState | null>(null)
  const [clips, setClips] = useState<ClipItem[]>([])
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  // Load persisted settings once and keep them in sync with SettingsScreen,
  // which dispatches a custom event after every update.
  const [appSettings, setAppSettings] = useState<AppSettings | null>(null)
  const [hotUrl, setHotUrl] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    void window.api.getSettings().then((s) => {
      if (mounted) setAppSettings(s)
    })
    const onChanged = (e: Event): void => {
      const detail = (e as CustomEvent<AppSettings>).detail
      if (detail) setAppSettings(detail)
    }
    window.addEventListener('streamharvest:settings-changed', onChanged)
    return () => {
      mounted = false
      window.removeEventListener('streamharvest:settings-changed', onChanged)
    }
  }, [])

  // Global hotkey: bring the window forward with the copied link queued.
  useEffect(() => {
    const off = window.api.onHotkeyOpen((url) => {
      setScreen('home')
      setHotUrl(url)
    })
    return off
  }, [])

  // streamharvest:// protocol links (browser/OS "Open with StreamHarvest").
  useEffect(() => {
    const off = window.api.onProtocolUrl((url) => {
      setScreen('home')
      setHotUrl(url)
    })
    return off
  }, [])

  const onboarded = appSettings?.onboarded ?? true
  const completeOnboarding = (): void => {
    void window.api.setSettings({ onboarded: true })
    setAppSettings((prev) => (prev ? { ...prev, onboarded: true } : prev))
  }

  const refreshStatus = useCallback(async (): Promise<void> => {
    setRefreshing(true)
    try {
      setStatus(await window.api.getStatus())
    } catch {
      setStatus(null)
    } finally {
      setRefreshing(false)
    }
  }, [])

  useEffect(() => {
    void refreshStatus()
    window.api.getVersion().then(setVersion).catch(() => undefined)
    window.api.windowIsMaximized().then(setMaximized).catch(() => undefined)
    window.api.listDownloads().then(setJobs).catch(() => undefined)
    window.api.getLibrary().then(setLibrary).catch(() => undefined)
    const offMax = window.api.onWindowMaximized(setMaximized)
    return offMax
  }, [refreshStatus])

  // Keep the schedule indicator in sync while a download/speed window is on.
  useEffect(() => {
    if (!status?.schedule?.downloadWindowEnabled && !status?.schedule?.speedWindowEnabled) return
    const id = setInterval(() => void refreshStatus(), 30 * 1000)
    return () => clearInterval(id)
  }, [status?.schedule?.downloadWindowEnabled, status?.schedule?.speedWindowEnabled, refreshStatus])

  useEffect(() => {
    const offJob = window.api.onJobUpdate((job) => {
      setJobs((prev) => {
        const idx = prev.findIndex((j) => j.id === job.id)
        if (idx === -1) return [job, ...prev]
        const next = [...prev]
        next[idx] = job
        return next
      })
    })
    const offYt = window.api.onYtDlpStatus((yd) => {
      setStatus((prev) => (prev ? { ...prev, ytDlp: yd } : prev))
    })
    const offProgress = window.api.onBinaryProgress(setInstallProgress)
    const offFfmpegStatus = window.api.onFfmpegStatus((ff) => {
      setStatus((prev) => (prev ? { ...prev, ffmpeg: ff } : prev))
    })
    const offFfmpegProgress = window.api.onFfmpegProgress(setFfmpegProgress)
    const offUpdate = window.api.onUpdateEvent(setUpdate)
    const offLibrary = window.api.onLibraryUpdated(setLibrary)
    const offClip = window.api.onClipboardUrl((url) => {
      setClips((prev) => {
        if (prev.some((c) => c.url === url)) return prev
        const item: ClipItem = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url,
          meta: null,
          quality: 'preset:best',
          busy: true,
          done: false,
          error: null,
          selected: new Set(),
          expanded: false
        }
        window.api
          .getSettings()
          .then((s) => updateClip(item.id, { quality: s.audioOnly ? 'preset:audio-mp3' : `preset:${s.defaultFormat ?? 'best'}` }))
          .catch(() => undefined)
        window.api
          .fetchMetadata(url)
          .then((meta) =>
            updateClip(item.id, {
              meta,
              busy: false,
              selected: meta.playlist && meta.entries ? new Set(meta.entries.map((_, i) => i + 1)) : new Set()
            })
          )
          .catch(() => updateClip(item.id, { meta: null, busy: false }))
        return [...prev, item]
      })
    })
    return () => {
      offJob()
      offYt()
      offProgress()
      offFfmpegStatus()
      offFfmpegProgress()
      offUpdate()
      offLibrary()
      offClip()
    }
  }, [])

  useEffect(() => {
    if (update?.state !== 'not-available') return
    const timer = setTimeout(() => setUpdate(null), 5000)
    return () => clearTimeout(timer)
  }, [update])

  useEffect(() => {
    applyTheme(theme)
    window.localStorage.setItem(THEME_KEY, theme)
  }, [theme])

  useEffect(() => {
    if (!isGalleryTheme(theme)) {
      setGalleryBg(null)
      return
    }
    setGalleryBg(BACKGROUNDS.length > 0 ? BACKGROUNDS[Math.floor(Math.random() * BACKGROUNDS.length)] : null)
  }, [theme])

  const shuffleBg = (): void => {
    setGalleryBg((prev) => {
      if (BACKGROUNDS.length === 0) return prev
      if (BACKGROUNDS.length === 1) return BACKGROUNDS[0]
      let next = prev
      while (next === prev) {
        next = BACKGROUNDS[Math.floor(Math.random() * BACKGROUNDS.length)]
      }
      return next
    })
  }

  const ytDlpMissing = status ? !status.ytDlp.present && !status.ytDlp.busy : false
  const showInstallModal = ytDlpMissing && !ytDlpDenied

  const installYtDlp = async (): Promise<void> => {
    setInstalling(true)
    setInstallError(null)
    try {
      const res = await window.api.installYtDlp()
      if (!res.ok) setInstallError(res.message)
      await refreshStatus()
    } catch (e) {
      setInstallError(e instanceof Error ? e.message : String(e))
    } finally {
      setInstalling(false)
      setInstallProgress(null)
    }
  }

  const updateYtDlp = async (): Promise<void> => {
    setInstalling(true)
    setInstallError(null)
    try {
      const res = await window.api.updateYtDlp()
      if (!res.ok) setInstallError(res.message)
      await refreshStatus()
    } catch (e) {
      setInstallError(e instanceof Error ? e.message : String(e))
    } finally {
      setInstalling(false)
      setInstallProgress(null)
    }
  }

  const installFfmpeg = async (): Promise<void> => {
    setFfmpegBusy(true)
    setFfmpegError(null)
    setFfmpegBannerDismissed(false)
    try {
      const res = await window.api.installFfmpeg()
      if (!res.ok) setFfmpegError(res.message)
      await refreshStatus()
    } catch (e) {
      setFfmpegError(e instanceof Error ? e.message : String(e))
    } finally {
      setFfmpegBusy(false)
      setFfmpegProgress(null)
    }
  }

  const updateFfmpeg = async (): Promise<void> => {
    setFfmpegBusy(true)
    setFfmpegError(null)
    try {
      const res = await window.api.updateFfmpeg()
      if (!res.ok) setFfmpegError(res.message)
      await refreshStatus()
    } catch (e) {
      setFfmpegError(e instanceof Error ? e.message : String(e))
    } finally {
      setFfmpegBusy(false)
      setFfmpegProgress(null)
    }
  }

  const removeFfmpeg = async (): Promise<void> => {
    setFfmpegBusy(true)
    setFfmpegError(null)
    try {
      const res = await window.api.removeFfmpeg()
      if (!res.ok) setFfmpegError(res.message)
      await refreshStatus()
    } catch (e) {
      setFfmpegError(e instanceof Error ? e.message : String(e))
    } finally {
      setFfmpegBusy(false)
      setFfmpegProgress(null)
    }
  }

  const activeCount = jobs.filter((j) => j.status === 'downloading' || j.status === 'queued').length
  const isMac = status?.platform === 'darwin'

  const updateClip = (id: string, patch: Partial<ClipItem>): void => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)))
  }

  const abortClip = (item: ClipItem): void => {
    void window.api.consumeClipboardUrl(item.url)
    setClips((prev) => prev.filter((c) => c.id !== item.id))
  }

  const clearClips = (): void => {
    for (const c of clips) void window.api.consumeClipboardUrl(c.url)
    setClips([])
  }

  const toggleClipEntry = (item: ClipItem, index: number): void => {
    updateClip(item.id, {
      selected: new Set(
        (() => {
          const next = new Set(item.selected)
          if (next.has(index)) next.delete(index)
          else next.add(index)
          return next
        })()
      )
    })
  }

  const selectAllClip = (item: ClipItem): void => {
    if (!item.meta?.entries) return
    updateClip(item.id, { selected: new Set(item.meta.entries.map((_, i) => i + 1)) })
  }

  const selectNoneClip = (item: ClipItem): void => updateClip(item.id, { selected: new Set() })

  const downloadClip = async (item: ClipItem): Promise<void> => {
    if (item.busy || item.done) return
    let presetId = 'best'
    let formatId: string | undefined
    if (item.quality.startsWith('format:')) {
      formatId = item.quality.slice('format:'.length)
      presetId = ''
    } else if (item.quality.startsWith('preset:')) {
      presetId = item.quality.slice('preset:'.length)
    }
    const meta = item.meta && !item.meta.error ? item.meta : null
    if (meta?.playlist && meta.entries && item.selected.size === 0) {
      updateClip(item.id, { error: 'Select at least one video to download.' })
      return
    }
    const allSelected = meta?.entries ? item.selected.size === meta.entries.length : true
    const playlistItems = meta?.playlist && meta.entries && !allSelected ? buildPlaylistItems(item.selected) : undefined
    updateClip(item.id, { busy: true, error: null })
    try {
      const res = await window.api.startDownload({
        url: item.url,
        presetId,
        formatId,
        title: meta?.title || item.url,
        thumbnail: meta?.thumbnail ?? null,
        site: meta?.extractor ?? null,
        duration: meta?.duration ?? null,
        playlist: meta ? meta.playlist : isExplicitPlaylistUrl(item.url),
        playlistItems
      })
      if (!res.ok) {
        updateClip(item.id, { busy: false, error: res.error ?? 'Could not start the download.' })
        return
      }
      if (res.job) setJobs((prev) => (prev.some((j) => j.id === res.job!.id) ? prev : [res.job!, ...prev]))
      updateClip(item.id, { busy: false, done: true })
      setTimeout(() => setClips((prev) => prev.filter((c) => c.id !== item.id)), 1400)
    } finally {
      updateClip(item.id, { busy: false })
    }
  }

  const moveJob = async (id: string, direction: -1 | 1): Promise<void> => {
    const next = await window.api.moveDownload(id, direction).catch(() => null)
    if (next) setJobs(next)
  }

  const processDrop = useCallback(async (e: DragEvent): Promise<void> => {
    e.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const urls = new Set<string>()
    const files = Array.from(e.dataTransfer?.files ?? [])
    for (const f of files) {
      if (/\.(txt|text)$/i.test(f.name)) {
        try {
          for (const u of extractUrls(await f.text())) urls.add(u)
        } catch {
          // unreadable file â€” ignore
        }
      }
    }
    const text = e.dataTransfer?.getData('text/plain') || e.dataTransfer?.getData('text/uri-list') || ''
    for (const u of extractUrls(text)) urls.add(u)
    if (urls.size > 0) {
      await window.api.addUrls([...urls])
      await window.api.listDownloads().then(setJobs).catch(() => undefined)
      setScreen('library')
    }
  }, [])

  useEffect(() => {
    const onDragOver = (e: DragEvent): void => {
      const types = e.dataTransfer?.types ?? []
      if (types.includes('Files') || types.includes('text/uri-list')) e.preventDefault()
    }
    const onDragEnter = (e: DragEvent): void => {
      e.preventDefault()
      dragDepth.current += 1
      setDragging(true)
    }
    const onDragLeave = (e: DragEvent): void => {
      e.preventDefault()
      dragDepth.current -= 1
      if (dragDepth.current <= 0) {
        dragDepth.current = 0
        setDragging(false)
      }
    }
    const onDrop = (e: DragEvent): void => {
      void processDrop(e)
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragenter', onDragEnter)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [processDrop])

  const screenEl = useMemo(() => {
    switch (screen) {
      case 'home':
        return (
          <HomeScreen
            status={status}
            onGoDownloads={() => setScreen('library')}
            hotUrl={hotUrl}
            onHotUrlHandled={() => setHotUrl(null)}
          />
        )
      case 'library':
        return <LibraryScreen jobs={jobs} library={library} onMove={moveJob} schedule={status?.schedule ?? null} />
      case 'follows':
        return <FollowsScreen />
      case 'settings':
        return (
          <SettingsScreen
            status={status}
            theme={theme}
            onThemeChange={setTheme}
            engineBusy={installing}
            installProgress={installProgress}
            onInstall={() => void installYtDlp()}
            onUpdate={() => void updateYtDlp()}
            ffmpegBusy={ffmpegBusy}
            ffmpegProgress={ffmpegProgress}
            ffmpegError={ffmpegError}
            onInstallFfmpeg={() => void installFfmpeg()}
            onUpdateFfmpeg={() => void updateFfmpeg()}
            onRemoveFfmpeg={() => void removeFfmpeg()}
          />
        )
    }
  }, [screen, jobs, library, status, theme, installing, installProgress, ffmpegBusy, ffmpegProgress, ffmpegError, hotUrl])

  return (
    <I18nProvider value={appSettings?.language ?? 'en'}>
      <div
        className="relative flex h-screen flex-col overflow-hidden"
        dir={isRtlLanguage(appSettings?.language ?? 'en') ? 'rtl' : 'ltr'}
        lang={languageLocale(appSettings?.language ?? 'en')}
      >
      {isGalleryTheme(theme) && galleryBg ? (
        <>
          <img src={galleryBg} alt="" className="pointer-events-none absolute inset-0 z-0 h-full w-full object-cover" />
          <div className="pointer-events-none absolute inset-0 z-0" style={{ background: THEMES[theme].vars['--sc64-gallery-overlay'] }} />
        </>
      ) : null}

      <div className="relative z-40 shrink-0">
        <TitleBar
          version={version}
          theme={theme}
          maximized={maximized}
          onThemeChange={setTheme}
          onMinimize={() => void window.api.windowMinimize()}
          onToggleMaximize={() => void window.api.windowToggleMaximize().then(setMaximized)}
          onClose={() => void window.api.windowClose()}
        />
      </div>

      {showInstallModal ? (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-black/60 p-6">
          <div className="w-full max-w-md rounded-xl border border-sc64-border bg-sc64-panel p-6 shadow-2xl">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-sc64-warn" />
              <h2 className="text-base font-bold text-sc64-text">{t('app.ytdlpRequired')}</h2>
            </div>
            <p className="mt-2 text-sm text-sc64-muted">{t('app.ytdlpRequiredBody')}</p>
            {installError ? <Panel className="mt-3 border-sc64-bad/40 text-xs text-sc64-bad">{installError}</Panel> : null}
            {installProgress && installProgress.total > 0 ? (
              <div className="mt-4">
                <ProgressBar value={installProgress.received} max={installProgress.total} label={t('app.downloadingYtdlp')} />
              </div>
            ) : null}
            <div className="mt-4 flex flex-col gap-2">
              <Button variant="primary" disabled={installing} onClick={() => void installYtDlp()}>
                {installing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                {installing ? t('app.installing') : t('app.downloadYtdlp')}
              </Button>
              <Button variant="ghost" disabled={installing} onClick={() => void refreshStatus()}>
                {t('app.checkAgain')}
              </Button>
              <Button variant="ghost" disabled={installing} onClick={() => setYtDlpDenied(true)}>
                {t('app.noThanks')}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="relative z-10 flex min-h-0 flex-1">
        <Sidebar active={screen} onNavigate={setScreen} disabled={false} />

        <div className="flex min-w-0 flex-1 flex-col overflow-y-auto px-6 pb-6 pt-5">
          <Header status={status} refreshing={refreshing} onRefresh={() => void refreshStatus()} activeCount={activeCount} />

          {status && !status.ffmpeg.present && !ffmpegBannerDismissed ? (
            <div className="mb-5 rounded-xl border border-sc64-warn/40 bg-sc64-warn/10 p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sc64-warn" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-sc64-text">{t('app.ffmpegMissing')}</p>
                    <p className="text-xs text-sc64-muted">
                      {t('app.ffmpegMissingBody')}{' '}
                      {isMac ? t('app.installHomebrew') : t('app.downloadFfmpegBody')}
                    </p>
                    {ffmpegError ? <p className="mt-1 text-xs text-sc64-bad">{ffmpegError}</p> : null}
                    {ffmpegProgress && ffmpegProgress.total > 0 ? (
                      <div className="mt-2 max-w-sm">
                        <ProgressBar value={ffmpegProgress.received} max={ffmpegProgress.total} label={t('app.downloadingFfmpeg')} />
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {isMac ? (
                    <>
                      <code className="rounded-md border border-sc64-border bg-sc64-panel px-2.5 py-1.5 font-mono text-xs text-sc64-text">
                        brew install ffmpeg
                      </code>
                      <Button variant="outline" size="sm" onClick={() => void refreshStatus()}>
                        <RefreshCw className="h-3.5 w-3.5" /> {t('app.checkAgain')}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button variant="primary" size="sm" disabled={ffmpegBusy} onClick={() => void installFfmpeg()}>
                        {ffmpegBusy ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                        {ffmpegBusy ? t('app.installing') : t('app.downloadFfmpeg')}
                      </Button>
                      <Button variant="ghost" size="sm" disabled={ffmpegBusy} onClick={() => setFfmpegBannerDismissed(true)} title={t('app.dismiss')}>
                        <X className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          <main className="flex-1">{screenEl}</main>
          <footer className="mt-6 flex items-center justify-between border-t border-sc64-border pt-4">
            <div className="truncate text-[11px] text-sc64-muted">
              {t('app.downloadsTo', { path: status?.downloadsDir ?? 'â€¦' })}
            </div>
            <div className="flex items-center gap-2">
              {isGalleryTheme(theme) ? (
                <Button variant="outline" size="sm" onClick={shuffleBg} title={t('app.shuffleBg')}>
                  <Shuffle className="h-3.5 w-3.5" /> {t('app.shuffle')}
                </Button>
              ) : null}
            </div>
          </footer>
        </div>
      </div>

      {update ? (
        <div className="pointer-events-none absolute bottom-4 right-4 z-50">
          <UpdateToast state={update} onDismiss={() => setUpdate(null)} />
        </div>
      ) : null}

      {dragging ? (
        <div className="pointer-events-none absolute inset-0 z-[60] flex items-center justify-center bg-black/50">
          <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-sc64-accent bg-sc64-panel/95 px-10 py-8 shadow-2xl">
            <Download className="h-8 w-8 text-sc64-accent" />
            <p className="text-sm font-semibold text-sc64-text">{t('app.dropUrls')}</p>
            <p className="text-xs text-sc64-muted">{t('app.dropUrlsHint')}</p>
          </div>
        </div>
      ) : null}

      {clips.length > 0 ? (
        <div className="absolute bottom-4 left-1/2 z-50 w-full max-w-2xl -translate-x-1/2 px-4">
          <div className="flex max-h-[55vh] flex-col overflow-hidden rounded-xl border border-sc64-border bg-sc64-panel shadow-2xl shadow-black/50">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-sc64-border px-3 py-2">
              <p className="text-xs font-semibold text-sc64-text">
                {clips.length === 1 ? t('app.oneLinkFound') : t('app.linksFound', { count: clips.length })}
              </p>
              <Button variant="ghost" size="sm" onClick={clearClips}>
                <X className="h-3.5 w-3.5" /> {t('app.clearAll')}
              </Button>
            </div>
            <div className="flex flex-col gap-2 overflow-y-auto p-2">
              {clips.map((item) =>
                item.busy ? (
                  <div key={item.id} className="flex items-center gap-2 rounded-lg px-2 py-3 text-sm text-sc64-muted">
                    <Spinner className="h-4 w-4 text-sc64-accent" /> {t('app.fetchingInfo')}
                  </div>
                ) : item.meta && !item.meta.error ? (
                  <div key={item.id} className="flex flex-col gap-2 rounded-lg border border-sc64-border bg-sc64-panel2/40 p-2">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                      {item.meta.thumbnail ? (
                        <div className="relative w-full shrink-0 sm:w-36">
                          <img src={item.meta.thumbnail} alt="" className="aspect-video w-full rounded-md border border-sc64-border object-cover" />
                          {item.meta.duration ? (
                            <span className="absolute bottom-1 right-1 rounded bg-black/70 px-1 py-0.5 font-mono text-[10px] text-white">
                              {formatDuration(item.meta.duration)}
                            </span>
                          ) : null}
                        </div>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="mb-0.5 flex flex-wrap items-center gap-1.5">
                          <Badge tone="accent">{item.meta.playlist ? t('app.playlist') : t('app.video')}</Badge>
                          {item.meta.playlist && item.meta.entryCount ? (
                            <Badge tone="default">{t('app.videos', { count: item.meta.entryCount })}</Badge>
                          ) : null}
                        </div>
                        <h3 className="truncate text-sm font-semibold text-sc64-text" title={item.meta.title}>
                          {item.meta.title}
                        </h3>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <div className="min-w-0 sm:w-52">
                            <Select value={item.quality} onChange={(e) => updateClip(item.id, { quality: e.target.value })} className="w-full">
                              <optgroup label={t('app.presets')}>
                                {QUALITY_PRESETS.map((p) => (
                                  <option key={p.id} value={`preset:${p.id}`}>
                                    {p.label}
                                  </option>
                                ))}
                              </optgroup>
                              {item.meta.formats.length > 0 ? (
                                <optgroup label={t('app.specificFormats')}>
                                  {item.meta.formats.map((f) => (
                                    <option key={f.id} value={`format:${f.id}`}>
                                      {f.label}
                                    </option>
                                  ))}
                                </optgroup>
                              ) : null}
                            </Select>
                          </div>
                          {item.done ? (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-sc64-good">
                              <Download className="h-3.5 w-3.5" /> {t('app.addedToQueue')}
                            </span>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <Button
                                variant="primary"
                                size="sm"
                                disabled={item.busy}
                                onClick={() => void downloadClip(item)}
                              >
                                {item.busy ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                                {item.meta.playlist && item.meta.entries
                                  ? t('app.downloadOf', { selected: item.selected.size, total: item.meta.entries.length })
                                  : t('app.download')}
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => abortClip(item)}>
                                {t('app.abort')}
                              </Button>
                            </div>
                          )}
                        </div>
                        {item.error ? <p className="mt-1.5 text-xs text-sc64-bad">{item.error}</p> : null}
                      </div>
                    </div>
                    {item.meta.playlist && item.meta.entries ? (
                      <div className="border-t border-sc64-border pt-2">
                        <button
                          type="button"
                          className="flex w-full items-center justify-between gap-2 text-xs text-sc64-muted hover:text-sc64-text"
                          onClick={() => updateClip(item.id, { expanded: !item.expanded })}
                        >
                          <span className="inline-flex items-center gap-1.5">
                            <ListChecks className="h-3.5 w-3.5" />{' '}
                            {t('app.selectVideos', { selected: item.selected.size, total: item.meta.entries.length })}
                          </span>
                          <span>{item.expanded ? t('app.hide') : t('app.show')}</span>
                        </button>
                        {item.expanded ? (
                          <div className="mt-2">
                            <div className="mb-1.5 flex items-center gap-2">
                              <Button variant="outline" size="sm" onClick={() => selectAllClip(item)}>
                                <Check className="h-3 w-3" /> {t('app.all')}
                              </Button>
                              <Button variant="outline" size="sm" onClick={() => selectNoneClip(item)}>
                                <X className="h-3 w-3" /> {t('app.none')}
                              </Button>
                            </div>
                            <div className="grid max-h-44 grid-cols-1 gap-1 overflow-y-auto pr-1 sm:grid-cols-2">
                              {item.meta.entries.map((entry, i) => {
                                const index = i + 1
                                return (
                                  <label
                                    key={entry.id || index}
                                    className="flex cursor-pointer items-center gap-2 rounded-md border border-sc64-border bg-sc64-panel/50 px-2 py-1 text-xs hover:border-sc64-borderlight"
                                  >
                                    <input
                                      type="checkbox"
                                      className="h-3.5 w-3.5 shrink-0 accent-sc64-accent"
                                      checked={item.selected.has(index)}
                                      onChange={() => toggleClipEntry(item, index)}
                                    />
                                    <span className="w-7 shrink-0 text-right font-mono text-sc64-muted">{index}</span>
                                    <span className="min-w-0 flex-1 truncate text-sc64-text" title={entry.title}>
                                      {entry.title}
                                    </span>
                                  </label>
                                )
                              })}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div key={item.id} className="flex items-center gap-2 rounded-lg border border-sc64-border bg-sc64-panel2/40 p-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-sc64-text" title={item.url}>
                        {item.url}
                      </p>
                      <p className="mt-0.5 text-[11px] text-sc64-warn">
                        {t('app.couldNotFetch')}
                      </p>
                      {item.error ? <p className="mt-1 text-xs text-sc64-bad">{item.error}</p> : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button variant="primary" size="sm" disabled={item.busy || item.done} onClick={() => void downloadClip(item)}>
                        {item.busy ? <Spinner className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                        {t('app.download')}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => abortClip(item)}>
                        {t('app.abort')}
                      </Button>
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        </div>
      ) : null}
      {!onboarded ? <Onboarding platform={status?.platform ?? 'win32'} onComplete={completeOnboarding} /> : null}
    </div>
    </I18nProvider>
  )
}
