import { readFile, stat, writeFile } from 'node:fs/promises'
import { basename, extname } from 'node:path'
import { stdin, stderr } from 'node:process'
import { encryptStory } from '../src/security/crypto.ts'

const mimeTypes = {
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.txt': 'text/plain',
  '.webp': 'image/webp',
}

async function readPassword() {
  stdin.setEncoding('utf8')
  if (!stdin.isTTY) {
    let password = ''
    for await (const chunk of stdin) {
      password += chunk
      if (password.length > 1024) throw new Error('La contraseña excede 1024 caracteres')
    }
    return password.replace(/\r?\n$/, '')
  }

  stderr.write('Contraseña (entrada oculta): ')
  stdin.setRawMode(true)
  stdin.resume()
  try {
    let password = ''
    for await (const chunk of stdin) {
      for (const character of chunk) {
        if (character === '\r' || character === '\n') return password
        if (character === '\u0003' || character === '\u0004') throw new Error('Entrada cancelada')
        if (character === '\u007f' || character === '\b') {
          password = Array.from(password).slice(0, -1).join('')
        } else {
          password += character
        }
        if (password.length > 1024) throw new Error('La contraseña excede 1024 caracteres')
      }
    }
    throw new Error('Entrada cancelada')
  } finally {
    stdin.setRawMode(false)
    stdin.pause()
    stderr.write('\n')
  }
}

async function main() {
  const [outputPath, storyPath, ...filePaths] = process.argv.slice(2)
  if (!outputPath?.endsWith('.enc.json') || !storyPath || filePaths.length > 32) {
    throw new Error('Uso: node scripts/encrypt.mjs salida.enc.json historia.json [archivo ...]')
  }

  const paths = [storyPath, ...filePaths]
  let totalBytes = 0
  for (const path of paths) {
    const info = await stat(path)
    if (!info.isFile()) throw new Error('Cada entrada debe ser un archivo regular')
    totalBytes += info.size
    if (totalBytes > 24 * 1024 * 1024) throw new Error('Las entradas exceden 24 MiB')
  }

  const { title, text } = JSON.parse(await readFile(storyPath, 'utf8'))
  if (typeof title !== 'string' || typeof text !== 'string') {
    throw new Error('La historia necesita campos de texto title y text')
  }
  const assets = await Promise.all(filePaths.map(async (path) => ({
    name: basename(path),
    mime: Object.hasOwn(mimeTypes, extname(path).toLowerCase())
      ? mimeTypes[extname(path).toLowerCase()]
      : 'application/octet-stream',
    bytes: await readFile(path),
  })))

  const envelope = await encryptStory({ title, text, assets }, await readPassword())
  await writeFile(outputPath, JSON.stringify(envelope) + '\n', { flag: 'wx', mode: 0o600 })
  stderr.write('Sobre cifrado guardado.\n')
}

main().catch((error) => {
  stderr.write(error instanceof SyntaxError ? 'JSON de entrada inválido.\n' : error.message + '\n')
  process.exitCode = 1
})
