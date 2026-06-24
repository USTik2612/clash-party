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
