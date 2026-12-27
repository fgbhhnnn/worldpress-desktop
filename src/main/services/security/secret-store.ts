/**
 * 敏感字符串加解密。
 * 生产优先用 Electron safeStorage（系统钥匙串 / DPAPI / libsecret）；
 * 某些 Linux 环境（无钥匙串、无头机器）safeStorage 不可用，
 * 这时退回到本地 key 文件 + AES-256-GCM（仅作开发兜底，密文前缀区分算法）。
 */
import { app, safeStorage } from 'electron'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** 前缀区分两套加密方式，避免换环境后解不开 */
const PREFIX_SAFE = 'ss1:'
const PREFIX_LOCAL = 'lk1:'
const LOCAL_KEY_FILE = 'local-secret.key'

/** 读本地兜底密钥（不存在就生成 32 字节随机 key，权限 600） */
function loadLocalKey(): Buffer {
  const file = join(app.getPath('userData'), LOCAL_KEY_FILE)
  if (existsSync(file)) {
    const key = Buffer.from(readFileSync(file, 'utf8').trim(), 'base64')
    if (key.length === 32) return key
  }
  const key = randomBytes(32)
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, key.toString('base64'), { mode: 0o600 })
  return key
}

/** 本地 AES-256-GCM 加密：iv(12) + tag(16) + 密文 */
function encryptLocal(plain: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', loadLocalKey(), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return PREFIX_LOCAL + Buffer.concat([iv, tag, body]).toString('base64')
}

/** 本地 AES-256-GCM 解密 */
function decryptLocal(packed: string): string {
  const raw = Buffer.from(packed.slice(PREFIX_LOCAL.length), 'base64')
  const iv = raw.subarray(0, 12)
  const tag = raw.subarray(12, 28)
  const body = raw.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', loadLocalKey(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8')
}

/** 加密一段明文，返回入库用的密文字符串 */
export function encryptSecret(plain: string): string {
  if (safeStorage.isEncryptionAvailable()) {
    return PREFIX_SAFE + safeStorage.encryptString(plain).toString('base64')
  }
  return encryptLocal(plain)
}

/** 解密入库的密文字符串，返回明文；格式不对直接抛错 */
export function decryptSecret(cipherText: string): string {
  if (cipherText.startsWith(PREFIX_SAFE)) {
    return safeStorage.decryptString(Buffer.from(cipherText.slice(PREFIX_SAFE.length), 'base64'))
  }
  if (cipherText.startsWith(PREFIX_LOCAL)) {
    return decryptLocal(cipherText)
  }
  throw new Error('无法识别的密钥格式')
}

/** 当前是否走系统钥匙串（自检 / 关于页可展示） */
export function isSystemKeychainAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}
