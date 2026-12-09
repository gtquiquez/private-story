import { randomBytes } from 'node:crypto'
import { lstat, open, realpath, unlink } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { fileURLToPath } from 'node:url'
import { ImportError, inspectAssets, parseSpecification, prepareStory, readLocalFile, sha256 } from './import-data.mjs'
import { encryptStory } from '../src/security/crypto.ts'

const repo = await realpath(fileURLToPath(new URL('../', import.meta.url)))
const maxDocumentBytes = 1024 * 1024

function assertOutsideRepository(path) {
  const offset = relative(repo, path)
  if (!offset || (!offset.startsWith(`..${sep}`) && offset !== '..' && !isAbsolute(offset))) {
    throw new ImportError('La especificación, las imágenes y los archivos de salida deben quedar fuera del repositorio.')
  }
}

async function localInput(path, directory = false) {
  const info = await lstat(path)
  if (directory ? !info.isDirectory() : !info.isFile()) {
    throw new ImportError('Una entrada no corresponde al tipo de archivo o directorio esperado.')
  }
  const actual = await realpath(path)
  assertOutsideRepository(actual)
  return actual
}

async function localDestination(path) {
  const actual = join(await realpath(dirname(resolve(path))), basename(path))
  assertOutsideRepository(actual)
  return actual
}

async function writePrivateFiles(entries) {
  const created = []
  try {
    for (const [path] of entries) {
      const handle = await open(path, 'wx', 0o600)
      created.push({ path, handle })
    }
    for (const [index, [, data]] of entries.entries()) {
      await created[index].handle.writeFile(data)
      await created[index].handle.sync()
    }
    for (const { handle } of created) await handle.close()
  } catch (error) {
    for (const { handle, path } of created) {
      await handle.close().catch(() => {})
      await unlink(path).catch(() => {})
    }
    if (error.code === 'EEXIST') throw new ImportError('Un destino ya existe. Elige un nombre nuevo.')
    throw error
  }
}

async function main() {
  const [action, ...args] = process.argv.slice(2)
  const inspection = action === 'inspect'
  if (!inspection && action !== 'encrypt') {
    throw new ImportError('Elige una operación: inspect o encrypt. Consulta docs/IMPORT.md.')
  }
  const options = { spec: { type: 'string' }, images: { type: 'string' }, manifest: { type: 'string' } }
  if (!inspection) Object.assign(options, {
    hero: { type: 'string' }, output: { type: 'string' }, 'password-file': { type: 'string' },
  })
  let values
  try {
    ({ values } = parseArgs({ args, options }))
  } catch {
    throw new ImportError('Opciones inválidas. Consulta docs/IMPORT.md.')
  }
  if (Object.keys(options).some((key) => !values[key])) {
    throw new ImportError('Faltan opciones requeridas. Consulta docs/IMPORT.md.')
  }

  const specPath = await localInput(values.spec)
  const images = await localInput(values.images, true)
  const source = await readLocalFile(specPath, maxDocumentBytes)
  const specification = parseSpecification(new TextDecoder('utf-8', { fatal: true }).decode(source))
  const specSha256 = sha256(source)

  if (inspection) {
    const destination = await localDestination(values.manifest)
    const report = await inspectAssets(images, specification, specSha256)
    await writePrivateFiles([[destination, JSON.stringify(report, null, 2) + '\n']])
    const ready = report.assets.filter((asset) => asset.status === 'ready').length
    console.log(`${ready}/${report.assets.length} imágenes listas. Manifiesto privado guardado.`)
    if (ready !== report.assets.length) process.exitCode = 1
    return
  }

  const output = await localDestination(values.output)
  const passwordFile = await localDestination(values['password-file'])
  if (output === passwordFile || !output.endsWith('.enc.json')) {
    throw new ImportError('Usa dos destinos distintos y la extensión .enc.json para el sobre.')
  }
  const manifest = await readLocalFile(await localInput(values.manifest), maxDocumentBytes)
  const report = JSON.parse(manifest.toString('utf8'))
  const story = await prepareStory(images, specification, specSha256, report, values.hero)
  const password = randomBytes(32).toString('base64url')
  const envelope = await encryptStory(story, password)
  await writePrivateFiles([[passwordFile, password + '\n'], [output, JSON.stringify(envelope) + '\n']])
  console.log('Sobre cifrado y contraseña guardados en archivos privados separados.')
}

main().catch((error) => {
  // System and decoder errors may contain paths or source text.
  console.error(error instanceof ImportError
    ? error.message
    : 'Falló la operación local. Verifica los archivos, sus permisos y el formato de la especificación.')
  process.exitCode = 1
})
