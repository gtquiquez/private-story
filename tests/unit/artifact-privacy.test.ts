import { spawnSync } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createPrivateAudit } from '../../scripts/artifact-privacy.mjs'
import { checkArtifact } from '../../scripts/check-artifact.mjs'

const expectedName = 'Retrato inventado ñeté.png'
const prose = 'Escribimos una carta en español con tinta violeta.'
const audit = createPrivateAudit({
  title: 'Portada pública ficticia',
  storyboard: 'Usar la caja geométrica detrás del faro imaginario.',
  period: 'entre el eclipse azul y el eclipse verde',
  chapters: [
    { title: 'Viaje a la Luna', text: prose, context: 'Isla de Cristal · primer jueves meteorítico' },
    { title: 'Epílogo — Carta a Neptuno', text: 'La constelación brilló sobre las dunas de cristal.' },
  ],
  expectedNames: new Map([['img-01', expectedName]]),
})

describe('auditoría de privacidad de artefactos', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'private-story-audit-'))
    await writeFile(join(directory, 'index.html'), '<h1>Portada pública ficticia</h1>')
  })

  afterEach(async () => {
    await rm(directory, { force: true, recursive: true })
  })

  it('permite la portada pública', async () => {
    await expect(checkArtifact(directory, null, audit)).resolves.toBeUndefined()
  })

  it.each([
    ['prosa en un atributo HTML', '<p title="una carta en espa&ntilde;ol con tinta"></p>'],
    ['prosa repartida entre etiquetas', '<div>una carta <em>en español</em> con tinta</div>'],
    ['carta con escapes JavaScript', String.raw`const x = 'constelaci\u00f3n brill\u00f3 sobre las dunas';`],
    ['título de un capítulo', '<p>Viaje a la Luna</p>'],
    ['detalle del storyboard', 'la caja geométrica detrás del faro'],
    ['fecha contextual', 'primer jueves meteorítico'],
    ['período narrativo', 'entre el eclipse azul y el eclipse verde'],
    ['nombre original codificado', encodeURIComponent(expectedName)],
    ['imagen incrustada', 'data:image/jpeg;base64,ZmFrZQ=='],
    ['imagen incrustada sin MIME', '"iVBORw0KGgoAAAB"'],
    ['metadatos EXIF', 'Exif\0\0Metadatos inventados'],
    ['metadatos XMP', '<x:xmpmeta id="metadata"></x:xmpmeta>'],
    ['metadatos serializados', 'const metadata = { "GPSLatitude": "inventado" };'],
  ])('bloquea %s y omite el texto del error', async (_, suspicious) => {
    await writeFile(join(directory, 'index.html'), suspicious)
    await expect(checkArtifact(directory, null, audit)).rejects.toThrow(
      /^Se detectó material privado en el artefacto$/,
    )
  })

  it('bloquea un nombre privado sin incluirlo en el error', async () => {
    await writeFile(join(directory, expectedName), 'contenido ficticio')
    await expect(checkArtifact(directory, null, audit)).rejects.toThrow(
      /^Se detectó material privado en el artefacto$/,
    )
  })

  it('la CLI omite rutas privadas incluso cuando fallan las lecturas', () => {
    const missingSpec = join(directory, 'mi ruta ficticia privada.md')
    const result = spawnSync(process.execPath, ['scripts/check-artifact.mjs', '--private-spec', missingSpec], {
      encoding: 'utf8',
    })
    expect(result.status).toBe(1)
    expect(result.stdout).toBe('')
    expect(result.stderr.trim()).toBe('No se pudo leer o interpretar la especificación privada')
  })
})
