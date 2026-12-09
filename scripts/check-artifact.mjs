import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { publicationState } from '../src/config/publication.mjs'

const fixtureMarkers = [
  'Una historia de prueba',
  'La expedición imaginaria encontró una luz al final del sendero.',
  'brujula.png',
  'demo-private-story-2026',
]

function validBase64(value, length, minimum = length) {
  if (typeof value !== 'string') return false
  const decoded = Buffer.from(value, 'base64')
  return (length === null || decoded.length === length) &&
    decoded.length >= minimum && decoded.toString('base64') === value
}

function assertEncryptedEnvelope(value) {
  if (!value || typeof value !== 'object' ||
      Object.keys(value).sort().join(',') !== 'ciphertext,iv,salt,version' ||
      value.version !== 1 || !validBase64(value.salt, 16) ||
      !validBase64(value.iv, 12) || !validBase64(value.ciphertext, null, 17)) {
    throw new Error('El artefacto contiene un sobre cifrado inválido')
  }
}

export async function checkArtifact(dist, expectedEnvelope) {
  const files = await readdir(dist, { recursive: true, withFileTypes: true })
  const allowed = /^(?:index\.html|404\.html|favicon\.svg|payload\.json|_astro\/[a-zA-Z0-9_./-]+\.(?:js|css))$/
  let foundIndex = false
  let foundPayload = false
  for (const entry of files) {
    const relative = join(entry.parentPath, entry.name).slice(dist.length + 1)
    if (entry.isDirectory()) continue
    if (!entry.isFile() || !allowed.test(relative)) {
      throw new Error(`Archivo no permitido en el artefacto: ${relative}`)
    }
    const content = await readFile(join(entry.parentPath, entry.name), 'utf8')
    if (fixtureMarkers.some((marker) => content.includes(marker))) {
      throw new Error(`El artefacto contiene texto de control sin cifrar: ${relative}`)
    }
    if (relative === 'index.html') foundIndex = true
    if (relative === 'payload.json') {
      foundPayload = true
      if (expectedEnvelope === null) throw new Error('El artefacto neutro contiene un payload')
      const actualEnvelope = JSON.parse(content)
      assertEncryptedEnvelope(actualEnvelope)
      if (!isDeepStrictEqual(actualEnvelope, expectedEnvelope)) {
        throw new Error('El artefacto contiene un payload distinto al esperado')
      }
    }
    if (expectedEnvelope === null && content.includes('payload.json')) {
      throw new Error(`El artefacto neutro hace referencia al payload: ${relative}`)
    }
  }
  if (!foundIndex) throw new Error('Falta index.html en el artefacto')
  if (expectedEnvelope !== null && !foundPayload) throw new Error('Falta el payload cifrado')
}

async function main() {
  const config = JSON.parse(await readFile(new URL('../config/publication.json', import.meta.url), 'utf8'))
  const pages = process.env.PUBLICATION_MODE === 'pages'
  const encryptedSource = pages ? '../src/content/story.enc.json' : '../src/content/demo.enc.json'
  const needsPayload = !pages || publicationState(config).status === 'active'
  const expectedEnvelope = needsPayload
    ? JSON.parse(await readFile(new URL(encryptedSource, import.meta.url), 'utf8'))
    : null

  await checkArtifact(join(process.cwd(), 'dist'), expectedEnvelope)
  console.log('Artefacto validado')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()
