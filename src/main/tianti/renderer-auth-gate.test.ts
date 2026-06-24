import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const repoRoot = process.cwd()

test('renderer auth gate wraps mihomo data providers before they mount', () => {
  const mainSource = readFileSync(join(repoRoot, 'src/renderer/src/main.tsx'), 'utf8')
  const authGateIndex = mainSource.indexOf('<TiantiAuthGate>')
  const groupsProviderIndex = mainSource.indexOf('<GroupsProvider>')
  const rulesProviderIndex = mainSource.indexOf('<RulesProvider>')

  assert.notEqual(authGateIndex, -1)
  assert.ok(authGateIndex < groupsProviderIndex)
  assert.ok(authGateIndex < rulesProviderIndex)
})

test('App does not mount its own auth gate after mihomo hooks have run', () => {
  const appSource = readFileSync(join(repoRoot, 'src/renderer/src/App.tsx'), 'utf8')

  assert.equal(appSource.includes('<TiantiAuthGate>'), false)
})

test('signed-in renderer mounts the TianTi simple app instead of the expert console', () => {
  const mainSource = readFileSync(join(repoRoot, 'src/renderer/src/main.tsx'), 'utf8')

  assert.equal(mainSource.includes("import App from '@renderer/App'"), false)
  assert.match(mainSource, /tianti-simple-app/)
  assert.match(mainSource, /<TianTiSimpleApp \/>/)
})

test('TianTi simple app uses native session and mihomo APIs, not fake account data', () => {
  const simpleAppPath = join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx')

  assert.equal(existsSync(simpleAppPath), true, 'missing TianTi simple app component')

  const simpleAppSource = readFileSync(simpleAppPath, 'utf8')

  for (const token of [
    'useTiantiSession',
    'useAppConfig',
    'useControledMihomoConfig',
    'useGroups',
    'triggerSysProxy',
    'patchMihomoConfig',
    'mihomoChangeProxy',
    'mihomoCloseAllConnections'
  ]) {
    assert.match(simpleAppSource, new RegExp(token))
  }

  assert.equal(simpleAppSource.includes('mock'), false)
  assert.equal(simpleAppSource.includes('fake'), false)
})
test('TianTi desktop UI follows the approved GGDD-style V4 shell', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  for (const token of [
    'grid-cols-[250px_minmax(0,1fr)]',
    '系统代理',
    '虚拟网卡',
    '公告',
    'TianTi官网',
    '联系客服',
    '续费套餐',
    '退出登录',
    '联系邮箱'
  ]) {
    assert.match(simpleAppSource, new RegExp(token))
  }

  const actionAssetDir = join(repoRoot, 'src/renderer/src/assets/tianti-actions')
  for (const fileName of [
    'phone-contact-svgrepo-com.svg',
    'pay-circle-o-svgrepo-com.svg',
    'log-out-svgrepo-com.svg'
  ]) {
    assert.equal(
      existsSync(join(actionAssetDir, fileName)),
      true,
      `missing TianTi action icon: ${fileName}`
    )
  }

  for (const token of [
    "phoneContactIcon from '@renderer/assets/tianti-actions/phone-contact-svgrepo-com.svg'",
    "renewActionIcon from '@renderer/assets/tianti-actions/pay-circle-o-svgrepo-com.svg'",
    "logoutActionIcon from '@renderer/assets/tianti-actions/log-out-svgrepo-com.svg'",
    'TianTiActionIcon',
    'startContent={<TianTiActionIcon src={renewActionIcon} />}',
    'startContent={<TianTiActionIcon src={phoneContactIcon} />}',
    'startContent={<TianTiActionIcon src={logoutActionIcon} />}'
  ]) {
    assert.match(simpleAppSource, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }

  assert.equal(simpleAppSource.includes('startContent={<IoClose />}'), false)
  assert.equal(simpleAppSource.includes('startContent={<MdOpenInNew />}'), false)

  assert.equal(simpleAppSource.includes('欢迎使用 TianTi'), false)
  assert.equal(simpleAppSource.includes('我的订阅情况'), false)
  assert.equal(simpleAppSource.includes('连接情况'), false)
  assert.equal(simpleAppSource.includes('tianti-logo.svg'), false)
  assert.equal(simpleAppSource.includes('节点选择'), false)
  assert.equal(simpleAppSource.includes('当前节点:'), false)
  assert.equal(simpleAppSource.includes('重置:'), false)
  assert.equal(simpleAppSource.includes('账号ID'), false)
})

test('TianTi login UI follows the approved V4 login copy', () => {
  const loginSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-login.tsx'),
    'utf8'
  )
  const markPath = join(repoRoot, 'src/renderer/src/assets/tianti-logo-mark.svg')

  assert.equal(existsSync(markPath), true, 'missing transparent TianTi mark for V4 login')
  assert.match(loginSource, /tianti-logo-mark\.svg/)
  assert.match(loginSource, /h-12/)
  assert.match(loginSource, /grid-cols-\[31%_69%\]/)
  assert.match(loginSource, /grid h-screen w-full grid-cols-\[31%_69%\]/)
  assert.match(loginSource, /h-\[calc\(100%_-_48px\)\].*items-center.*justify-center/s)
  assert.match(loginSource, /跨境网络 快速稳定/)
  assert.doesNotMatch(loginSource, /跨境网络<\/span>\s*<span[^>]*>快速稳定/)
  assert.match(loginSource, /邮箱:/)
  assert.match(loginSource, /密码:/)
  assert.match(loginSource, /IoMdEye/)
  assert.match(loginSource, /IoMdEyeOff/)
  assert.match(loginSource, /passwordVisible \? 'text' : 'password'/)
  assert.match(loginSource, /setPasswordVisible\(\(visible\) => !visible\)/)
  assert.equal(loginSource.includes('使用 TianTi 官网账号进入客户端'), false)
  assert.equal(loginSource.includes('max-w-[420px]'), false)
  assert.equal(loginSource.includes('登录后自动同步你的套餐和节点'), false)
  assert.equal(loginSource.includes('登录并同步'), false)
})
