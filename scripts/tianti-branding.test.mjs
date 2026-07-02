import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import YAML from 'yaml'

const repoRoot = path.resolve(fileURLToPath(new URL('..', import.meta.url)))

async function readText(relativePath) {
  return readFile(path.join(repoRoot, relativePath), 'utf8')
}

test('desktop package metadata is branded as TianTi', async () => {
  const packageJson = JSON.parse(await readText('package.json'))
  const builderConfig = YAML.parse(await readText('electron-builder.yml'))

  assert.equal(packageJson.name, 'tianti-client')
  assert.equal(packageJson.description, 'TianTi desktop client')
  assert.equal(
    packageJson.config.electron_builder_binaries_mirror,
    'https://cdn.npmmirror.com/binaries/electron-builder-binaries/'
  )
  assert.equal(builderConfig.appId, 'online.tianti.client')
  assert.equal(builderConfig.productName, 'TianTi')
  assert.equal(builderConfig.electronDist, 'node_modules/electron/dist')
  assert.equal(builderConfig.protocols.name, 'TianTi URI Scheme')
  assert.match(builderConfig.win.artifactName, /^tianti-windows-/)
  assert.match(builderConfig.nsis.artifactName, /^tianti-windows-/)
  assert.match(builderConfig.mac.artifactName, /^tianti-macos-/)
  assert.equal(builderConfig.linux.executableName, 'tianti')
  assert.equal(builderConfig.linux.desktop.entry.Name, 'TianTi')
  assert.equal(builderConfig.linux.desktop.entry.StartupWMClass, 'tianti')
  assert.equal(builderConfig.linux.desktop.entry.Icon, 'tianti')
  assert.match(builderConfig.linux.artifactName, /^tianti-linux-/)
})

test('visible desktop runtime labels use TianTi branding', async () => {
  const mainSource = await readText('src/main/index.ts')
  const traySource = await readText('src/main/resolve/tray.ts')
  const autoRunSource = await readText('src/main/sys/autoRun.ts')

  assert.match(mainSource, /electronApp\.setAppUserModelId\('online\.tianti\.client'\)/)
  assert.match(traySource, /tray\.setToolTip\(\['TianTi'/)
  assert.match(autoRunSource, /const appName = 'tianti'/)
  assert.match(autoRunSource, /Name=tianti/)
  assert.match(autoRunSource, /Icon=tianti/)
  assert.match(autoRunSource, /StartupWMClass=tianti/)
  assert.match(autoRunSource, /Comment=TianTi/)
})

test('desktop package excludes generated artifacts and local runtime state', async () => {
  const builderConfig = YAML.parse(await readText('electron-builder.yml'))
  const files = builderConfig.files ?? []

  for (const pattern of [
    '!dist/**',
    '!artifacts/**',
    '!runtime/**',
    '!.githooks/**',
    '!.worktrees/**'
  ]) {
    assert.ok(files.includes(pattern), `electron-builder.yml files must include ${pattern}`)
  }
})

test('mac release build refreshes platform-specific runtime resources before packaging', async () => {
  const packageJson = JSON.parse(await readText('package.json'))
  const workflow = await readText('.github/workflows/build.yml')

  assert.equal(
    packageJson.scripts['build:mac'],
    'pnpm run prepare --${npm_config_target_arch:-$npm_config_arch} && electron-vite build && electron-builder --publish never --mac'
  )
  assert.equal(
    packageJson.scripts['build:mac:dev'],
    'pnpm run prepare:dev && electron-vite build && electron-builder --publish never --mac'
  )
  assert.doesNotMatch(workflow, /pnpm build:mac --\$\{\{\s*matrix\.arch\s*\}\}/)
  assert.match(workflow, /npm_config_target_arch: \$\{\{\s*matrix\.arch\s*\}\}/)
  assert.match(workflow, /pnpm build:mac/)
})

test('mac pkg explicitly installs the privileged helper scripts required for proxy control', async () => {
  const builderConfig = YAML.parse(await readText('electron-builder.yml'))
  const preinstall = await readText('build/pkg-scripts/preinstall')
  const postinstall = await readText('build/pkg-scripts/postinstall')

  assert.equal(builderConfig.pkg.scripts, 'pkg-scripts')
  assert.equal(builderConfig.pkg.allowAnywhere, false)
  assert.equal(builderConfig.pkg.allowCurrentUserHome, false)
  assert.match(preinstall, /party\.mihomo\.helper/)
  assert.match(postinstall, /\/Library\/PrivilegedHelperTools\/party\.mihomo\.helper/)
  assert.match(postinstall, /launchctl[\s\S]*party\.mihomo\.helper/)
})

test('release download and auto-update filenames match TianTi artifact names', async () => {
  const autoUpdaterSource = await readText('src/main/resolve/autoUpdater.ts')
  const versionUtilsSource = await readText('scripts/version-utils.mjs')
  const copyLegacySource = await readText('scripts/copy-legacy-artifacts.mjs')

  assert.doesNotMatch(autoUpdaterSource, /clash-party-(windows|macos|catalina)-/)
  assert.match(autoUpdaterSource, /tianti-windows-/)
  assert.match(autoUpdaterSource, /tianti-macos-/)
  assert.match(autoUpdaterSource, /tianti-catalina-/)

  assert.doesNotMatch(versionUtilsSource, /clash-party-(windows|macos|catalina|linux)-/)
  assert.match(versionUtilsSource, /tianti-windows-/)
  assert.match(versionUtilsSource, /tianti-macos-/)
  assert.match(versionUtilsSource, /tianti-catalina-/)
  assert.match(versionUtilsSource, /tianti-linux-/)

  assert.match(copyLegacySource, /file\.includes\('tianti-'\)/)
  assert.match(copyLegacySource, /file\.replace\('tianti-', 'clash-party-'\)/)
  assert.match(copyLegacySource, /file\.replace\('tianti-', 'mihomo-party-'\)/)
})
