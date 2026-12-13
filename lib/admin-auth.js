import { scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const hex32 = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value)

// Server-only, production credentials. Each site has its own salt and cookie
// signing key. No account password or cross-site login request is required here.
export function adminAuth(raw = process.env.SITE_ADMIN_AUTH) {
  if (!raw) return null
  let config
  try { config = JSON.parse(raw) } catch { return null }
  if (config?.version !== 1 || typeof config.username !== 'string' ||
      !config.username || config.username.length > 128 ||
      ![config.salt, config.hash, config.session].every(hex32)) return null

  const salt = Buffer.from(config.salt, 'hex')
  const expected = Buffer.from(config.hash, 'hex')
  return {
    secret: Buffer.from(config.session, 'hex'),
    async verify(username, password) {
      if (typeof username !== 'string' || username.length > 128 || !username ||
          typeof password !== 'string' || !password || password.length > 256) return false
      const candidate = await derive(password, salt, 32, {
        N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024
      })
      return timingSafeEqual(candidate, expected) && username === config.username
    }
  }
}
