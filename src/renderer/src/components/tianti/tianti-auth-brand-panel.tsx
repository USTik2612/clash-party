import logoMark from '@renderer/assets/tianti-logo-mark.svg'

interface TianTiAuthBrandPanelProps {
  profile?: {
    support?: { email?: string }
    version?: { current?: string }
  }
}

const TianTiAuthBrandPanel: React.FC<TianTiAuthBrandPanelProps> = ({ profile }) => {
  return (
    <section className="app-drag relative flex min-w-0 flex-col items-center overflow-hidden bg-[#0e2948] px-[18px] pb-[18px] pt-[34px] text-[#ede9dc]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_22%_76%,rgba(237,235,224,0.18),transparent_16%),radial-gradient(circle_at_74%_24%,rgba(255,255,255,0.12),transparent_13%),linear-gradient(135deg,transparent_0_56%,rgba(237,235,224,0.07)_56%_57%,transparent_57%)]" />
      <div className="pointer-events-none absolute bottom-[78px] left-[-18%] right-[-18%] h-[170px] bg-[linear-gradient(34deg,transparent_44%,rgba(237,235,224,0.46)_45%,transparent_46%),linear-gradient(154deg,transparent_40%,rgba(237,235,224,0.4)_41%,transparent_42%)] opacity-35" />

      <div className="relative z-[1] flex flex-col items-center">
        <img src={logoMark} alt="TianTi" className="h-24 w-24 object-contain" />
        <div className="mt-[14px] text-[27px] font-semibold leading-8">TianTi</div>
        <div className="mt-2 max-w-full whitespace-nowrap text-center text-[18px] leading-[1.22]">
          跨境网络 快速稳定
        </div>
      </div>

      <div className="relative z-[1] mt-auto w-full pt-4 text-center text-xs leading-[1.9] text-[#cbd6e3]">
        <div className="truncate">联系邮箱: {profile?.support?.email ?? 'ustik261201@gmail.com'}</div>
        <div>版本号: {profile?.version?.current ?? '1.0.0'}</div>
      </div>
    </section>
  )
}

export default TianTiAuthBrandPanel
