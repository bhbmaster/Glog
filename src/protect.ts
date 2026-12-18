// Glog backup v1 is a fixed seven-line YAML document. Read only that shape
// before authentication, never any tags, aliases or supplied KDF parameters.
const ITERATIONS = 600_000
const HEADER = [
  'glog_backup: 1',
  'cipher: AES-256-GCM',
  'kdf: PBKDF2-HMAC-SHA256',
  'iterations: ' + ITERATIONS,
]
const MAX_PLAIN_BYTES = 12 * 1024 * 1024
const TAG_BYTES = 16
export const MAX_SEALED_BYTES = 4 * Math.ceil(MAX_PLAIN_BYTES / 3) + 1024

const utf8 = new TextEncoder()
const damaged = () => new Error('Invalid encrypted backup. Choose the original Glog backup file.')

export function isSealed(yaml: string): boolean {
  return /^\uFEFF?glog_backup:/.test(yaml)
}

function checkEnvironment(password: string) {
  if (!globalThis.crypto?.subtle) {
    throw new Error('Encrypted backups need HTTPS or localhost in a browser with Web Crypto.')
  }
  if (password.length < 12 || password.length > 1024 || !password.trim()) {
    throw new Error('Enter a passphrase between 12 and 1,024 characters.')
  }
}

async function derive(password: string, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const material = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  )
}

function base64(bytes: Uint8Array): string {
  const chunks: string[] = []
  for (let i = 0; i < bytes.length; i += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)))
  }
  return btoa(chunks.join(''))
}

function field(line: string, key: string, size?: number) {
  const prefix = key + ': "'
  if (!line.startsWith(prefix) || !line.endsWith('"')) throw damaged()
  const value = line.slice(prefix.length, -1)
  if (size && value.length !== 4 * Math.ceil(size / 3)) throw damaged()
  let binary: string
  try {
    binary = atob(value)
  } catch {
    throw damaged()
  }
  // atob also accepts whitespace and incomplete padding. Require a unique encoding.
  if (btoa(binary) !== value || (size && binary.length !== size)) throw damaged()
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function params(iv: Uint8Array<ArrayBuffer>, header: string) {
  return { name: 'AES-GCM', iv, additionalData: utf8.encode(header), tagLength: TAG_BYTES * 8 }
}

export async function seal(plainYaml: string, password: string): Promise<string> {
  checkEnvironment(password)
  const plain = utf8.encode(plainYaml)
  if (plain.length > MAX_PLAIN_BYTES) throw new Error('Backups support up to 12 MiB of YAML.')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const header = [...HEADER, 'salt: "' + base64(salt) + '"', 'iv: "' + base64(iv) + '"'].join('\n')
  const key = await derive(password, salt, 'encrypt')
  const encrypted = await crypto.subtle.encrypt(params(iv, header), key, plain)
  return header + '\ndata: "' + base64(new Uint8Array(encrypted)) + '"\n'
}

function envelope(encryptedYaml: string) {
  if (encryptedYaml.length > MAX_SEALED_BYTES) throw new Error('This encrypted backup is too large.')
  const lines = encryptedYaml.replace(/^\uFEFF/, '').split(/\r?\n/, 9)
  if (lines.at(-1) === '') lines.pop()
  if (lines.length !== 7) throw damaged()
  if (lines[0] !== HEADER[0]) throw new Error('Unsupported encrypted backup version.')
  if (!HEADER.every((part, i) => lines[i] === part)) throw damaged()
  const salt = field(lines[4], 'salt', 16)
  const iv = field(lines[5], 'iv', 12)
  const encrypted = field(lines[6], 'data')
  if (encrypted.length < TAG_BYTES || encrypted.length > MAX_PLAIN_BYTES + TAG_BYTES) throw damaged()
  return { salt, iv, encrypted, header: lines.slice(0, 6).join('\n') }
}

// Only authenticating with the passphrase establishes that the contents are valid.
export function isSealedEnvelope(text: string): boolean {
  try {
    envelope(text)
    return true
  } catch {
    return false
  }
}

export async function unseal(encryptedYaml: string, password: string): Promise<string> {
  checkEnvironment(password)
  const { salt, iv, encrypted, header } = envelope(encryptedYaml)
  const key = await derive(password, salt, 'decrypt')
  try {
    const plain = await crypto.subtle.decrypt(params(iv, header), key, encrypted)
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(plain)
  } catch {
    throw new Error('Could not open this backup. Check the passphrase and make sure the file is intact.')
  }
}
