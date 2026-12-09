import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkArtifact } from '../../scripts/check-artifact.mjs'

const envelope = {
  version: 1,
  salt: Buffer.alloc(16).toString('base64'),
  iv: Buffer.alloc(12).toString('base64'),
  ciphertext: Buffer.alloc(24).toString('base64'),
}

describe('artefacto de publicación', () => {
  let directory: string

  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'private-story-artifact-'))
    await writeFile(join(directory, 'index.html'), '<h1>Private Story</h1>')
  })

  afterEach(async () => {
    await rm(directory, { force: true, recursive: true })
  })

  it('acepta una página neutra sin payload', async () => {
    await expect(checkArtifact(directory, null)).resolves.toBeUndefined()
  })

  it('acepta el payload cifrado exacto para un build activo', async () => {
    await writeFile(join(directory, 'payload.json'), JSON.stringify(envelope))
    await expect(checkArtifact(directory, envelope)).resolves.toBeUndefined()
  })

  it('rechaza un payload presente en un build neutro', async () => {
    await writeFile(join(directory, 'payload.json'), JSON.stringify(envelope))
    await expect(checkArtifact(directory, null)).rejects.toThrow(/neutro contiene un payload/)
  })

  it('rechaza un archivo personal sin cifrar', async () => {
    await writeFile(join(directory, 'contenido.txt'), 'Texto ficticio')
    await expect(checkArtifact(directory, null)).rejects.toThrow(/Archivo no permitido/)
  })

  it('rechaza marcadores privados de prueba dentro de un archivo permitido', async () => {
    await writeFile(join(directory, 'index.html'), '<h1>Una historia de prueba</h1>')
    await expect(checkArtifact(directory, null)).rejects.toThrow(/sin cifrar/)
  })

  it('rechaza propiedades duplicadas que oculten texto en el JSON', async () => {
    const hidden = '{"ciphertext":"frase ficticia",' + JSON.stringify(envelope).slice(1)
    await writeFile(join(directory, 'payload.json'), hidden)
    await expect(checkArtifact(directory, envelope)).rejects.toThrow(
      /^El artefacto contiene un sobre cifrado inválido$/,
    )
  })

  it('rechaza un contenido cifrado distinto del seleccionado', async () => {
    await writeFile(join(directory, 'payload.json'), JSON.stringify({
      ...envelope,
      ciphertext: Buffer.alloc(24, 1).toString('base64'),
    }))
    await expect(checkArtifact(directory, envelope)).rejects.toThrow(/distinto al esperado/)
  })
})
