import { execFile } from 'node:child_process'
import { access, mkdtemp, readFile, rm, stat, symlink, writeFile, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import template from '../../config/assets.json'
import { readChapters } from '../../src/navigation/chapters'
import { decryptStory } from '../../src/security/crypto'

const execute = promisify(execFile)
const letter = 'Carta ficticia. “Gracias” conserva sus comillas, acentos y puntuación.'
const id = 'atitlan-03'
const originals = new Map(template.assets.map((asset) => [
  asset.id,
  `synthetic-${asset.id}.${asset.type === 'image/png' ? 'png' : 'jpeg'}`,
]))

function specification() {
  const chapters = [
    ...Array.from({ length: 7 }, (_, index) => `### ${index + 1}. Ficción ${index + 1}${index === 1 ? ' — Campamento ficticio' : ''}
${index === 1 || index === 2 ? '14 de noviembre de 2034. ' : ''}Instrucción de prueba. Texto propuesto: «Párrafo ${index + 1}, con tildes y puntuación.»`),
    `### Epílogo — Carta ficticia\n«${letter}»`,
  ]
  const rows = [...originals].map(([asset, filename]) => `| ${asset} | Escena | ${filename} | Ficción |`)
  return `# Relato ficticio — Fase 2 completa
## Concepto y acceso
Título: **Relato ficticio** (10 al 14 de noviembre de 2034, 4 días transcurridos).
## Guion y storyboard
${chapters.join('\n\n')}
## Manifiesto de activos (12 archivos)
| ID | Capítulo | Archivo original | Uso |
|---|---|---|---|
${rows.join('\n')}
## Terminación
`
}

describe('importación local de imágenes y narrativa', () => {
  let root: string
  let images: string
  let spec: string
  let report: string
  let output: string
  let secret: string

  function run(action: string, ...extra: string[]) {
    return execute(process.execPath, [
      'scripts/import-story.mjs', action, '--spec', spec, '--images', images, '--manifest', report, ...extra,
    ])
  }

  function encrypt(hero = id) {
    return run('encrypt', '--hero', hero, '--output', output, '--password-file', secret)
  }

  async function makeOriginals() {
    await Promise.all(template.assets.map(async (asset) => {
      const filename = originals.get(asset.id)
      if (filename === undefined) throw new Error('Faltó un nombre ficticio')
      const dimensions = asset.id === id ? { width: 1600, height: 800 } : { width: 20, height: 10 }
      const source = sharp({
        create: { ...dimensions, channels: 3, background: '#39475e' },
      })
      if (asset.id === id) source.withMetadata({ orientation: 6 })
      await source.toFile(join(images, filename))
    }))
  }

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'private-story-test-'))
    images = join(root, 'images')
    spec = join(root, 'spec.md')
    report = join(root, 'manifest.json')
    output = join(root, 'story.enc.json')
    secret = join(root, 'password')
    await mkdir(images)
    await writeFile(spec, specification(), { mode: 0o600 })
  })

  afterEach(async () => { await rm(root, { recursive: true, force: true }) })

  it('registra faltantes y discrepancias de formato sin imprimir nombres ni generar secretos', async () => {
    const png = originals.get('cafe-01')
    if (!png) throw new Error('Faltó un nombre ficticio')
    await sharp({ create: { width: 4, height: 2, channels: 3, background: '#345' } })
      .jpeg().toFile(join(images, png))
    await expect(run('inspect')).rejects.toMatchObject({ code: 1, stdout: expect.stringContaining('0/12') })

    const manifest = JSON.parse(await readFile(report, 'utf8'))
    expect(manifest.assets[0]).toMatchObject({
      status: 'mismatch', expectedName: png, detectedType: 'image/jpeg', width: 4, height: 2,
      sha256: expect.stringMatching(/^[a-f0-9]{64}$/),
    })
    expect(manifest.assets[1]).toMatchObject({ status: 'missing', width: null, height: null, sha256: null })
    expect((await stat(report)).mode & 0o777).toBe(0o600)
    await expect(encrypt()).rejects.toMatchObject({ code: 1 })
    await expect(access(output)).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(access(secret)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('reproduce el texto y la carta, rota y reduce imágenes, elimina EXIF y cifra con una clave separada', async () => {
    await makeOriginals()
    expect((await run('inspect')).stdout).toContain('12/12')
    const { stdout, stderr } = await encrypt()
    const password = (await readFile(secret, 'utf8')).trim()
    const encrypted = await readFile(output, 'utf8')
    expect(password).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(stdout + stderr + encrypted).not.toContain(password)
    expect(encrypted).not.toContain('Relato ficticio')
    expect(encrypted).not.toContain(letter)
    expect(encrypted).not.toContain('synthetic-atitlan')
    expect((await stat(secret)).mode & 0o777).toBe(0o600)
    expect((await stat(output)).mode & 0o777).toBe(0o600)
    const story = await decryptStory(JSON.parse(encrypted), password)
    const { chapters, period } = readChapters(story)
    expect(chapters[0]?.text).toBe('Párrafo 1, con tildes y puntuación.')
    expect(chapters.at(-1)?.text).toBe(letter)
    expect(chapters[1]?.title).toBe('Ficción 2')
    expect(period).toBe('10 al 14 de noviembre de 2034, 4 días transcurridos')
    expect(chapters[1]?.context).toBe('Campamento ficticio · 14 de noviembre de 2034')
    expect(chapters[2]?.context).toBeUndefined()
    expect(story.title).toBe('Relato ficticio')
    expect(story.assets).toHaveLength(12)
    const hero = chapters.find((chapter) => chapter.id === 'atitlan')?.images[0]
    if (!hero) throw new Error('Faltó la foto protagonista')
    expect(hero.asset.name).toBe(`${id}.webp`)
    expect({ width: hero.width, height: hero.height }).toEqual({ width: 720, height: 1440 })
    const metadata = await sharp(hero.asset.bytes).metadata()
    expect(metadata).toMatchObject({ format: 'webp', width: 720, height: 1440 })
    expect(metadata.exif).toBeUndefined()
    expect(metadata.orientation).toBeUndefined()
    await expect(encrypt()).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('destino ya existe') })
    expect((await readFile(secret, 'utf8')).trim()).toBe(password)
    expect(await readFile(output, 'utf8')).toBe(encrypted)
  }, 15_000)

  it('exige una protagonista del capítulo indicado y verifica integridad tras la revisión', async () => {
    await makeOriginals()
    await run('inspect')
    await expect(encrypt('antigua-01')).rejects.toMatchObject({ stderr: expect.stringContaining('Atitlán') })
    const filename = originals.get(id)
    if (!filename) throw new Error('Faltó un nombre ficticio')
    await sharp({ create: { width: 1600, height: 800, channels: 3, background: '#9a6' } })
      .jpeg().toFile(join(images, filename))
    await expect(encrypt()).rejects.toMatchObject({ stderr: expect.stringContaining('ya no coinciden') })
    await expect(access(secret)).rejects.toMatchObject({ code: 'ENOENT' })
  })

  it('impide guardar el manifiesto dentro del repositorio vía una ruta directa o un alias simbólico', async () => {
    const alias = join(root, 'alias')
    await symlink(process.cwd(), alias)
    for (const directory of [process.cwd(), alias]) {
      report = join(directory, 'should-not-be-created.local')
      await expect(run('inspect')).rejects.toMatchObject({ stderr: expect.stringContaining('fuera del repositorio') })
      await expect(access(report)).rejects.toMatchObject({ code: 'ENOENT' })
    }
  })
})
