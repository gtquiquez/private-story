import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { isDeepStrictEqual } from 'node:util'
import { publicationState } from '../src/config/publication.mjs'
import { createPrivateAudit } from './artifact-privacy.mjs'

class ArtifactError extends Error {}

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
    throw new ArtifactError('El artefacto contiene un sobre cifrado inválido')
  }
}

export async function checkArtifact(dist, expectedEnvelope, auditPrivate = () => false) {
  const files = await readdir(dist, { recursive: true, withFileTypes: true })
  const allowed = /^(?:index\.html|404\.html|favicon\.svg|payload\.json|_astro\/[a-zA-Z0-9_./-]+\.(?:js|css))$/
  let foundIndex = false
  let foundPayload = false
  for (const entry of files) {
    const relative = join(entry.parentPath, entry.name).slice(dist.length + 1)
    if (auditPrivate(relative)) throw new ArtifactError('Se detectó material privado en el artefacto')
    if (entry.isDirectory()) continue
    if (!entry.isFile() || !allowed.test(relative)) {
      throw new ArtifactError('Archivo no permitido en el artefacto')
    }
    const content = await readFile(join(entry.parentPath, entry.name), 'utf8')
    if (fixtureMarkers.some((marker) => content.includes(marker))) {
      throw new ArtifactError('El artefacto contiene texto de control sin cifrar')
    }
    if (relative === 'index.html') foundIndex = true
    if (relative === 'payload.json') {
      foundPayload = true
      if (expectedEnvelope === null) throw new ArtifactError('El artefacto neutro contiene un payload')
      let actualEnvelope
      try {
        actualEnvelope = JSON.parse(content)
      } catch {
        throw new ArtifactError('El artefacto contiene un sobre cifrado inválido')
      }
      assertEncryptedEnvelope(actualEnvelope)
      if (content.trim() !== JSON.stringify(actualEnvelope)) {
        throw new ArtifactError('El artefacto contiene un sobre cifrado inválido')
      }
      if (!isDeepStrictEqual(actualEnvelope, expectedEnvelope)) {
        throw new ArtifactError('El artefacto contiene un payload distinto al esperado')
      }
      continue
    }
    if (auditPrivate(content)) throw new ArtifactError('Se detectó material privado en el artefacto')
    if (expectedEnvelope === null && content.includes('payload.json')) {
      throw new ArtifactError('El artefacto neutro hace referencia al payload')
    }
  }
  if (!foundIndex) throw new ArtifactError('Falta index.html en el artefacto')
  if (expectedEnvelope !== null && !foundPayload) throw new ArtifactError('Falta el payload cifrado')
}

async function main(args) {
  let auditPrivate
  if (args.length) {
    if (args.length !== 2 || args[0] !== '--private-spec' || !args[1]) {
      throw new ArtifactError('Uso: node scripts/check-artifact.mjs [--private-spec RUTA_LOCAL]')
    }
    try {
      const { parseSpecification, readLocalFile } = await import('./import-data.mjs')
      const source = await readLocalFile(args[1], 1024 * 1024)
      auditPrivate = createPrivateAudit(parseSpecification(source.toString('utf8')))
    } catch {
      throw new ArtifactError('No se pudo leer o interpretar la especificación privada')
    }
  }
  const config = JSON.parse(await readFile(new URL('../config/publication.json', import.meta.url), 'utf8'))
  const pages = process.env.PUBLICATION_MODE === 'pages'
  const encryptedSource = pages ? '../src/content/story.enc.json' : '../src/content/demo.enc.json'
  const needsPayload = !pages || publicationState(config).status === 'active'
  const expectedEnvelope = needsPayload
    ? JSON.parse(await readFile(new URL(encryptedSource, import.meta.url), 'utf8'))
    : null

  await checkArtifact(join(process.cwd(), 'dist'), expectedEnvelope, auditPrivate)
  console.log('Artefacto validado')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await main(process.argv.slice(2))
  } catch (error) {
    console.error(error instanceof ArtifactError ? error.message : 'No se pudo validar el artefacto')
    process.exitCode = 1
  }
}
