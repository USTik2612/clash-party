export function shouldRunBlindMihomoProcessCleanup(
  env: Record<string, string | undefined> = process.env
): boolean {
  return env.TIANTI_ALLOW_BLIND_MIHOMO_CLEANUP === 'true'
}