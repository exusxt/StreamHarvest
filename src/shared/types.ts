/**
 * Shared type definitions for StreamHarvest. These describe the contract
 * between the Electron renderer, the main process and the yt-dlp download
 * engine.
 */

/** StreamHarvest app status: engine presence/version and runtime paths. */
export interface AppStatus {
  ytDlp: YtDlpStatus
  ffmpeg: FfmpegStatus
  downloadsDir: string
  pythonStatus: string | null
  /** `process.platform` value ('win32' | 'darwin' | 'linux'), for UI guidance. */
  platform: string
  /** Live scheduling state for the queue indicator. */
  schedule: ScheduleState
}

/** Scheduling state: download window + per-time-of-day speed limit. */
export interface ScheduleState {
  /** Restrict downloads to the daily time window. */
  downloadWindowEnabled: boolean
  /** Whether downloads are allowed at the moment. */
  downloadAllowed: boolean
  downloadWindowStart: string
  downloadWindowEnd: string
  /** Apply a separate speed limit inside a daily window. */
  speedWindowEnabled: boolean
  speedWindowActive: boolean
  /** Speed limit currently in effect ('' means unlimited). */
  effectiveSpeedLimit: string
}

/** Presence and version info for the yt-dlp engine binary. */
export interface YtDlpStatus {
  present: boolean
  /** Version string from `yt-dlp --version`, null when not installed yet. */
  version: string | null
  /** Human-readable install/update progress message while a binary op runs. */
  busy: boolean
  message: string | null
}

/** A single downloadable format offered to the user. */
export interface MediaFormat {
  id: string
  /** Human-readable label, e.g. "1080p MP4 · 1.2 GB". */
  label: string
  ext: string
  resolution: string | null
  filesize: number | null
  vcodec: string | null
  acodec: string | null
  tbr: number | null
}

/** Friendly preset quality levels mapped to yt-dlp format selectors. */
export interface QualityPreset {
  id: string
  label: string
  /** The yt-dlp -f selector. */
  selector: string
  /** Extra yt-dlp flags appended when this preset is chosen. */
  extraArgs?: string[]
}

export const QUALITY_PRESETS: QualityPreset[] = [
  { id: 'best', label: 'Best available (video + audio)', selector: 'bv*+ba/b' },
  { id: 'best-video', label: 'Best video only (no audio track)', selector: 'bv*' },
  { id: 'best-audio', label: 'Best audio only', selector: 'bestaudio' },
  { id: 'audio-mp3', label: 'Audio only (MP3 192k)', selector: 'bestaudio', extraArgs: ['--extract-audio', '--audio-format', 'mp3', '--audio-quality', '2'] },
  { id: 'audio-opus', label: 'Audio only (OPUS)', selector: 'bestaudio', extraArgs: ['--extract-audio', '--audio-format', 'opus'] },
  { id: 'subtitles', label: 'Subtitles only', selector: 'best' }
]

/** One entry of a playlist/channel, listed so the user can pick videos. */
export interface PlaylistEntry {
  id: string
  title: string
  duration: number | null
}

/** What a followed URL points at. */
export type FollowType = 'channel' | 'playlist'

/**
 * A followed channel or playlist (Phase 5). The main process checks it every
 * few hours and queues newly published videos with the saved preset.
 */
export interface Follow {
  id: string
  url: string
  title: string
  thumbnail: string | null
  type: FollowType
  /** Video ids already seen (newest first, capped) so only new ones are queued. */
  seenIds: string[]
  /** Quality preset used when queueing new videos automatically. */
  presetId: string
  /** Queue new videos automatically instead of only notifying. */
  autoDownload: boolean
  /** ISO timestamp of the last successful check. */
  lastCheckedAt: string | null
  /** New videos found but not yet acknowledged by the user. */
  newCount: number
}

/** A newly discovered video from a followed channel/playlist. */
export interface FollowVideo {
  id: string
  title: string
  url: string
  thumbnail: string | null
}

/** Result of adding or checking a follow. */
export interface FollowResult {
  ok: boolean
  follow: Follow | null
  error: string | null
  /** New videos found by a check (empty for add). */
  newVideos: FollowVideo[]
}

