/** Shared helpers for extracting URLs from pasted/dropped text or filenames. */

const URL_RE = /https?:\/\/[^\s<>"']+/g

/** Pulls unique http(s) URLs out of free text (one or more per line). */
export function extractUrls(text: string): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    for (const m of line.matchAll(URL_RE)) {
      const url = m[0].replace(/[)\]}>]+$/, '')
      if (!seen.has(url)) {
        seen.add(url)
        out.push(url)
      }
    }
  }
  return out
}

/**
 * True when a URL clearly points at a playlist/channel rather than a single
 * video. Used to avoid pulling a whole playlist when a watch URL merely
 * carries a `list=` parameter (e.g. bulk import, clipboard, web UI).
 */
export function isExplicitPlaylistUrl(url: string): boolean {
  try {
    const u = new URL(url)
    const host = u.hostname.toLowerCase().replace(/^www\./, '')
    const path = u.pathname.toLowerCase()
    if (host.endsWith('youtube.com') || host === 'youtu.be') {
      // A watch link with `list=` is a single video inside a playlist.
      if (u.searchParams.has('list') && !u.searchParams.has('v')) return true
      if (path.startsWith('/@')) return true
      return /^\/(channel|user|c|playlist|videos|streams)\//.test(path)
    }
    if (host.endsWith('soundcloud.com')) return /\/sets\//.test(path)
    return u.searchParams.has('list') && !u.searchParams.has('v')
  } catch {
    return false
  }
}

/** Friendly site label from a URL's hostname ("www." removed), or null. */
export function siteFromUrl(url: string): string | null {
  try {
    const host = new URL(url).hostname.replace(/^www\./i, '')
    return host || null
  } catch {
    return null
  }
}
