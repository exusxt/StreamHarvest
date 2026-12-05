/**
 * Settings screen: download folder, concurrency and default format, plus the
 * engine section (yt-dlp and ffmpeg install / update / check / remove).
 */
import { useEffect, useState } from 'react'
import { Captions, CalendarClock, CheckCircle2, Clapperboard, Copy, ExternalLink, Film, Folder, FolderOpen, Gauge, Globe, Palette, QrCode, RefreshCw, Settings2, SlidersHorizontal, Trash2, Wifi, Wrench, Zap } from 'lucide-react'
import type { AppSettings, AppStatus, BinaryProgress, FfmpegCheckResult, Language, OutputFormat, OutputLayout, WebStatus, YtDlpCheckResult } from '../../../shared/types'
import { QUALITY_PRESETS } from '../../../shared/types'
import { hotkeyLabel } from '../../../shared/hotkey'
import { LANGUAGES } from '../../../shared/i18n'
import { useLocale, useT } from '../i18n'
import { Badge, Button, Checkbox, Field, Input, Panel, ProgressBar, Select, Spinner } from '../components/ui'
import { cn, formatBytes, THEMES, THEME_IDS, THEME_NAMES, type ThemeId } from '../lib'

function ThemeCard({
  id,
  active,
  onSelect
}: {
  id: ThemeId
  active: boolean
  onSelect: (id: ThemeId) => void
}): React.JSX.Element {
  const vars = THEMES[id].vars
  return (
    <button
      type="button"
      onClick={() => onSelect(id)}
      className={cn(
        'group flex flex-col gap-1.5 rounded-lg p-1.5 text-left transition-colors',
        active ? 'bg-sc64-panel2' : 'hover:bg-sc64-panel2/60'
      )}
    >
      <div
        className="relative h-12 overflow-hidden rounded-md border"
        style={{ background: vars['--sc64-bg'], borderColor: active ? 'var(--sc64-accent)' : vars['--sc64-border'] }}
      >
        <div
          className="absolute inset-x-0 top-0 h-3.5"
          style={{ background: vars['--sc64-panel'], borderBottom: `1px solid ${vars['--sc64-border']}` }}
        />
        <div className="absolute left-1.5 top-1 h-1.5 w-1.5 rounded-sm" style={{ background: vars['--sc64-accent'] }} />
        <div className="absolute bottom-1.5 left-1.5 right-1.5 h-1.5 rounded-sm" style={{ background: vars['--sc64-text'], opacity: 0.7 }} />
      </div>
      <span className={cn('truncate px-0.5 text-[11px]', active ? 'font-semibold text-sc64-accent' : 'text-sc64-muted')}>
        {THEME_NAMES[id]}
      </span>
    </button>
  )
}

