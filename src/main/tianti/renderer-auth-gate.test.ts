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
    'patchControledMihomoConfig',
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
    'AiOutlineLogout',
    'AiOutlinePayCircle',
    'MdOutlineContactPhone',
    "from 'react-icons/ai'",
    "from 'react-icons/md'",
    'startContent={<AiOutlinePayCircle',
    'startContent={<MdOutlineContactPhone',
    'startContent={<AiOutlineLogout'
  ]) {
    assert.match(simpleAppSource, new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
  }

  assert.equal(simpleAppSource.includes('startContent={<IoClose />}'), false)
  assert.equal(simpleAppSource.includes('startContent={<MdOpenInNew />}'), false)
  assert.equal(simpleAppSource.includes('WebkitMask'), false)
  assert.equal(simpleAppSource.includes('mask: `url('), false)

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
  const brandPanelSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-auth-brand-panel.tsx'),
    'utf8'
  )
  const markPath = join(repoRoot, 'src/renderer/src/assets/tianti-logo-mark.svg')

  assert.equal(existsSync(markPath), true, 'missing transparent TianTi mark for V4 login')
  assert.match(loginSource, /TianTiAuthBrandPanel/)
  assert.match(brandPanelSource, /tianti-logo-mark\.svg/)
  assert.match(loginSource, /h-12/)
  assert.match(loginSource, /grid-cols-\[31%_69%\]/)
  assert.match(loginSource, /grid h-screen w-full grid-cols-\[31%_69%\]/)
  assert.match(loginSource, /h-\[calc\(100%_-_48px\)\].*items-center.*justify-center/s)
  assert.match(brandPanelSource, /跨境网络 快速稳定/)
  assert.doesNotMatch(brandPanelSource, /跨境网络<\/span>\s*<span[^>]*>快速稳定/)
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

