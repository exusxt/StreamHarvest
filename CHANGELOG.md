# Changelog

All notable changes to StreamHarvest.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [v1.1.1] - 2026-12-07

### Fixed

- Library entries of playlists downloaded before v1.1.0 still showed only their first file: the remaining tracks are recovered from the playlist's folder on disk and appear in the player's track list
- A playlist entry whose only recorded file sits in the downloads folder is resolved back to its own folder

## [v1.1.0] - 2026-12-06

### Added

- Playlist-aware library player: pick any downloaded track, step to the previous/next one and auto-advance when a video ends
- Track lists in the embedded web player, including per-track Save links
- Playlist track metadata in the web library feed and a new `library:tracks` API

### Fixed

- Playlist downloads only ever played their first file in the library player on desktop and web
- Media indexes shifted after a playlist file was deleted, and out-of-range indexes fell back to the first video instead of failing cleanly
- Deleting a playlist entry silently did nothing when one of its files was outside the downloads folder
- Re-downloading a subset of a playlist replaced the entry's recorded files with that subset
- Pausing, cancelling or schedule-pausing a download released its concurrency slot twice and could exceed the configured limit
- The download manager could report itself idle while yt-dlp was still running
- Queued downloads were lost on quit, interrupted downloads came back stuck at "downloading", and restored jobs lost their format and playlist options
- Bulk import, drag-and-drop import and the web add form downloaded a whole playlist from a watch URL that merely contained a `list=` parameter
- The web server kept the old interface binding after switching between localhost and LAN mode
- Hotkey and `streamharvest://` links were ignored when the Home screen was already open; clipboard text is now reduced to its first URL
- "Select all" on playlists longer than the 500-entry preview downloaded the entire playlist instead of the selected range
- Fallback file resolution could store a subtitle, `.info.json` or thumbnail as an entry's media file
- Follow checks marked videos as seen before they were queued, so a failed queue attempt dropped them permanently