export function SettingsScreen({
  status,
  theme,
  onThemeChange,
  engineBusy,
  installProgress,
  onInstall,
  onUpdate,
  ffmpegBusy,
  ffmpegProgress,
  ffmpegError,
  onInstallFfmpeg,
  onUpdateFfmpeg,
  onRemoveFfmpeg
}: {
  status: AppStatus | null
  theme: ThemeId
  onThemeChange: (theme: ThemeId) => void
  engineBusy: boolean
  installProgress: BinaryProgress | null
  onInstall: () => void
  onUpdate: () => void
  ffmpegBusy: boolean
  ffmpegProgress: BinaryProgress | null
  ffmpegError: string | null
  onInstallFfmpeg: () => void
  onUpdateFfmpeg: () => void
  onRemoveFfmpeg: () => void
}): React.JSX.Element {
  const t = useT()
  const locale = useLocale()
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [check, setCheck] = useState<YtDlpCheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [ffmpegCheck, setFfmpegCheck] = useState<FfmpegCheckResult | null>(null)
  const [checkingFfmpeg, setCheckingFfmpeg] = useState(false)
  const [saved, setSaved] = useState(false)
  const [web, setWeb] = useState<WebStatus | null>(null)
  const [copied, setCopied] = useState<'url' | 'token' | null>(null)

  useEffect(() => {
    window.api.getSettings().then(setSettings).catch(() => undefined)
    window.api.getWebStatus().then(setWeb).catch(() => undefined)
  }, [])

  const patchWeb = (patch: { enabled?: boolean; port?: number; bind?: 'localhost' | 'lan' }): void => {
    window.api.applyWebSettings(patch).then((status) => {
      setWeb(status)
      window.api.getSettings().then(setSettings).catch(() => undefined)
    })
  }

  const regenerateToken = (): void => {
    window.api.regenerateWebToken().then((status) => {
      setWeb(status)
      window.api.getSettings().then(setSettings).catch(() => undefined)
    })
  }

  const copyText = (kind: 'url' | 'token', text: string): void => {
    void window.api.copyText(text)
    setCopied(kind)
    setTimeout(() => setCopied(null), 1500)
  }

  const sessionLabel = (mins: number): string => {
    if (mins <= 0) return t('settings.webSessionNever')
    if (mins % 1440 === 0) return t('settings.webSessionDays', { count: mins / 1440 })
    return t('settings.webSessionHours', { count: Math.round(mins / 60) })
  }
  const update = (patch: Partial<AppSettings>): void => {
    setSaved(false)
    window.api.setSettings(patch).then((next) => {
      setSettings(next)
      dispatchSettingsChanged(next)
      setSaved(true)
      setTimeout(() => setSaved(false), 1800)
    })
  }

  const dispatchSettingsChanged = (s: AppSettings): void => {
    window.dispatchEvent(new CustomEvent('streamharvest:settings-changed', { detail: s }))
  }

  const checkUpdate = async (): Promise<void> => {
    setChecking(true)
    try {
      setCheck(await window.api.checkYtDlpUpdate())
    } catch (e) {
      setCheck({ current: null, latest: null, upToDate: false, error: e instanceof Error ? e.message : String(e) })
    } finally {
      setChecking(false)
    }
  }

  const checkFfmpegUpdate = async (): Promise<void> => {
    setCheckingFfmpeg(true)
    try {
      setFfmpegCheck(await window.api.checkFfmpegUpdate())
    } catch (e) {
      setFfmpegCheck({ current: null, latest: null, upToDate: false, error: e instanceof Error ? e.message : String(e) })
    } finally {
      setCheckingFfmpeg(false)
    }
  }

  const yd = status?.ytDlp
  const ff = status?.ffmpeg

  return (
    <div className="max-w-2xl space-y-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-sc64-text">
        <Settings2 className="h-5 w-5 text-sc64-accent" /> {t('settings.title')}
      </h2>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Globe className="h-3.5 w-3.5" /> {t('settings.general')}
        </div>
        <Field label={t('settings.language')}>
          <Select value={settings?.language ?? 'en'} onChange={(e) => update({ language: e.target.value as Language })}>
            {LANGUAGES.map(({ code, name }) => (
              <option key={code} value={code}>{name}</option>
            ))}
          </Select>
        </Field>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Folder className="h-3.5 w-3.5" /> {t('settings.downloadFolder')}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Input
            value={settings?.downloadsDir ?? ''}
            readOnly
            className="flex-1 font-mono text-xs"
            placeholder={t('settings.chooseFolder')}
          />
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const dir = await window.api.chooseDownloadsDir()
                if (dir) update({ downloadsDir: dir })
              }}
            >
              <FolderOpen className="h-3.5 w-3.5" /> {t('settings.browse')}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void window.api.openDownloadsFolder()}>
              {t('settings.open')}
            </Button>
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Zap className="h-3.5 w-3.5" /> {t('settings.downloads')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.concurrent')} hint={t('settings.concurrentHint')}>
            <Select
              value={settings?.concurrentLimit ?? 2}
              onChange={(e) => update({ concurrentLimit: parseInt(e.target.value, 10) })}
            >
              {[1, 2, 3, 4, 5, 6, 8].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('settings.defaultFormat')}>
            <Select value={settings?.defaultFormat ?? 'best'} onChange={(e) => update({ defaultFormat: e.target.value })}>
              {QUALITY_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <div className="mt-4">
          <Checkbox
            label={t('settings.audioOnly')}
            hint={t('settings.audioOnlyHint')}
            checked={settings?.audioOnly ?? false}
            onChange={(v) => update({ audioOnly: v, defaultFormat: v ? 'audio-mp3' : 'best' })}
          />
        </div>
        <div className="mt-3">
          <Checkbox
            label={t('settings.clipboard')}
            hint={t('settings.clipboardHint')}
            checked={settings?.clipboardMonitor ?? true}
            onChange={(v) => update({ clipboardMonitor: v })}
          />
        </div>
        <div className="mt-3">
          <Checkbox
            label={t('settings.tray')}
            hint={t('settings.trayHint')}
            checked={settings?.minimizeToTray ?? false}
            onChange={(v) => update({ minimizeToTray: v })}
          />
        </div>
        <div className="mt-3">
          <Checkbox
            label={t('settings.notifications')}
            hint={t('settings.notificationsHint')}
            checked={settings?.notifications ?? true}
            onChange={(v) => update({ notifications: v })}
          />
        </div>
        <div className="mt-3">
          <Field label={t('settings.speedLimit')} hint={t('settings.speedLimitHint')}>
            <Select
              value={settings?.speedLimit ?? ''}
              onChange={(e) => update({ speedLimit: e.target.value })}
            >
              <option value="">{t('settings.noLimit')}</option>
              <option value="100K">100 K</option>
              <option value="500K">500 K</option>
              <option value="1M">1 MB</option>
              <option value="2M">2 MB</option>
              <option value="5M">5 MB</option>
              <option value="10M">10 MB</option>
            </Select>
          </Field>
        </div>
        {saved ? <p className="mt-3 text-xs text-sc64-good">{t('settings.saved')}</p> : null}
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Gauge className="h-3.5 w-3.5" /> {t('settings.network')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.proxy')} hint={t('settings.proxyHint')}>
            <Input
              value={settings?.proxy ?? ''}
              onChange={(e) => update({ proxy: e.target.value })}
              placeholder="http://user:pass@host:port"
              className="font-mono text-xs"
            />
          </Field>
          <div className="flex items-end pb-1">
            <Checkbox
              label={`${t('settings.hotkey')} (${hotkeyLabel(status?.platform ?? 'win32')})`}
              hint={t('settings.hotkeyHint')}
              checked={settings?.globalHotkey ?? true}
              onChange={(v) => update({ globalHotkey: v })}
            />
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <CalendarClock className="h-3.5 w-3.5" /> {t('settings.schedule')}
        </div>
        <Checkbox
          label={t('settings.downloadWindow')}
          hint={t('settings.downloadWindowHint')}
          checked={settings?.downloadWindowEnabled ?? false}
          onChange={(v) => update({ downloadWindowEnabled: v })}
        />
        {settings?.downloadWindowEnabled ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            <Field label={t('settings.windowStart')}>
              <Input
                type="time"
                value={settings?.downloadWindowStart ?? '22:00'}
                onChange={(e) => update({ downloadWindowStart: e.target.value })}
              />
            </Field>
            <Field label={t('settings.windowEnd')} hint={t('settings.windowCrossesMidnight')}>
              <Input
                type="time"
                value={settings?.downloadWindowEnd ?? '06:00'}
                onChange={(e) => update({ downloadWindowEnd: e.target.value })}
              />
            </Field>
          </div>
        ) : null}
        <div className="mt-3">
          <Checkbox
            label={t('settings.speedWindow')}
            hint={t('settings.speedWindowHint')}
            checked={settings?.speedWindowEnabled ?? false}
            onChange={(v) => update({ speedWindowEnabled: v })}
          />
        </div>
        {settings?.speedWindowEnabled ? (
          <div className="mt-3 grid gap-4 sm:grid-cols-3">
            <Field label={t('settings.windowStart')}>
              <Input
                type="time"
                value={settings?.speedWindowStart ?? '09:00'}
                onChange={(e) => update({ speedWindowStart: e.target.value })}
              />
            </Field>
            <Field label={t('settings.windowEnd')}>
              <Input
                type="time"
                value={settings?.speedWindowEnd ?? '18:00'}
                onChange={(e) => update({ speedWindowEnd: e.target.value })}
              />
            </Field>
            <Field label={t('settings.windowLimit')} hint={t('settings.windowLimitHint')}>
              <Select
                value={settings?.speedWindowLimit ?? ''}
                onChange={(e) => update({ speedWindowLimit: e.target.value })}
              >
                <option value="">{t('settings.noLimit')}</option>
                <option value="100K">100 K</option>
                <option value="500K">500 K</option>
                <option value="1M">1 MB</option>
                <option value="2M">2 MB</option>
                <option value="5M">5 MB</option>
                <option value="10M">10 MB</option>
              </Select>
            </Field>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <SlidersHorizontal className="h-3.5 w-3.5" /> {t('settings.advanced')}
        </div>
        <Checkbox
          label={t('settings.advancedMode')}
          hint={t('settings.advancedModeHint')}
          checked={settings?.advancedMode ?? false}
          onChange={(v) => update({ advancedMode: v })}
        />
        {settings?.advancedMode ? (
          <div className="mt-3">
            <Field label={t('settings.extraArgs')} hint={t('settings.extraArgsHint')}>
              <textarea
                value={settings?.extraArgs ?? ''}
                onChange={(e) => update({ extraArgs: e.target.value })}
                rows={3}
                placeholder="--recode-video mp4 --retries 3"
                className="w-full resize-y rounded-lg border border-sc64-borderlight bg-sc64-panel2 px-3 py-2 font-mono text-xs text-sc64-text outline-none placeholder:text-sc64-muted/60 focus:border-sc64-accent focus:ring-1 focus:ring-sc64-accent/40"
              />
            </Field>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Clapperboard className="h-3.5 w-3.5" /> {t('settings.mediaQuality')}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('settings.outputFormat')} hint={t('settings.outputFormatHint')}>
            <Select
              value={settings?.outputFormat ?? 'original'}
              onChange={(e) => update({ outputFormat: e.target.value as OutputFormat })}
            >
              <option value="original">{t('settings.keepOriginal')}</option>
              <option value="mp4">MP4</option>
              <option value="mkv">MKV</option>
              <option value="webm">WebM</option>
            </Select>
          </Field>
          <Field label={t('settings.folderLayout')} hint={t('settings.folderLayoutHint')}>
            <Select
              value={settings?.outputLayout ?? 'flat'}
              onChange={(e) => update({ outputLayout: e.target.value as OutputLayout })}
            >
              <option value="flat">{t('settings.flatFolder')}</option>
              <option value="site">{t('settings.bySite')}</option>
              <option value="date">{t('settings.byDate')}</option>
              <option value="playlist">{t('settings.byPlaylist')}</option>
            </Select>
          </Field>
        </div>
        <div className="mt-4">
          <Field label={t('settings.filenameTemplate')} hint={t('settings.filenameTemplateHint')}>
            <Input
              value={settings?.filenameTemplate ?? '%(title)s [%(id)s]'}
              onChange={(e) => update({ filenameTemplate: e.target.value })}
              placeholder="%(title)s [%(id)s]"
            />
          </Field>
        </div>
        <div className="mt-4">
          <Checkbox
            label={t('settings.embedMetadata')}
            hint={t('settings.embedMetadataHint')}
            checked={settings?.embedMetadata ?? true}
            onChange={(v) => update({ embedMetadata: v })}
          />
        </div>
        <div className="mt-3">
          <Checkbox
            label={t('settings.embedThumbnail')}
            hint={t('settings.embedThumbnailHint')}
            checked={settings?.embedThumbnail ?? true}
            onChange={(v) => update({ embedThumbnail: v })}
          />
        </div>
        <div className="mt-3">
          <Checkbox
            label={t('settings.downloadSubtitles')}
            hint={t('settings.downloadSubtitlesHint')}
            checked={settings?.subtitles ?? false}
            onChange={(v) => update({ subtitles: v })}
          />
        </div>
        {settings?.subtitles ? (
          <>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <Field label={t('settings.subtitleLangs')} hint={t('settings.subtitleLangsHint')}>
                <Input
                  value={settings?.subtitleLangs ?? 'en'}
                  onChange={(e) => update({ subtitleLangs: e.target.value })}
                  placeholder="en,de,es"
                />
              </Field>
              <div className="flex items-end pb-1">
                <Checkbox
                  label={t('settings.embedSubtitles')}
                  hint={t('settings.embedSubtitlesHint')}
                  checked={settings?.embedSubtitles ?? false}
                  onChange={(v) => update({ embedSubtitles: v })}
                />
              </div>
            </div>
            <p className="mt-2 flex items-center gap-1.5 text-[11px] text-sc64-muted">
              <Captions className="h-3 w-3" /> {t('settings.subtitleNote')}
            </p>
          </>
        ) : null}
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Palette className="h-3.5 w-3.5" /> {t('settings.theme')}
        </div>
        <p className="mb-3 text-xs text-sc64-muted">{t('settings.themeHint')}</p>
        <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:grid-cols-5">
          {THEME_IDS.map((id) => (
            <ThemeCard key={id} id={id} active={theme === id} onSelect={onThemeChange} />
          ))}
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Wrench className="h-3.5 w-3.5" /> {t('settings.engine')}
        </div>

        <div className="space-y-5">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {yd?.present ? (
                <Badge tone="good">
                  <CheckCircle2 className="h-3 w-3" /> yt-dlp {yd.version}
                </Badge>
              ) : (
                <Badge tone="bad">{t('settings.ytdlpNotInstalled')}</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {yd?.present ? (
                <>
                  <Button variant="outline" size="sm" disabled={engineBusy} onClick={onUpdate}>
                    {engineBusy ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t('settings.updateYtdlp')}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={engineBusy || checking} onClick={() => void checkUpdate()}>
                    {checking ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t('settings.checkUpdates')}
                  </Button>
                </>
              ) : (
                <Button variant="primary" size="sm" disabled={engineBusy} onClick={onInstall}>
                  {engineBusy ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                  {t('settings.installYtdlp')}
                </Button>
              )}
            </div>

            {installProgress && installProgress.total > 0 ? (
              <div className="mt-3">
                <ProgressBar value={installProgress.received} max={installProgress.total} label={t('settings.downloadingYtdlp')} />
                <p className="mt-1 text-[11px] text-sc64-muted">
                  {formatBytes(installProgress.received, 1, locale)} / {formatBytes(installProgress.total, 1, locale)}
                </p>
              </div>
            ) : null}

            {check ? (
              check.error ? (
                <p className="mt-3 text-sm text-sc64-bad">{check.error}</p>
              ) : check.upToDate ? (
                <p className="mt-3 text-sm text-sc64-good">{t('settings.ytdlpUpToDate', { version: check.latest ?? '' })}</p>
              ) : (
                <p className="mt-3 text-sm text-sc64-warn">
                  {t('settings.ytdlpNewVersion', { version: check.latest ?? '' })}
                </p>
              )
            ) : null}

            <div className="mt-4">
              <Checkbox
                label={t('settings.autoUpdateEngine')}
                hint={t('settings.autoUpdateEngineHint')}
                checked={settings?.autoUpdateEngine ?? true}
                onChange={(v) => update({ autoUpdateEngine: v })}
              />
            </div>
          </div>

          <div className="border-t border-sc64-border pt-5">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {ff?.present ? (
                <Badge tone="good">
                  <CheckCircle2 className="h-3 w-3" /> ffmpeg {ff.version}
                  {ff.source === 'managed' ? ` (${t('settings.ffmpegManaged')})` : ` (${t('settings.ffmpegSystem')})`}
                </Badge>
              ) : (
                <Badge tone="warn">{t('settings.ffmpegNotFound')}</Badge>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {ff?.present ? (
                <>
                  <Button variant="outline" size="sm" disabled={ffmpegBusy} onClick={onUpdateFfmpeg}>
                    {ffmpegBusy ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t('settings.updateFfmpeg')}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={ffmpegBusy || checkingFfmpeg} onClick={() => void checkFfmpegUpdate()}>
                    {checkingFfmpeg ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {t('settings.checkUpdates')}
                  </Button>
                  {ff.source === 'managed' ? (
                    <Button variant="ghost" size="sm" disabled={ffmpegBusy} onClick={onRemoveFfmpeg} title={t('settings.removeManaged')}>
                      <Trash2 className="h-3.5 w-3.5" /> {t('settings.remove')}
                    </Button>
                  ) : null}
                </>
              ) : status?.platform === 'darwin' ? (
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-md border border-sc64-border bg-sc64-panel px-2 py-1 font-mono text-xs text-sc64-text">
                    brew install ffmpeg
                  </code>
                  <span className="text-xs text-sc64-muted">{t('app.checkAgain')}</span>
                </div>
              ) : (
                <Button variant="primary" size="sm" disabled={ffmpegBusy} onClick={onInstallFfmpeg}>
                  {ffmpegBusy ? <Spinner className="h-3.5 w-3.5" /> : <Film className="h-3.5 w-3.5" />}
                  {t('settings.installFfmpeg')}
                </Button>
              )}
            </div>

            {ffmpegProgress && ffmpegProgress.total > 0 ? (
              <div className="mt-3">
                <ProgressBar value={ffmpegProgress.received} max={ffmpegProgress.total} label={t('settings.downloadingFfmpeg')} />
                <p className="mt-1 text-[11px] text-sc64-muted">
                  {formatBytes(ffmpegProgress.received, 1, locale)} / {formatBytes(ffmpegProgress.total, 1, locale)}
                </p>
              </div>
            ) : null}

            {ffmpegError ? <p className="mt-3 text-sm text-sc64-bad">{ffmpegError}</p> : null}

            {ffmpegCheck ? (
              ffmpegCheck.error ? (
                <p className="mt-3 text-sm text-sc64-bad">{ffmpegCheck.error}</p>
              ) : ffmpegCheck.upToDate ? (
                <p className="mt-3 text-sm text-sc64-good">{t('settings.ffmpegUpToDate', { version: ffmpegCheck.latest ?? '' })}</p>
              ) : (
                <p className="mt-3 text-sm text-sc64-warn">
                  {t('settings.ffmpegNewVersion', { version: ffmpegCheck.latest ?? '' })}
                </p>
              )
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <Wifi className="h-3.5 w-3.5" /> {t('settings.web')}
        </div>
        <Checkbox
          label={t('settings.webEnable')}
          hint={t('settings.webEnableHint')}
          checked={settings?.webEnabled ?? false}
          onChange={(v) => patchWeb({ enabled: v })}
        />

        {settings?.webEnabled ? (
          <div className="mt-4 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('settings.webPort')} hint={t('settings.webPortHint')}>
                <Input
                  type="number"
                  min={1024}
                  max={65535}
                  value={settings?.webPort ?? 8787}
                  onChange={(e) => update({ webPort: parseInt(e.target.value, 10) || 8787 })}
                />
              </Field>
              <Field label={t('settings.webBind')} hint={t('settings.webBindHint')}>
                <Select
                  value={settings?.webBind ?? 'localhost'}
                  onChange={(e) => patchWeb({ bind: e.target.value as 'localhost' | 'lan' })}
                >
                  <option value="localhost">{t('settings.webBindLocalhost')}</option>
                  <option value="lan">{t('settings.webBindLan')}</option>
                </Select>
              </Field>
            </div>

            <Field label={t('settings.webToken')} hint={t('settings.webTokenHint')}>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input readOnly value={web?.token ?? settings?.webToken ?? ''} className="flex-1 font-mono text-xs" />
                <Button variant="outline" size="sm" onClick={() => copyText('token', web?.token ?? settings?.webToken ?? '')}>
                  <Copy className="h-3.5 w-3.5" /> {copied === 'token' ? t('settings.saved') : t('settings.webCopyToken')}
                </Button>
                <Button variant="outline" size="sm" onClick={regenerateToken}>
                  <RefreshCw className="h-3.5 w-3.5" /> {t('settings.webRegenerate')}
                </Button>
              </div>
            </Field>

            <Field label={t('settings.webSession')} hint={t('settings.webSessionHint')}>
              <Select
                value={String(settings?.webSessionMinutes ?? 720)}
                onChange={(e) => update({ webSessionMinutes: parseInt(e.target.value, 10) })}
              >
                <option value="0">{t('settings.webSessionNever')}</option>
                <option value="60">{sessionLabel(60)}</option>
                <option value="720">{sessionLabel(720)}</option>
                <option value="1440">{sessionLabel(1440)}</option>
                <option value="10080">{sessionLabel(10080)}</option>
              </Select>
            </Field>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sc64-border bg-sc64-panel2/40 p-3">
              <Badge tone={web?.running ? 'good' : 'warn'}>
                {web?.running ? t('settings.webRunning', { url: web.urls[0] ?? `http://localhost:${settings?.webPort}` }) : t('settings.webStopped')}
              </Badge>
              <span className="ml-auto flex flex-wrap gap-2">
                <Button variant="outline" size="sm" disabled={!web?.running} onClick={() => copyText('url', web?.urls[0] ?? '')}>
                  <Copy className="h-3.5 w-3.5" /> {copied === 'url' ? t('settings.saved') : t('settings.webCopyUrl')}
                </Button>
                <Button variant="primary" size="sm" disabled={!web?.running} onClick={() => void window.api.openWebUi()}>
                  <ExternalLink className="h-3.5 w-3.5" /> {t('settings.webOpen')}
                </Button>
              </span>
            </div>
            {web?.error ? <p className="text-xs text-sc64-bad">{t('settings.webError', { error: web.error })}</p> : null}
            <p className="flex items-center gap-1.5 text-[11px] text-sc64-muted">
              <QrCode className="h-3 w-3" /> {t('settings.webPublic')}
            </p>
          </div>
        ) : null}
      </Panel>

      <Panel>
        <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-sc64-muted">
          <RefreshCw className="h-3.5 w-3.5" /> {t('settings.appUpdates')}
        </div>
        <p className="mb-3 text-xs text-sc64-muted">{t('settings.appUpdatesHint')}</p>
        <Button variant="outline" size="sm" onClick={() => void window.api.checkForUpdates()}>
          <RefreshCw className="h-3.5 w-3.5" /> {t('settings.checkAppUpdates')}
        </Button>
      </Panel>
    </div>
  )
}