test('TianTi login inputs keep white fields with readable dark typed text', () => {
  const loginSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-login.tsx'),
    'utf8'
  )

  assert.match(loginSource, /data-\[slot=input-wrapper\]:!bg-white/)
  assert.match(loginSource, /data-\[slot=input\]:!text-\[#142033\]/)
  assert.match(loginSource, /data-\[slot=input\]:placeholder:!text-\[#7b8493\]/)
  assert.match(loginSource, /caret-\[#0e2948\]/)
  assert.doesNotMatch(loginSource, /data-\[slot=input-wrapper\]:!bg-\[#0e2948\]/)
})

test('TianTi signed-out auth stays inside the app for login register and forgot password', () => {
  const loginSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-login.tsx'),
    'utf8'
  )
  const authGateSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-auth-gate.tsx'),
    'utf8'
  )
  const authRoutesPath = join(repoRoot, 'src/renderer/src/routes/tianti-auth-routes.tsx')
  const registerPath = join(repoRoot, 'src/renderer/src/components/tianti/tianti-register.tsx')
  const forgotPasswordPath = join(
    repoRoot,
    'src/renderer/src/components/tianti/tianti-forgot-password.tsx'
  )

  assert.equal(existsSync(authRoutesPath), true, 'missing TianTi auth route switch')
  assert.equal(existsSync(registerPath), true, 'missing TianTi register route view')
  assert.equal(existsSync(forgotPasswordPath), true, 'missing TianTi forgot-password route view')

  const authRoutesSource = readFileSync(authRoutesPath, 'utf8')
  const registerSource = readFileSync(registerPath, 'utf8')
  const forgotPasswordSource = readFileSync(forgotPasswordPath, 'utf8')

  assert.equal(loginSource.includes('openExternal(profile.urls.register)'), false)
  assert.equal(loginSource.includes('openExternal(profile.urls.forgot_password)'), false)
  assert.match(loginSource, /useNavigate/)
  assert.match(authGateSource, /TiantiAuthRoutes/)
  assert.match(authRoutesSource, /path="\/login"/)
  assert.match(authRoutesSource, /path="\/register"/)
  assert.match(authRoutesSource, /path="\/forgetpassword"/)
  assert.match(registerSource, /返回登录/)
  assert.match(registerSource, /email/i)
  assert.match(registerSource, /invite/i)
  assert.match(forgotPasswordSource, /返回登录/)
  assert.match(forgotPasswordSource, /email/i)
})

test('TianTi register and forgot-password preserve the same left brand panel as login', () => {
  const registerSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-register.tsx'),
    'utf8'
  )
  const forgotPasswordSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-forgot-password.tsx'),
    'utf8'
  )
  const brandPanelSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-auth-brand-panel.tsx'),
    'utf8'
  )

  for (const source of [registerSource, forgotPasswordSource]) {
    assert.match(source, /TianTiAuthBrandPanel/)
    assert.match(source, /profile=\{state\?\.profile\}/)
  }
  assert.match(brandPanelSource, /联系邮箱/)
  assert.match(brandPanelSource, /版本号/)
})

test('TianTi register view marks invite optional and keeps return-login in the title bar', () => {
  const registerSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-register.tsx'),
    'utf8'
  )

  assert.match(registerSource, /没有可不填/)
  assert.match(registerSource, /placeholder="没有可不填"/)
  assert.ok(
    registerSource.indexOf('返回登录') < registerSource.indexOf('<span>注册</span>'),
    '返回登录 must sit to the left of the title-bar 注册 label'
  )
  assert.match(registerSource, /type="submit" className="mt-1 h-\[42px\] w-full/)
  assert.doesNotMatch(registerSource, /mt-1 flex items-center justify-between/)
})

test('TianTi register email code button starts a 60 second disabled countdown', () => {
  const registerSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-register.tsx'),
    'utf8'
  )

  assert.match(registerSource, /emailCodeCooldown/)
  assert.match(registerSource, /setEmailCodeCooldown\(60\)/)
  assert.match(registerSource, /emailCodeCooldown > 0/)
  assert.match(registerSource, /\$\{emailCodeCooldown\}s`\s*:\s*'发送验证码'/)
})

test('TianTi register and forgot-password forms tell users when passwords differ', () => {
  const registerSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-register.tsx'),
    'utf8'
  )
  const forgotPasswordSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-forgot-password.tsx'),
    'utf8'
  )

  for (const source of [registerSource, forgotPasswordSource]) {
    assert.match(source, /两次输入的密码不一致/)
    assert.match(source, /passwordMismatchMessage/)
    assert.match(source, /password !== confirmPassword/)
  }
})

test('TianTi register displays gateway validation messages instead of a generic code error', () => {
  const sessionHookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-tianti-session.tsx'),
    'utf8'
  )

  assert.match(sessionHookSource, /function getActionErrorMessage/)
  assert.match(sessionHookSource, /typeof error === 'string'/)
  assert.match(sessionHookSource, /catch \(error\)/)
  assert.match(sessionHookSource, /getActionErrorMessage\(error,\s*'注册失败，请检查验证码或稍后重试'\)/)
})

test('TianTi login displays localized gateway errors instead of English fallback text', () => {
  const gatewayClientSource = readFileSync(
    join(repoRoot, 'src/main/tianti/gateway-client.ts'),
    'utf8'
  )
  const sessionHookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-tianti-session.tsx'),
    'utf8'
  )

  assert.match(gatewayClientSource, /请求失败，请稍后重试/)
  assert.doesNotMatch(gatewayClientSource, /Gateway request failed/)
  assert.match(sessionHookSource, /catch \(error\)/)
  assert.match(sessionHookSource, /getActionErrorMessage\(error,\s*'登录失败，请检查账号密码或稍后重试'\)/)
})

test('TianTi login supports remembered credentials through bounded IPC', () => {
  const loginSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-login.tsx'),
    'utf8'
  )
  const rendererIpcSource = readFileSync(join(repoRoot, 'src/renderer/src/utils/ipc.ts'), 'utf8')
  const runtimeSource = readFileSync(join(repoRoot, 'src/main/tianti/runtime.ts'), 'utf8')
  const preloadSource = readFileSync(join(repoRoot, 'src/preload/index.ts'), 'utf8')
  const ipcSource = readFileSync(join(repoRoot, 'src/main/utils/ipc.ts'), 'utf8')
  const credentialsStorePath = join(repoRoot, 'src/main/tianti/credentials-store.ts')

  assert.equal(existsSync(credentialsStorePath), true, 'missing TianTi credentials store')
  assert.match(loginSource, /记住密码/)
  assert.match(loginSource, /rememberPassword/)
  assert.match(loginSource, /loadRememberedCredentials/)
  assert.match(loginSource, /saveRememberedCredentials/)
  assert.match(loginSource, /clearRememberedCredentials/)
  assert.match(loginSource, /type="checkbox"/)
  assert.match(loginSource, /tianti-login-remember-control/)
  assert.match(loginSource, /peer-checked:bg-\[#0e2948\]/)
  assert.match(loginSource, /remember-row/)
  assert.ok(
    loginSource.indexOf('remember-row') < loginSource.indexOf('type="submit"'),
    'remember-password row should sit above the login button'
  )
  assert.match(loginSource, /autoComplete="current-password"/)

  for (const source of [rendererIpcSource, runtimeSource, preloadSource, ipcSource]) {
    assert.match(source, /tiantiLoadRememberedCredentials/)
    assert.match(source, /tiantiSaveRememberedCredentials/)
    assert.match(source, /tiantiClearRememberedCredentials/)
  }

  const credentialsStoreSource = readFileSync(credentialsStorePath, 'utf8')
  assert.match(credentialsStoreSource, /safeStorage/)
  assert.match(credentialsStoreSource, /encryptString/)
  assert.match(credentialsStoreSource, /decryptString/)
})

test('TianTi forgot-password view keeps return-login in the title bar and shows reset success', () => {
  const forgotPasswordSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-forgot-password.tsx'),
    'utf8'
  )

  assert.ok(
    forgotPasswordSource.indexOf('返回登录') < forgotPasswordSource.indexOf('<span>忘记密码</span>'),
    '返回登录 must sit to the left of the title-bar 忘记密码 label'
  )
  assert.match(forgotPasswordSource, /resetSuccessMessage/)
  assert.match(forgotPasswordSource, /密码重置成功，请返回登录/)
  assert.doesNotMatch(forgotPasswordSource, /className="mt-\[14px\][^"]*返回登录/s)
})

test('TianTi forgot-password email code button starts a 60 second disabled countdown', () => {
  const forgotPasswordSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-forgot-password.tsx'),
    'utf8'
  )

  assert.match(forgotPasswordSource, /emailCodeCooldown/)
  assert.match(forgotPasswordSource, /setEmailCodeCooldown\(60\)/)
  assert.match(forgotPasswordSource, /emailCodeCooldown > 0/)
  assert.match(forgotPasswordSource, /\$\{emailCodeCooldown\}s`\s*:\s*'发送验证码'/)
  assert.match(forgotPasswordSource, /bg-\[#e3e7ee\] text-\[#8b94a3\]/)
})

test('TianTi signed-in account views show renewal copy for unavailable subscriptions', () => {
  const accountPanelSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-account-panel.tsx'),
    'utf8'
  )
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(accountPanelSource, /订阅过期请续费/)
  assert.match(accountPanelSource, /formatAccountExpiry\(account\)/)
  assert.doesNotMatch(accountPanelSource, /\{asText\(account\.expired_at\)\}/)
  assert.match(simpleAppSource, /订阅过期请续费/)
  assert.match(simpleAppSource, /formatAccountExpiry\(account\)/)
  assert.doesNotMatch(simpleAppSource, /const expireText = formatDate\(account\.expired_at\)/)
})

test('TianTi refresh updates account state without remounting the signed-in shell', () => {
  const sessionHookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-tianti-session.tsx'),
    'utf8'
  )
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(sessionHookSource, /refreshState:\s*\(options\?:\s*\{\s*silent\?:\s*boolean\s*\}\)/)
  assert.match(sessionHookSource, /const shouldShowLoading = !options\?\.silent && !stateRef\.current/)
  assert.match(simpleAppSource, /refreshState\(\{\s*silent:\s*true\s*\}\)/)
})

test('TianTi announcement strip scrolls long native announcements instead of clipping them', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )
  const cssSource = readFileSync(join(repoRoot, 'src/renderer/src/assets/main.css'), 'utf8')

  assert.match(simpleAppSource, /tianti-announcement-marquee/)
  assert.match(simpleAppSource, /tianti-announcement-marquee__content/)
  assert.match(cssSource, /@keyframes tianti-marquee/)
  assert.match(cssSource, /\.tianti-announcement-marquee__content/)
  assert.doesNotMatch(simpleAppSource, /<span className="min-w-0 truncate text-sm text-\[#ff3855\]">\{announcementText\}<\/span>/)
})

