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

    if (!response.ok) {
      throw new Error('Gateway request failed')
    }

    return (await response.json()) as T
  }
}
