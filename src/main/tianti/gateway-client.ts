export type TianTiClientPlatform = 'windows' | 'macos'
export type TianTiConfigFormat = 'mihomo' | 'clash' | 'sing-box'

export interface TianTiAccount {
  email: string
  plan_name: string | null
  traffic_remaining_bytes: number
  traffic_used_bytes?: number
  traffic_total_bytes?: number
  expired_at: string | null
  status: string
}

export interface TianTiLoginResponse {
  access_token: string
  refresh_token: string
  expires_in: number
  account: TianTiAccount
}

export interface TianTiConfigResponse {
  format: TianTiConfigFormat
  profile_name: string
  updated_at: string
  account: TianTiAccount
  config: string
}

export interface TianTiProfileResponse {
  brand: { name: 'TianTi'; accent: string; logo: string }
  support: { email: string }
  version: { current: string }
  urls: {
    portal: string
    register: string
    forgot_password: string
    renew: string
    support: string
  }
}

export interface TianTiAnnouncementResponse {
  announcements: Array<{ title: string; content: string }>
}

export interface TianTiAuthResponse {
  ok?: boolean
  [key: string]: unknown
}

export interface TianTiWebHandoffResponse {
  url: string
  expires_in: number
}

interface TianTiGatewayErrorResponse {
  code?: unknown
  message?: unknown
}

function getLocalizedGatewayMessage(code: unknown): string | null {
  if (code === 'account_disabled') return '账号已被禁用，请联系客服'
  if (code === 'too_many_attempts') return '操作过于频繁，请稍后重试'
  if (code === 'invalid_credentials') return '登录失败，请检查账号密码或稍后重试'
  if (code === 'unauthorized') return '登录已失效，请重新登录'
  return null
}

export interface TianTiGatewayClientOptions {
  baseUrl?: string
  platform: TianTiClientPlatform
  appVersion: string
  deviceName: string
  fetch?: typeof fetch
}

export class TianTiGatewayClient {
  private readonly baseUrl: string
  private readonly fetchImpl: typeof fetch

  constructor(private readonly options: TianTiGatewayClientOptions) {
    this.baseUrl = (options.baseUrl ?? 'https://app.tianti.online').replace(/\/+$/, '')
    this.fetchImpl = options.fetch ?? fetch
  }

  async getProfile(): Promise<TianTiProfileResponse> {
    return this.request<TianTiProfileResponse>('/api/client/v1/profile', { method: 'GET' })
  }

  async login(email: string, password: string): Promise<TianTiLoginResponse> {
    return this.request<TianTiLoginResponse>('/api/client/v1/login', {
      method: 'POST',
      body: {
        email,
        password,
        platform: this.options.platform,
        app_version: this.options.appVersion,
        device_name: this.options.deviceName
      }
    })
  }

  async getAccount(accessToken: string): Promise<TianTiAccount> {
    return this.request<TianTiAccount>('/api/client/v1/account', {
      method: 'GET',
      accessToken
    })
  }

  async getAnnouncements(accessToken: string): Promise<TianTiAnnouncementResponse> {
    return this.request<TianTiAnnouncementResponse>('/api/client/v1/announcements', {
      method: 'GET',
      accessToken
    })
  }

  async sendEmailCode(email: string): Promise<TianTiAuthResponse> {
    return this.request<TianTiAuthResponse>('/api/client/v1/auth/send-code', {
      method: 'POST',
      body: { email }
    })
  }

  async register(
    email: string,
    password: string,
    emailCode: string,
    inviteCode?: string
  ): Promise<TianTiLoginResponse> {
    return this.request<TianTiLoginResponse>('/api/client/v1/auth/register', {
      method: 'POST',
      body: {
        email,
        password,
        email_code: emailCode,
        invite_code: inviteCode?.trim() ?? ''
      }
    })
  }

  async resetPassword(
    email: string,
    password: string,
    emailCode: string
  ): Promise<TianTiAuthResponse> {
    return this.request<TianTiAuthResponse>('/api/client/v1/auth/reset-password', {
      method: 'POST',
      body: {
        email,
        password,
        email_code: emailCode
      }
    })
  }

  async getConfig(
    accessToken: string,
    format: Extract<TianTiConfigFormat, 'mihomo' | 'clash'> = 'mihomo'
  ): Promise<TianTiConfigResponse> {
    const query = new URLSearchParams({ platform: this.options.platform, format })
    return this.request<TianTiConfigResponse>(`/api/client/v1/config?${query.toString()}`, {
      method: 'GET',
      accessToken
    })
  }

  async createWebHandoff(accessToken: string, targetUrl: string): Promise<TianTiWebHandoffResponse> {
    return this.request<TianTiWebHandoffResponse>('/api/client/v1/web-handoff', {
      method: 'POST',
      accessToken,
      body: { target_url: targetUrl }
    })
  }

  async refresh(
    refreshToken: string
  ): Promise<Pick<TianTiLoginResponse, 'access_token' | 'refresh_token' | 'expires_in'>> {
    return this.request('/api/client/v1/refresh', {
      method: 'POST',
      body: { refresh_token: refreshToken }
    })
  }

  async logout(accessToken: string): Promise<{ ok: true }> {
    return this.request('/api/client/v1/logout', {
      method: 'POST',
      accessToken
    })
  }

  private async request<T>(
    path: string,
    options: { method: 'GET' | 'POST'; body?: unknown; accessToken?: string }
  ): Promise<T> {
    const headers: Record<string, string> = {
      'content-type': 'application/json'
    }
    if (options.accessToken) {
      headers.authorization = `Bearer ${options.accessToken}`
    }

    const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
      method: options.method,
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined
    })

    const payload = (await response.json().catch(() => null)) as T | TianTiGatewayErrorResponse | null

    if (!response.ok) {
      const errorPayload = payload as TianTiGatewayErrorResponse | null
      const gatewayMessage =
        typeof errorPayload?.message === 'string' ? errorPayload.message.trim() : ''
      const shouldShowGatewayValidationMessage =
        response.status === 400 &&
        errorPayload?.code === 'xboard_request_failed'
      const localizedGatewayMessage = getLocalizedGatewayMessage(errorPayload?.code)
      const message =
        shouldShowGatewayValidationMessage && gatewayMessage
          ? gatewayMessage
          : localizedGatewayMessage ?? '请求失败，请稍后重试'
      throw new Error(message)
    }

    return payload as T
  }
}