[Compare v1.0.2...v1.1.0](https://github.com/exusxt/StreamHarvest/compare/v1.0.2...v1.1.0)
## [v1.0.2] - 2026-12-05

### Fixed

- Pass the Linux AppImage sandbox compatibility flag from the executable wrapper, including direct launches

[Compare v1.0.1...v1.0.2](https://github.com/exusxt/StreamHarvest/compare/v1.0.1...v1.0.2)

## [v1.0.1] - 2026-12-05

### Fixed

- Launch AppImages directly on Linux without the invalid SUID sandbox helper abort

[Compare v1.0.0...v1.0.1](https://github.com/exusxt/StreamHarvest/compare/v1.0.0...v1.0.1)

## [v1.0.0] - 2026-12-05

### Added

- Final 1.0 localization foundation with 16 supported locales, OS-locale detection, RTL layout, native language names and English fallback
- Locale-aware dates and byte formatting across the desktop interface
- Final cross-platform release validation and localization checks

### Changed

- Complete the v1.0 polish pass across the library, web interface, settings and documentation

[Compare v0.10.0...v1.0.0](https://github.com/exusxt/StreamHarvest/compare/v0.10.0...v1.0.0)

## [v0.10.0] - 2026-10-22

### Added

- Add opt-in local web interface with API and embedded UI

[Compare v0.9.6...v0.10.0](https://github.com/exusxt/StreamHarvest/compare/v0.9.6...v0.10.0)

## [v0.9.6] - 2026-10-22

### Fixed

- Repair player modal markup and enlarge to near full window

[Compare v0.9.5...v0.9.6](https://github.com/exusxt/StreamHarvest/compare/v0.9.5...v0.9.6)

## [v0.9.5] - 2026-10-22

### Fixed

- Enlarge embedded player to near full window

[Compare v0.9.4...v0.9.5](https://github.com/exusxt/StreamHarvest/compare/v0.9.4...v0.9.5)

## [v0.9.4] - 2026-10-21

### Added

- Collect all playlist files for embedded playback

[Compare v0.9.3...v0.9.4](https://github.com/exusxt/StreamHarvest/compare/v0.9.3...v0.9.4)

## [v0.9.3] - 2026-10-21

### Fixed

- Use registerStreamProtocol for reliable media seeking

[Compare v0.9.2...v0.9.3](https://github.com/exusxt/StreamHarvest/compare/v0.9.2...v0.9.3)

## [v0.9.2] - 2026-10-21

### Fixed

- Stream local media via net.fetch for embedded player

[Compare v0.9.1...v0.9.2](https://github.com/exusxt/StreamHarvest/compare/v0.9.1...v0.9.2)

## [v0.9.1] - 2026-10-21

### Added

- Embedded in-app video playback

[Compare v0.9.0...v0.9.1](https://github.com/exusxt/StreamHarvest/compare/v0.9.0...v0.9.1)

## [v0.9.0] - 2026-10-21

### Added

- Media library with search, filters and storage stats

[Compare v0.8.0...v0.9.0](https://github.com/exusxt/StreamHarvest/compare/v0.8.0...v0.9.0)

## [v0.8.0] - 2026-10-21

### Added

- Download scheduling with time windows and per-window speed limits

[Compare v0.7.0...v0.8.0](https://github.com/exusxt/StreamHarvest/compare/v0.7.0...v0.8.0)

## [v0.7.0] - 2026-10-15

### Added

- Follow channels and playlists with background new-video checks

### Infra

- Phase 5 roadmap and landing page follow preview
- Use a neutral example.com URL in the preview mockup

[Compare v0.6.1...v0.7.0](https://github.com/exusxt/StreamHarvest/compare/v0.6.1...v0.7.0)

## [v0.6.1] - 2026-08-24

### Fixed

- Install ffprobe with managed ffmpeg and stop passing a bogus --ffmpeg-location

[Compare v0.6.0...v0.6.1](https://github.com/exusxt/StreamHarvest/compare/v0.6.0...v0.6.1)

## [v0.6.0] - 2026-08-22

### Added

- Automatic yt-dlp background updates with engine lock and opt-out setting

### Infra

- Interactive app replica in hero — real chrome, 3 switchable screens, live theme menu

[Compare v0.5.0...v0.6.0](https://github.com/exusxt/StreamHarvest/compare/v0.5.0...v0.6.0)

## [v0.5.0] - 2026-08-22

### Added

- Playlist subfolders, protocol links, network resilience, tray & update fixes
- GitHub Pages landing page

### Infra

- Fix nav download button text color (specificity override)
- Rebuild landing page as interactive Gallery Glass site
- Restyle landing page in Gallery Glass theme

[Compare v0.4.0...v0.5.0](https://github.com/exusxt/StreamHarvest/compare/v0.4.0...v0.5.0)

## [v0.4.0] - 2026-08-11

### Added

- I18n (DE/EN), onboarding tutorial, global hotkey, settings sync

[Compare v0.3.3...v0.4.0](https://github.com/exusxt/StreamHarvest/compare/v0.3.3...v0.4.0)

## [v0.3.3] - 2026-08-11

### Added

- Phase 3 media quality (embed metadata/thumbnail, remux, subtitles, folder layouts)

[Compare v0.3.2...v0.3.3](https://github.com/exusxt/StreamHarvest/compare/v0.3.2...v0.3.3)

## [v0.3.2] - 2026-08-11

### Fixed

- Robust portable update replace (unicode-safe bat, logging, pid wait)

### Infra

- Bump setup-node to v7 (fixes punycode deprecation warning)
- Bump upload-artifact to v7 (Node 24 runtime)

[Compare v0.3.1...v0.3.2](https://github.com/exusxt/StreamHarvest/compare/v0.3.1...v0.3.2)

## [v0.3.1] - 2026-08-11

### Fixed

- Playlist selection UI and add it to the clipboard tray

[Compare v0.3.0...v0.3.1](https://github.com/exusxt/StreamHarvest/compare/v0.3.0...v0.3.1)

## [v0.3.0] - 2026-08-11

### Added

- Playlist video selection and drag-and-drop URL import

[Compare v0.2.0...v0.3.0](https://github.com/exusxt/StreamHarvest/compare/v0.2.0...v0.3.0)

## [v0.2.0] - 2026-08-11

### Added

- Clipboard link tray, system tray, notifications, queue reorder, batch import and theme gallery

[Compare v0.1.4...v0.2.0](https://github.com/exusxt/StreamHarvest/compare/v0.1.4...v0.2.0)

## [v0.1.4] - 2026-08-11

### Fixed

- Build Windows for arm64 like mac and linux, and arch-qualify installer names

[Compare v0.1.3...v0.1.4](https://github.com/exusxt/StreamHarvest/compare/v0.1.3...v0.1.4)

## [v0.1.3] - 2026-08-11

### Added

- Automatic app updates: check on startup, toast with download progress, and one-click restart to install (electron-updater for installers, self-update for portable builds)

[Compare v0.1.2...v0.1.3](https://github.com/exusxt/StreamHarvest/compare/v0.1.2...v0.1.3)

## [v0.1.2] - 2026-08-11

### Fixed

- Black taskbar icon by shipping a proper .ico and window icon

[Compare v0.1.1...v0.1.2](https://github.com/exusxt/StreamHarvest/compare/v0.1.1...v0.1.2)

## [v0.1.1] - 2026-08-09

### Fixed

- Cross-platform engine binaries and macOS ffmpeg guidance

[Compare v0.1.0...v0.1.1](https://github.com/exusxt/StreamHarvest/compare/v0.1.0...v0.1.1)

## [v0.1.0] - 2026-08-09

### Added

- Paste a URL and fetch rich metadata (title, thumbnail, duration, available formats)
- Quality picker: six presets plus an individual-format dropdown
- Download with live progress bar, speed and ETA
- Pause, resume and cancel with `.part` cleanup
- Output folder setting with auto-create
- yt-dlp check and one-click auto-download/update
- Bundled ffmpeg management (download, update, remove) with audio-extraction presets
- Download history with re-download and reveal-in-folder actions
- Resolve the real on-disk file even when yt-dlp reports a differently-sanitized name
- Fourteen themes including the Gallery Glass family with gallery backgrounds
- Portable and installer builds

### Infra

- Initial release pipeline: CI and tag-triggered multi-platform build and publish