test('TianTi node and toggle controls preserve text while busy to avoid flicker', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(simpleAppSource, /aria-busy=\{busyKey === key\}/)
  assert.match(simpleAppSource, /min-w-\[42px\] text-right/)
  assert.doesNotMatch(simpleAppSource, /\? '切换中' : status/)
  assert.match(simpleAppSource, /transition-\[background-color,border-color,transform,opacity\]/)
  assert.match(simpleAppSource, /active:scale-\[0\.98\]/)
})

test('TianTi global mode keeps GLOBAL aligned with the selected display node', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )
  const nodeOptionsSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-node-options.ts'),
    'utf8'
  )

  assert.match(nodeOptionsSource, /groupNames: string\[\]/)
  assert.match(simpleAppSource, /node\.groupNames/)
  assert.match(simpleAppSource, /handleProxyChange\(node\.groupNames, node\.proxy\.name\)/)
  assert.match(nodeOptionsSource, /getTiantiGlobalProxyName/)
  assert.match(simpleAppSource, /const globalProxyName = getTiantiGlobalProxyName\(nodeOptions\)/)
  assert.match(simpleAppSource, /mihomoChangeProxy\('GLOBAL', globalProxyName\)/)
})

test('TianTi refresh button runs real mihomo delay checks for visible nodes', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(simpleAppSource, /mihomoProxyDelay/)
  assert.match(simpleAppSource, /Promise\.allSettled/)
  assert.match(simpleAppSource, /nodeOptions\.map\(\(node\) => mihomoProxyDelay\(node\.proxy\.name\)\)/)
})

