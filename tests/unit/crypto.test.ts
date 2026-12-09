import { describe, expect, it } from 'vitest'
import demo from '../../src/content/demo.enc.json'
import { decryptStory, encryptStory, type Story } from '../../src/security/crypto'

const password = 'demo-private-story-2026'

describe('cifrado de historias', () => {
  it('descifra el fixture con texto y un PNG íntegro', async () => {
    const story = await decryptStory(demo, password)
    expect(story.title).toBe('Una historia de prueba')
    expect(story.text).toContain('expedición imaginaria')
    expect(story.assets).toHaveLength(1)
    expect(story.assets[0]).toMatchObject({ name: 'brujula.png', mime: 'image/png' })
    expect(Array.from(story.assets[0]?.bytes.slice(0, 8) ?? [])).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
  })

  it('rechaza una contraseña incorrecta', async () => {
    await expect(decryptStory(demo, 'contraseña errónea')).rejects.toThrow()
  })

  it('rechaza cambios en el texto cifrado, el salt o el IV', async () => {
    for (const key of ['ciphertext', 'salt', 'iv'] as const) {
      const encoded = demo[key]
      const modified = (encoded[0] === 'A' ? 'B' : 'A') + encoded.slice(1)
      await expect(decryptStory({ ...demo, [key]: modified }, password)).rejects.toThrow()
    }
  })

  it('rechaza formatos no admitidos antes del descifrado', async () => {
    await expect(decryptStory({ ...demo, version: 2 }, password)).rejects.toThrow('Versión')
    await expect(decryptStory({ ...demo, iv: 'AA==' }, password)).rejects.toThrow('Sobre')
  })

  it('cifra una historia con Unicode y varios archivos usando salt e IV nuevos', async () => {
    const story: Story = {
      title: 'Cartografía 🌙',
      text: 'Viaje ficticio',
      assets: [
        { name: 'ficha.txt', mime: 'text/plain', bytes: new TextEncoder().encode('Línea') },
        { name: 'datos.bin', mime: 'application/octet-stream', bytes: new Uint8Array([0, 255, 42]) },
      ],
    }
    const first = await encryptStory(story, password)
    const second = await encryptStory(story, password)
    expect(first.salt).not.toBe(second.salt)
    expect(first.iv).not.toBe(second.iv)
    expect(first.ciphertext).not.toBe(second.ciphertext)
    expect(await decryptStory(first, password)).toEqual(story)
  })
})
