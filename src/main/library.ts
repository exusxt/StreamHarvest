/**
 * Media library service (0.9.0). Completed downloads become persistent library
 * entries with metadata, file path and thumbnail. The service is independent of
 * the renderer so the future web interface (0.10.0) can reuse it, and it
 * migrates the old download history once on first launch.
 */

import { existsSync, rmSync, statSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { basename, extname, join, resolve, sep } from 'node:path'
import { app } from 'electron'
import type { AppSettings, DownloadJob, LibraryItem, LibrarySnapshot, LibraryTrack } from '../shared/types'
import { siteFromUrl } from '../shared/urls'
import { collectPlaylistFiles, isMediaFile, recordedFiles } from './playlistFiles'

const LIBRARY_VERSION = 1

function libraryFile(): string {
  return join(app.getPath('userData'), 'library.json')
}

function historyFile(): string {
  return join(app.getPath('userData'), 'download-history.json')
}

/** True when `child` resolves to `parent` or a path below it. */
function isInside(parent: string, child: string): boolean {
  const base = resolve(parent)
  const full = resolve(child)
  const a = process.platform === 'win32' ? base.toLowerCase() : base
  const b = process.platform === 'win32' ? full.toLowerCase() : full
  return b === a || b.startsWith(a.endsWith(sep) ? a : `${a}${sep}`)
}

/** Maps a completed download job onto a library entry (new + migrated items). */
function itemFromJob(job: DownloadJob): LibraryItem | null {
  if (job.status !== 'completed') return null
  const files = recordedFiles(job)
  // Prefer the first playable media file: a job can also record subtitles or
  // thumbnails (subtitle-only presets, fallback scans, --write-subs).
  const primary = files.find(isMediaFile) ?? job.filePath ?? files[0] ?? null
  let sizeBytes: number | null = null
  let ext: string | null = null
  if (primary) {
    ext = extname(primary).replace(/^\./, '').toLowerCase() || null
    try {
      sizeBytes = statSync(primary).size
    } catch {
      sizeBytes = null
    }
  }
  let totalSize = sizeBytes
  if (files.length > 1) {
    let sum = 0
    for (const f of files) {
      try {
        sum += statSync(f).size
      } catch {
        // skip
      }
    }
    if (sum > 0) totalSize = sum
  }
  return {
    id: job.id,
    jobId: job.id,
    url: job.url,
    title: job.title,
    thumbnail: job.thumbnail,
    site: job.site ?? siteFromUrl(job.url),
    duration: job.duration ?? null,
    sizeBytes: totalSize,
    formatLabel: job.formatLabel,
    ext,
    filePath: primary,
    filePaths: files.length > 0 ? files : undefined,
    presetId: job.presetId,
    formatId: job.formatId,
    playlist: job.playlist,
    playlistItems: job.playlistItems,
    addedAt: job.createdAt,
    completedAt: job.completedAt
  }
}

export class LibraryService {
  private items: LibraryItem[] = []

  constructor(private getSettings: () => AppSettings) {}

  /** Loads library.json, or migrates the legacy download history on first run. */
  async init(): Promise<void> {
    try {
      const raw = await readFile(libraryFile(), 'utf-8')
      const parsed = JSON.parse(raw) as unknown
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray((parsed as { items?: unknown }).items)
          ? ((parsed as { items: unknown[] }).items as LibraryItem[])
          : []
      this.items = list.filter(
        (it): it is LibraryItem => !!it && typeof it.id === 'string' && typeof it.url === 'string'
      )
    } catch {
      // No library yet — try the one-time migration below.
      await this.migrateHistory()
    }
    await this.repairPlaylistTracks()
  }

  /** Imports completed jobs from download-history.json (the file is left in place
   * so paused jobs can still be resumed by the download manager). */
  private async migrateHistory(): Promise<void> {
    let jobs: DownloadJob[] = []
    try {
      jobs = JSON.parse(await readFile(historyFile(), 'utf-8')) as DownloadJob[]
    } catch {
      return
    }
    this.items = jobs.map(itemFromJob).filter((it): it is LibraryItem => it !== null)
    await this.persist()
  }

  /** Snapshot with derived storage stats and missing-file ids. */
  snapshot(): LibrarySnapshot {
    let totalBytes = 0
    const missingIds: string[] = []
    for (const item of this.items) {
      const files = recordedFiles(item)
      const existing = files.filter((p) => existsSync(p))
      if (existing.length === 0 && files.length > 0) {
        missingIds.push(item.id)
        continue
      }
      if (existing.length === 0) continue
      let size = item.sizeBytes
      if (size === null || size <= 0) {
        let sum = 0
        for (const p of existing) {
          try { sum += statSync(p).size } catch { }
        }
        size = sum > 0 ? sum : 0
      }
      totalBytes += size
    }
    return { items: [...this.items], count: this.items.length, totalBytes, missingIds }
  }

  /** Absolute path of an entry's file, when it still exists on disk. */
  fileOf(id: string): string | null {
    const item = this.items.find((it) => it.id === id)
    for (const p of recordedFiles(item ?? {})) if (p && existsSync(p)) return p
    return null
  }

  /**
   * All recorded files for an entry, in order and including files that no
   * longer exist. Media URLs index into this list, so it must not filter —
   * otherwise deleting one episode shifts every later index.
   */
  filesOf(id: string): string[] {
    const item = this.items.find((it) => it.id === id)
    return recordedFiles(item ?? {})
  }

  /** Playable tracks of an entry, in file order, for the player's track list. */
  tracksOf(id: string): LibraryTrack[] {
    const item = this.items.find((it) => it.id === id)
    if (!item) return []
    return recordedFiles(item).map((file, index) => {
      const base = basename(file)
      const name = basename(file, extname(file)).replace(/\s*\[[A-Za-z0-9_-]{6,24}\]$/, '') || base
      return { index, name, exists: !!file && existsSync(file) }
    })
  }

  /** Adds or updates an entry for a completed job. */
  async addFromJob(job: DownloadJob): Promise<void> {
    const item = itemFromJob(job)
    if (!item) return
    const path = item.filePath?.toLowerCase()
    const idx = this.items.findIndex(
      (it) => it.id === item.id || (!!path && it.filePath?.toLowerCase() === path) || (!!path && it.filePaths?.some((f) => f.toLowerCase() === path))
    )
    if (idx === -1) {
      this.items.push(item)
    } else {
      // Merge file lists so re-downloading a subset of a playlist never drops
      // the tracks that are still indexed from an earlier download.
      const prev = this.items[idx]
      const merged = [
        ...new Set([
          ...(prev.filePaths ?? (prev.filePath ? [prev.filePath] : [])),
          ...(item.filePaths ?? (item.filePath ? [item.filePath] : []))
        ])
      ]
      this.items[idx] = {
        ...item,
        id: prev.id,
        addedAt: prev.addedAt,
        filePath: prev.filePath ?? item.filePath,
        filePaths: merged.length > 0 ? merged : undefined
      }
    }
    // Playlist downloads live in their own folder; pick up any track the job
    // did not report (old entries, resumed/partial downloads) as well.
    const stored = idx === -1 ? item : this.items[idx]
    if (stored.playlist) {
      const files = collectPlaylistFiles(stored, this.getSettings().downloadsDir)
      if (files.length > 0) {
        stored.filePaths = files
        const primary = files.find(isMediaFile)
        if (primary) stored.filePath = primary
      }
    }
    await this.persist()
  }

  /** Removes entries from the index without touching files on disk. */
  async remove(ids: string[]): Promise<void> {
    if (ids.length === 0) return
    const drop = new Set(ids)
    this.items = this.items.filter((it) => !drop.has(it.id))
    await this.persist()
  }

  /** Removes every entry whose file is missing. */
  async removeMissing(): Promise<void> {
    await this.remove(this.snapshot().missingIds)
  }

  /** Deletes the media file(s) (restricted to the downloads dir) and their entry. */
  async deleteFile(id: string): Promise<void> {
    const item = this.items.find((it) => it.id === id)
    if (!item) return
    const files = recordedFiles(item)
    if (files.length === 0) {
      await this.remove([id])
      return
    }
    // Delete what we are allowed to delete. Files outside the downloads dir
    // (downloads folder changed, user moved a track) are left alone and keep
    // the entry in the library instead of failing the whole operation.
    let remaining = 0
    for (const f of files) {
      if (!f || !isInside(this.getSettings().downloadsDir, f)) {
        remaining++
        continue
      }
      try {
        rmSync(f, { force: true })
      } catch {
        if (existsSync(f)) remaining++
      }
    }
    if (remaining === 0) await this.remove([id])
  }

  /**
   * Recovers missing tracks of playlist entries from their folder on disk and
   * persists the repaired list, so media URLs and the player's track list stay
   * in sync and keep their indexes across launches.
   */
  private async repairPlaylistTracks(): Promise<void> {
    const downloadsDir = this.getSettings().downloadsDir
    let changed = false
    for (const item of this.items) {
      if (!item.playlist) continue
      const before = recordedFiles(item)
      const files = collectPlaylistFiles(item, downloadsDir)
      if (files.length === before.length && files.every((file, i) => file === before[i])) continue
      item.filePaths = files
      const primary = files.find(isMediaFile)
      if (primary) {
        item.filePath = primary
        // A playlist entry shows up as a playlist once its folder holds more
        // than the single file the job happened to report.
        if (files.filter(isMediaFile).length > 1) item.playlist = true
      }
      let total = 0
      for (const file of files) {
        try {
          total += statSync(file).size
        } catch {
          // missing track — keep the rest
        }
      }
      if (total > 0) item.sizeBytes = total
      changed = true
    }
    if (changed) await this.persist()
  }

  private async persist(): Promise<void> {
    try {
      await mkdir(app.getPath('userData'), { recursive: true })
      await writeFile(
        libraryFile(),
        JSON.stringify({ version: LIBRARY_VERSION, items: this.items }, null, 2),
        'utf-8'
      )
    } catch {
      // best-effort persistence
    }
  }
}