test('TianTi TUN switch has optimistic visual state while native permissions are pending', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(simpleAppSource, /optimisticTunEnabled/)
  assert.match(simpleAppSource, /setOptimisticTunEnabled\(nextEnabled\)/)
  assert.match(simpleAppSource, /const displayedTunEnabled = optimisticTunEnabled \?\? tunEnabled/)
  assert.match(simpleAppSource, /toggleClass\(displayedTunEnabled\)/)
})

test('TianTi tray right-click menu exposes only user-safe window and quit actions', () => {
  const traySource = readFileSync(join(repoRoot, 'src/main/resolve/tray.ts'), 'utf8')

  assert.match(traySource, /buildUserTrayContextMenuTemplate/)
  assert.match(traySource, /id:\s*'show'/)
  assert.match(traySource, /id:\s*'quit'/)
  assert.match(traySource, /Menu\.buildFromTemplate\(buildUserTrayContextMenuTemplate\(\)\)/)

  const menuTemplateMatch = traySource.match(
    /const buildUserTrayContextMenuTemplate[\s\S]*?^}\n/m
  )
  assert.ok(menuTemplateMatch, 'missing user tray context menu template')
  const menuTemplateSource = menuTemplateMatch[0]

  for (const hiddenId of [
    'show-floating',
    'rule',
    'global',
    'direct',
    'systemProxy',
    'tun',
    'proxyGroups',
    'profiles',
    'openDirectories',
    'copyenv',
    'restart',
    'quitWithoutCore'
  ]) {
    assert.doesNotMatch(menuTemplateSource, new RegExp(`id:\\s*'${hiddenId}'`))
  }
})

