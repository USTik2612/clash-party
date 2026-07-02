import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { safeStorage } from 'electron'

export interface TianTiRememberedCredentials {
  email: string
  password: string
}

interface TianTiRememberedCredentialsFile {
  email: string
  encryptedPassword: string
  updatedAt: string
}

export interface FileTianTiCredentialsStoreOptions {
  credentialsFilePath: string
}

export class FileTianTiCredentialsStore {
  constructor(private readonly options: FileTianTiCredentialsStoreOptions) {}

  async loadCredentials(): Promise<TianTiRememberedCredentials | null> {
    if (!safeStorage.isEncryptionAvailable()) return null

    try {
      const text = await readFile(this.options.credentialsFilePath, 'utf8')
      const parsed = JSON.parse(text.replace(/^\uFEFF/, '')) as TianTiRememberedCredentialsFile
      if (!parsed.email || !parsed.encryptedPassword) return null

      const password = safeStorage.decryptString(Buffer.from(parsed.encryptedPassword, 'base64'))
      return { email: parsed.email, password }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
      return null
    }
  }

  async saveCredentials(credentials: TianTiRememberedCredentials): Promise<void> {
    const email = credentials.email.trim()
    if (!email || !credentials.password) {
      await this.clearCredentials()
      return
    }
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error('当前系统不支持安全保存密码')
    }

    const encryptedPassword = safeStorage.encryptString(credentials.password).toString('base64')
    const payload: TianTiRememberedCredentialsFile = {
      email,
      encryptedPassword,
      updatedAt: new Date().toISOString()
    }

    await mkdir(dirname(this.options.credentialsFilePath), { recursive: true })
    await writeFile(this.options.credentialsFilePath, JSON.stringify(payload, null, 2), 'utf8')
  }

  async clearCredentials(): Promise<void> {
    await rm(this.options.credentialsFilePath, { force: true })
  }
}