/** Metadata fetched for a pasted URL, shown before downloading. */
export interface VideoMetadata {
  id: string
  title: string
  uploader: string | null
  /** Extractor/site name reported by yt-dlp, e.g. "YouTube". */
  extractor: string | null
  duration: number | null
  thumbnail: string | null
  webpageUrl: string
  formats: MediaFormat[]
  /** True when the URL points to a playlist/channel with multiple entries. */
  playlist: boolean
  /** Entry count when playlist is true. */
  entryCount: number | null
  /** Playlist entries when playlist is true (flat list, capped). */
  entries: PlaylistEntry[] | null
  error: string | null
}

/** Status of a download job. */
export type DownloadStatus = 'queued' | 'fetching' | 'downloading' | 'paused' | 'completed' | 'failed' | 'cancelled'

/** One download job, active or from history. */
export interface DownloadJob {
  id: string
  url: string
  title: string
  thumbnail: string | null
  /** Site/extractor name when known, e.g. "YouTube". */
  site?: string | null
  /** Media duration in seconds when known. */
  duration?: number | null
  /** Friendly format label the user picked. */
  formatLabel: string
  /** The chosen quality preset id (QUALITY_PRESETS), for re-downloads. */
  presetId: string
  /** Optional specific format id (overrides the preset), for re-downloads. */
  formatId?: string
  /** Whether the source URL is a playlist/channel. */
  playlist: boolean
  /** yt-dlp `--playlist-items` value when only a subset was selected. */
  playlistItems?: string
  status: DownloadStatus
  /** 0-100 progress while downloading. */
  progress: number
  speed: string
  eta: string
  bytesReceived: number
  bytesTotal: number
  /** Absolute path of the finished file. */
  filePath: string | null
  /** All files produced by this job (multi-file playlists). */
  filePaths?: string[]
  error: string | null
  createdAt: string
  completedAt: string | null
}

/**
 * One entry in the persistent media library (0.9.0). Built from a completed
 * download job and shared by the desktop UI and the future web interface.
 */
export interface LibraryItem {
  id: string
  /** Originating download job id. */
  jobId: string
  url: string
  title: string
  thumbnail: string | null
  site: string | null
  /** Media duration in seconds when known. */
  duration: number | null
  sizeBytes: number | null
  formatLabel: string
  /** Lower-case container extension, e.g. "mp4". */
  ext: string | null
  /** Absolute path of the media file, when it was resolved. */
  filePath: string | null
  /** All files produced by this download (multi-file playlists). */
  filePaths?: string[]
  presetId: string
  formatId?: string
  playlist: boolean
  playlistItems?: string
  /** ISO timestamp of when the download was queued. */
  addedAt: string
  completedAt: string | null
}

/** One playable file of a library entry (playlist downloads have several). */
export interface LibraryTrack {
  /** Position in the entry's recorded file list; also the media URL index. */
  index: number
  /** Display name derived from the file name. */
  name: string
  /** False when the file was moved or deleted from disk. */
  exists: boolean
}

/** Library data + derived storage stats sent to the UI. */
export interface LibrarySnapshot {
  items: LibraryItem[]
  count: number
  totalBytes: number
  /** Ids of entries whose file no longer exists on disk. */
  missingIds: string[]
}

/** Output container for remuxing (--remux-video); 'original' keeps the source. */
export type OutputFormat = 'original' | 'mp4' | 'mkv' | 'webm'

/** How downloaded files are organized into subfolders of the downloads dir. */
export type OutputLayout = 'flat' | 'site' | 'date' | 'playlist'

/** Supported UI languages. */
export type Language =
  | 'en'
  | 'de'
  | 'es'
  | 'pt-BR'
  | 'fr'
  | 'it'
  | 'ru'
  | 'zh-CN'
  | 'ja'
  | 'ko'
  | 'hi'
  | 'ar'
  | 'id'
  | 'tr'
  | 'pl'
  | 'nl'