test('TianTi TUN switch keeps the requested visual state until backend confirmation', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )

  assert.match(simpleAppSource, /if \(optimisticTunEnabled !== null && tunEnabled === optimisticTunEnabled\)/)
  assert.match(simpleAppSource, /setOptimisticTunEnabled\(null\)/)
  assert.match(simpleAppSource, /const nextEnabled = !displayedTunEnabled/)
  const handleTunToggleMatch = simpleAppSource.match(
    /const handleTunToggle = useCallback\([\s\S]*?\n  }, \[displayedTunEnabled/
  )
  assert.ok(handleTunToggleMatch, 'missing bounded TUN toggle handler')
  const handleTunToggleSource = handleTunToggleMatch[0]
  const finallyBlocks = handleTunToggleSource.match(/finally\s*\{[\s\S]*?\n    \}/g) ?? []
  assert.ok(finallyBlocks.length > 0, 'TUN toggle handler must release busy state in finally')
  for (const finallyBlock of finallyBlocks) {
    assert.doesNotMatch(finallyBlock, /setOptimisticTunEnabled\(null\)/)
  }
})

test('TianTi mode changes avoid duplicate mihomo mode patches that add latency', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )
  const controledConfigSource = readFileSync(
    join(repoRoot, 'src/main/config/controledMihomo.ts'),
    'utf8'
  )

  assert.match(controledConfigSource, /await patchMihomoConfig\(patch\)/)
  assert.match(simpleAppSource, /await patchControledMihomoConfig\(\{\s*mode\s*\}\)/)
  assert.doesNotMatch(simpleAppSource, /await patchMihomoConfig\(\{\s*mode\s*\}\)/)
})

test('TianTi signed-in web actions use authenticated portal handoff instead of plain external links', () => {
  const simpleAppSource = readFileSync(
    join(repoRoot, 'src/renderer/src/components/tianti/tianti-simple-app.tsx'),
    'utf8'
  )
  const hookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-tianti-session.tsx'),
    'utf8'
  )
  const runtimeSource = readFileSync(join(repoRoot, 'src/main/tianti/runtime.ts'), 'utf8')
  const ipcSource = readFileSync(join(repoRoot, 'src/renderer/src/utils/ipc.ts'), 'utf8')

  assert.match(hookSource, /openAuthenticatedExternal/)
  assert.match(ipcSource, /tiantiOpenAuthenticatedExternal/)
  assert.match(runtimeSource, /tiantiOpenAuthenticatedExternal/)
  assert.match(simpleAppSource, /openAuthenticatedExternal\(profile\.urls\.renew\)/)
  assert.match(simpleAppSource, /openAuthenticatedExternal\(profile\.urls\.support\)/)
  assert.match(simpleAppSource, /openAuthenticatedExternal\(portalUrl\)/)
  assert.match(simpleAppSource, /aria-label="打开TianTi官网"/)
  assert.match(runtimeSource, /const handoff = await createService\(\)\.createWebHandoff/)
  assert.match(runtimeSource, /tianti-open-authenticated-external handoff/)
  assert.match(runtimeSource, /catch \(error\)/)
  assert.match(runtimeSource, /tianti-open-authenticated-external failed/)
  assert.doesNotMatch(runtimeSource, /tianti-open-authenticated-external fallback/)
})

test('smoke screenshot capture records visible page text for AWS assertions', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  assert.match(windowSource, /executeJavaScript\('document\.body\?\.innerText/)
  assert.match(windowSource, /page-text /)
})

test('smoke screenshot capture records arm and timer diagnostics for AWS timeouts', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  assert.match(windowSource, /smoke-arm /)
  assert.match(windowSource, /smoke-timer-fired /)
  assert.match(windowSource, /window-destroyed=/)
})

