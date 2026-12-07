/**
 * Playlist track discovery for the media library.
 *
 * New download jobs record every file yt-dlp wrote, but entries created before
 * that (or jobs that only reported their last file) know a single track.
 * Playlist downloads live in a folder of their own, so the missing tracks are
 * recovered by scanning that folder.
 */
import { readdirSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const MEDIA_EXTS = new Set([
  'mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'ts', 'ogv',
  'mp3', 'm4a', 'aac', 'opus', 'ogg', 'oga', 'flac', 'wav'
])

/** Sidecar files yt-dlp writes next to the media; never playable. */
const SIDECAR_RE = /\.(part|ytdl|temp)$/i

/** True when the file name has a playable media extension. */
export function isMediaFile(file: string | null | undefined): boolean {
  if (!file) return false
  if (/\.info\.json$/i.test(file) || SIDECAR_RE.test(file)) return false
  const dot = file.lastIndexOf('.')
  if (dot < 0) return false
  return MEDIA_EXTS.has(file.slice(dot + 1).toLowerCase())
}

export interface PlaylistEntryLike {
  title?: string | null
  playlist?: boolean
  filePath?: string | null
  filePaths?: string[]
}

/** Recorded paths of an entry, without duplicates or empty values. */
export function recordedFiles(entry: PlaylistEntryLike): string[] {
  const list =
    entry.filePaths && entry.filePaths.length > 0
      ? entry.filePaths
      : entry.filePath
        ? [entry.filePath]
        : []
  return [...new Set(list.filter((file): file is string => typeof file === 'string' && file.length > 0))]
}

/** Folds a title/folder name so fullwidth filename replacements still match. */
export function foldName(name: string): string {
  return name
    .replace(/｜/g, '|')
    .replace(/⧸/g, '/')
    .replace(/[<>:"/\\|?*]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

/** Media files directly inside a folder. */
function mediaIn(folder: string): string[] {
  try {
    return readdirSync(folder, { withFileTypes: true })
      .filter((entry) => entry.isFile() && isMediaFile(entry.name))
      .map((entry) => join(folder, entry.name))
  } catch {
    return []
  }
}

/** Top-level folder of the downloads dir that holds `file`, if any. */
function rootFolderOf(root: string, file: string): string | null {
  const rel = relative(root, file)
  const parts = rel.split(/[\\/]/)
  // The first segment is a folder only when the file sits below one.
  if (parts.length < 2 || !parts[0]) return null
  return join(root, parts[0])
}

/** Finds the playlist's dedicated top-level folder for root-level entries. */
function titleFolder(root: string, title: string): string | null {
  const want = foldName(title)
  if (!want) return null
  let entries
  try {
    entries = readdirSync(root, { withFileTypes: true })
  } catch {
    return null
  }
  const dirs = entries.filter((entry) => entry.isDirectory())
  // Compare the raw name first so "My List" never steals "My List 2".
  const exact = dirs.find((entry) => entry.name.trim() === title.trim())
  if (exact) return join(root, exact.name)
  const matches = dirs.filter((entry) => foldName(entry.name) === want).map((e) => join(root, e.name))
  return matches.length === 1 ? matches[0] : null
}

/**
 * All media files of a playlist entry: the recorded paths that live in the
 * downloads folder plus every media file in the entry's own folder. Files
 * outside the downloads folder and unrelated videos in shared site/date
 * folders are never included.
 */
export function collectPlaylistFiles(entry: PlaylistEntryLike, downloadsDir: string): string[] {
  const root = resolve(downloadsDir)
  const inside = recordedFiles(entry).filter((file) => !relative(root, resolve(file)).startsWith('..'))
  const media = inside.filter((file) => isMediaFile(file))
  const order = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
  const base = media.length > 0 ? media : inside
  if (base.length === 0) return []
  const folders = new Set<string>()
  for (const file of inside) {
    const folder = rootFolderOf(root, resolve(file))
    if (folder) folders.add(folder)
  }
  const title = entry.title ? foldName(entry.title) : ''
  // A folder named after the entry belongs to this playlist, unless the entry
  // is not a playlist and the folder is just a site/date folder holding
  // unrelated videos. Everything else is left alone.
  const scannable = [...folders].filter((folder) => {
    if (title === '') return entry.playlist === true
    return foldName(relative(root, folder)) === title
  })
  if (entry.playlist === true && scannable.length === 0 && entry.title) {
    const folder = titleFolder(root, entry.title)
    if (folder) scannable.push(folder)
  }
  const found = scannable.flatMap((folder) => mediaIn(folder))
  if (found.length === 0) return base
  return [...new Set([...base, ...found])].sort(order)
}