/** User-adjustable app settings, persisted to disk. */
export interface AppSettings {
  downloadsDir: string
  defaultFormat: string
  concurrentLimit: number
  audioOnly: boolean
  /** Watch the clipboard and offer to add detected video links. */
  clipboardMonitor: boolean
  /** Hide to the system tray instead of closing/minimizing. */
  minimizeToTray: boolean
  /** Auto-update the managed yt-dlp engine in the background (daily check). */
  autoUpdateEngine: boolean
  /** Show OS notifications when downloads finish or fail. */
  notifications: boolean
  /** Embed metadata (title, artist, description) into the file. */
  embedMetadata: boolean
  /** Embed the video thumbnail into the file. */
  embedThumbnail: boolean
  /** Output container for remuxing; 'original' keeps the source container. */
  outputFormat: OutputFormat
  /** Output folder layout (flat / by site / by date / by playlist). */
  outputLayout: OutputLayout
  /** yt-dlp output name template (e.g. '%(title)s [%(id)s]'); extension is appended. */
  filenameTemplate: string
  /** Download subtitle tracks. */
  subtitles: boolean
  /** Comma-separated subtitle language codes, e.g. 'en,de'. */
  subtitleLangs: string
  /** Mux downloaded subtitles into the file. */
  embedSubtitles: boolean
  /** UI language for the interface and notifications. */
  language: Language
  /** Global hotkey opens the app and pastes the copied link (Cmd/Ctrl+Shift+D). */
  globalHotkey: boolean
  /** yt-dlp `--limit-rate` value, e.g. '500K' or '1M'; empty means unlimited. */
  speedLimit: string
  /** Only start/continue downloads inside the daily time window. */
  downloadWindowEnabled: boolean
  /** Download window start, 'HH:MM' local time. */
  downloadWindowStart: string
  /** Download window end, 'HH:MM' local time (may cross midnight). */
  downloadWindowEnd: string
  /** Apply a different speed limit inside a daily time window. */
  speedWindowEnabled: boolean
  /** Speed window start, 'HH:MM' local time. */
  speedWindowStart: string
  /** Speed window end, 'HH:MM' local time (may cross midnight). */
  speedWindowEnd: string
  /** Speed limit used inside the speed window; empty means unlimited. */
  speedWindowLimit: string
  /** yt-dlp `--proxy` value (http/socks); empty means direct connection. */
  proxy: string
  /** Pass raw yt-dlp arguments from the advanced-mode box. */
  advancedMode: boolean
  /** Raw yt-dlp arguments appended when advancedMode is enabled. */
  extraArgs: string
  /** Whether the first-run onboarding was completed or dismissed. */
  onboarded: boolean
  /** Serve the opt-in local web UI (off by default). */
  webEnabled: boolean
  /** TCP port the web server listens on. */
  webPort: number
  /** Bind address: 'localhost' (loopback only) or 'lan' (all interfaces). */
  webBind: WebBind
  /** Shared access token required by the web UI/API. */
  webToken: string
  /** Invalidate web sessions after this many minutes (0 = never). */
  webSessionMinutes: number
}

/** Where the opt-in web server binds. */
export type WebBind = 'localhost' | 'lan'

/** Runtime status of the opt-in web server, sent to the desktop UI. */
export interface WebStatus {
  enabled: boolean
  running: boolean
  port: number
  bind: WebBind
  token: string
  /** URLs the UI can be reached at (loopback first, LAN when enabled). */
  urls: string[]
  /** Last error message when the server failed to start. */
  error: string | null
}

/** Result of an install/update operation on the yt-dlp binary. */
export interface YtDlpOpResult {
  ok: boolean
  message: string
  version: string | null
}

/** Result of comparing the installed yt-dlp against the latest GitHub release. */
export interface YtDlpCheckResult {
  current: string | null
  latest: string | null
  upToDate: boolean
  error: string | null
}

/** Presence/version info for ffmpeg, whether managed or found on PATH. */
export interface FfmpegStatus {
  present: boolean
  /** Short build version (e.g. 2026-08-09), null when not available. */
  version: string | null
  /** Where the binary was found. */
  source: 'managed' | 'path' | null
  /** Human-readable install/update progress message while a binary op runs. */
  busy: boolean
  message: string | null
}

/** Result of an install/update operation on the managed ffmpeg binary. */
export interface FfmpegOpResult {
  ok: boolean
  message: string
  version: string | null
}

/** Result of comparing the installed ffmpeg build against the latest release. */
export interface FfmpegCheckResult {
  current: string | null
  latest: string | null
  upToDate: boolean
  error: string | null
}

/** Streamed progress for a yt-dlp binary download, pushed from main. */
export interface BinaryProgress {
  received: number
  total: number
}

/**
 * One snapshot of the auto-update flow (checking, available, downloading,
 * downloaded, error, not-available). Pushed from main over 'update:event';
 * percent tracks download progress while downloading.
 */
export type UpdateState = {
  state: 'checking' | 'available' | 'not-available' | 'downloading' | 'downloaded' | 'error'
  version?: string
  percent?: number
  message?: string
}