test('smoke action queue can drive bounded AWS UI checks before capture', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  for (const token of [
    'TIANTI_SMOKE_ACTIONS_JSON',
    'runSmokeActions',
    'smoke-action-start',
    'smoke-action-ok',
    'clickText',
    'assertText',
    'assertInvokePath',
    'invoke'
  ]) {
    assert.match(windowSource, new RegExp(token))
  }

  assert.match(windowSource, /window\.electron\.ipcRenderer\.invoke/)
})

test('smoke action queue can verify proxied outbound IP through safe IPC', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  assert.match(windowSource, /channel\?:/)
  for (const channel of [
    'getAppConfig',
    'getControledMihomoConfig',
    'tiantiGetState',
    'fetchIPInfo'
  ]) {
    assert.match(windowSource, new RegExp(`'${channel}'`))
  }
  assert.match(windowSource, /notEquals\?: unknown/)
  assert.match(windowSource, /'fetchIPInfo'/)
  assert.match(windowSource, /hasOwnProperty\.call\(action, 'notEquals'\)/)
})

test('real TUN smoke actions can patch only mihomo mode and TUN config through bounded IPC', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  assert.match(windowSource, /'patchControledMihomoConfig'/)
  assert.match(windowSource, /'patchMihomoConfig'/)
  assert.doesNotMatch(windowSource, /'triggerSysProxy'/)
  assert.doesNotMatch(windowSource, /'restartAsAdmin'/)
  assert.doesNotMatch(windowSource, /'requestTunPermissions'/)
})

test('smoke clickText waits for clickable controls instead of disabled busy controls', () => {
  const windowSource = readFileSync(join(repoRoot, 'src/main/window.ts'), 'utf8')

  assert.match(windowSource, /isClickableTextElement/)
  assert.match(windowSource, /disabled/)
  assert.match(windowSource, /aria-disabled/)
  assert.match(windowSource, /findTextElement\(text\)\.find\(isClickableTextElement\)/)
})

test('controlled mihomo patch waits for SWR revalidation before releasing TianTi UI busy state', () => {
  const hookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-controled-mihomo-config.tsx'),
    'utf8'
  )

  assert.match(hookSource, /finally\s*\{\s*await mutateControledMihomoConfig\(\)/s)
  assert.doesNotMatch(hookSource, /finally\s*\{\s*mutateControledMihomoConfig\(\)/s)
})

test('app config patch waits for SWR revalidation before releasing TianTi system proxy busy state', () => {
  const hookSource = readFileSync(
    join(repoRoot, 'src/renderer/src/hooks/use-app-config.tsx'),
    'utf8'
  )

  assert.match(hookSource, /finally\s*\{\s*await mutate\(\)/s)
  assert.doesNotMatch(hookSource, /finally\s*\{\s*mutate\(\)/s)
})

test('smoke evidence records TianTi external link targets while preserving normal openExternal', () => {
  const runtimeSource = readFileSync(join(repoRoot, 'src/main/tianti/runtime.ts'), 'utf8')

  assert.match(runtimeSource, /tianti-open-external /)
  assert.match(runtimeSource, /shell\.openExternal\(url\)/)
})

test('TianTi groups refresh after the mihomo core startup signal', () => {
  const groupsSource = readFileSync(join(repoRoot, 'src/renderer/src/hooks/use-groups.tsx'), 'utf8')
  const preloadSource = readFileSync(join(repoRoot, 'src/preload/index.ts'), 'utf8')

  assert.match(groupsSource, /ipcRenderer\.on\('groupsUpdated'/)
  assert.match(groupsSource, /ipcRenderer\.on\('core-started'/)
  assert.match(groupsSource, /removeListener\('core-started'/)
  assert.match(preloadSource, /'core-started'/)
})
