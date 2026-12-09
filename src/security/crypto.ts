const iterations = 600_000
const maxPlaintextBytes = 24 * 1024 * 1024
const maxAssets = 32
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', { fatal: true })
const additionalData = encoder.encode('private-story:envelope:v1')

export type StoryAsset = {
  name: string
  mime: string
  bytes: Uint8Array<ArrayBuffer>
}

export type Story = {
  title: string
  text: string
  assets: StoryAsset[]
}

type Envelope = {
  version: 1
  salt: string
  iv: string
  ciphertext: string
}

function encodeBase64(bytes: Uint8Array<ArrayBuffer>): string {
  const chunks: string[] = []
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 8192)))
  }
  return btoa(chunks.join(''))
}

function decodeBase64(value: unknown, maxBytes: number): Uint8Array<ArrayBuffer> {
  if (typeof value !== 'string' || value.length > Math.ceil(maxBytes / 3) * 4) {
    throw new Error('Campo cifrado inválido')
  }
  const decoded = atob(value)
  const bytes = new Uint8Array(decoded.length)
  for (let index = 0; index < decoded.length; index += 1) {
    bytes[index] = decoded.charCodeAt(index)
  }
  if (bytes.length > maxBytes || encodeBase64(bytes) !== value) {
    throw new Error('Codificación Base64 inválida')
  }
  return bytes
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Formato de historia inválido')
  }
  return value as Record<string, unknown>
}

function validateStory(value: unknown): Story {
  const { title, text, assets } = record(value)
  if (typeof title !== 'string' || title.trim().length === 0 || title.length > 160 ||
      typeof text !== 'string' || !Array.isArray(assets) || assets.length > maxAssets) {
    throw new Error('Formato de historia inválido')
  }

  return {
    title,
    text,
    assets: assets.map((item: unknown) => {
      const { name, mime, bytes } = record(item)
      if (typeof name !== 'string' || name.trim().length === 0 || name.length > 160 ||
          /[\\/]/.test(name) || name === '.' || name === '..' ||
          Array.from(name).some((character) => character.charCodeAt(0) < 32) ||
          typeof mime !== 'string' || !/^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(mime)) {
        throw new Error('Metadatos de archivo inválidos')
      }
      return { name, mime, bytes: decodeBase64(bytes, maxPlaintextBytes) }
    }),
  }
}

async function deriveKey(
  password: string,
  salt: Uint8Array<ArrayBuffer>,
  usage: 'encrypt' | 'decrypt',
): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  )
}

export async function encryptStory(story: Story, password: string): Promise<Envelope> {
  if (password.length === 0) throw new Error('La contraseña está vacía')

  const payload = {
    title: story.title,
    text: story.text,
    assets: story.assets.map(({ name, mime, bytes }) => ({ name, mime, bytes: encodeBase64(bytes) })),
  }
  validateStory(payload)
  const plaintext = encoder.encode(JSON.stringify(payload))
  if (plaintext.byteLength > maxPlaintextBytes) throw new Error('La historia excede 24 MiB')

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(password, salt, 'encrypt')
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData, tagLength: 128 },
    key,
    plaintext,
  )
  return {
    version: 1,
    salt: encodeBase64(salt),
    iv: encodeBase64(iv),
    ciphertext: encodeBase64(new Uint8Array(ciphertext)),
  }
}

export async function decryptStory(value: unknown, password: string): Promise<Story> {
  const { version, salt, iv, ciphertext } = record(value)
  if (version !== 1) throw new Error('Versión de sobre no admitida')
  const saltBytes = decodeBase64(salt, 16)
  const ivBytes = decodeBase64(iv, 12)
  const encrypted = decodeBase64(ciphertext, maxPlaintextBytes + 16)
  if (saltBytes.length !== 16 || ivBytes.length !== 12 || encrypted.length < 16) {
    throw new Error('Sobre cifrado inválido')
  }

  const key = await deriveKey(password, saltBytes, 'decrypt')
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: ivBytes, additionalData, tagLength: 128 },
    key,
    encrypted,
  )
  return validateStory(JSON.parse(decoder.decode(plaintext)))
}
