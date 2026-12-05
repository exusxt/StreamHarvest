const { chmod, rename, writeFile } = require('node:fs/promises')
const { join } = require('node:path')

module.exports = async function addLinuxLauncher(context) {
  if (context.electronPlatformName !== 'linux') return

  const executable = join(context.appOutDir, context.packager.executableName)
  const originalExecutable = `${executable}.bin`
  await rename(executable, originalExecutable)
  await writeFile(
    executable,
    `#!/bin/sh
set -eu
binary="$(dirname "$0")/${context.packager.executableName}.bin"
# Direct AppImage launches do not receive the sandbox flag from the desktop entry.
if [ -n "\${APPIMAGE:-}" ]; then
  exec "$binary" --no-sandbox "$@"
fi
exec "$binary" "$@"
`,
    { mode: 0o755 }
  )
  await chmod(executable, 0o755)
}
