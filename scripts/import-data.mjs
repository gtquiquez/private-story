import { createHash } from 'node:crypto'
import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import { join, parse } from 'node:path'
import sharp from 'sharp'
import template from '../config/assets.json' with { type: 'json' }

const chapterIds = ['cafe', 'glamping', 'coincidencias', 'sanmartin', 'empire', 'atitlan', 'antigua', 'epilogue']
const maxInputBytes = 32 * 1024 * 1024
const imageOptions = { failOn: 'warning', limitInputPixels: 50_000_000 }

export class ImportError extends Error {}

export function sha256(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}

export async function readLocalFile(path, maxBytes) {
  // Check first to reject directories, links and FIFOs before opening.
  const info = await lstat(path)
  if (!info.isFile() || info.isSymbolicLink() || info.size > maxBytes) {
    throw new ImportError('Una entrada no es un archivo regular o excede el tamaño permitido.')
  }
  const handle = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  try {
    const current = await handle.stat()
    if (!current.isFile() || current.size > maxBytes) {
      throw new ImportError('Una entrada no es un archivo regular o excede el tamaño permitido.')
    }
    const buffer = Buffer.alloc(current.size + 1)
    let read = 0
    while (read < buffer.length) {
      const { bytesRead } = await handle.read(buffer, read, buffer.length - read, null)
      if (bytesRead === 0) break
      read += bytesRead
    }
    if (read !== current.size) throw new ImportError('Un archivo cambió mientras se leía.')
    return buffer.subarray(0, read)
  } finally {
    await handle.close()
  }
}

export function parseSpecification(markdown) {
  const title = markdown.match(/^# ([^\r\n]+) — Fase 2 completa\r?$/m)?.[1]?.trim()
  const storyboard = markdown.match(/^## Guion y storyboard\r?\n([\s\S]+?)(?=^## )/m)?.[1]
  const assetTable = markdown.match(/^## Manifiesto de activos[^\r\n]*\r?\n([\s\S]+?)(?=^## |$(?![\s\S]))/m)?.[1]
  if (!title || !storyboard || !assetTable) {
    throw new ImportError('La especificación no contiene las secciones requeridas.')
  }
  const concept = markdown.match(/^## Concepto y acceso\r?\n([\s\S]+?)(?=^## )/m)?.[1]
  const period = concept?.split(`**${title}**`)[1]?.match(/^\s*\(([^()\r\n]{1,160})\)/)?.[1]

  const sections = [...storyboard.matchAll(/^### ([^\r\n]+)\r?\n([\s\S]*?)(?=^### |$(?![\s\S]))/gm)]
  if (sections.length !== chapterIds.length) throw new ImportError('Se esperaban siete capítulos y un epílogo.')

  const chapters = sections.map(([, heading, body], index) => {
    const id = chapterIds[index]
    const numbered = heading.startsWith(`${index + 1}. `)
    const letter = id === 'epilogue'
    const quotes = letter
      ? [...body.matchAll(/^«([^»]+)»[\t ]*\r?$/gm)]
      : [...body.matchAll(/Texto(?: propuesto)?: «([^»]+)»/g)]
    if ((letter ? !heading.startsWith('Epílogo — ') : !numbered) || quotes.length !== 1) {
      throw new ImportError('Un capítulo no conserva el encabezado o la cita esperados.')
    }
    const label = letter ? heading : heading.slice(3)
    const [chapterTitle, ...place] = letter ? [label] : label.split(' — ')
    const text = quotes[0][1]
    if (!chapterTitle.trim() || chapterTitle.length > 160 || !text.trim() || text.length > 16_000) {
      throw new ImportError('Un capítulo excede los límites de tamaño de la aplicación.')
    }
    const location = place.join(' — ')
    const date = id === 'glamping' ? body.match(/^\s*([1-9]\d? de \p{L}+ de \d{4})\.(?:\s|$)/u)?.[1] : undefined
    const context = [location, date].filter(Boolean).join(' · ')
    return { id, title: chapterTitle, text, ...(context ? { context } : {}) }
  })

  const expectedNames = new Map()
  const names = new Set()
  for (const match of assetTable.matchAll(/^\| ([a-z][a-z0-9-]*-\d{2}) \| [^|]+ \| ([^|]+) \| [^|]+ \|[\t ]*\r?$/gm)) {
    const [, id, name] = match
    const expectedName = name.trim()
    const asset = template.assets.find((entry) => entry.id === id)
    const extension = parse(expectedName).ext.toLowerCase()
    const extensions = asset?.type === 'image/png' ? ['.png'] : ['.jpeg', '.jpg']
    if (!asset || expectedNames.has(id) || names.has(expectedName.toLowerCase()) ||
        /[\\/]/.test(expectedName) || !extensions.includes(extension)) {
      throw new ImportError('La tabla contiene un ID o nombre de archivo inválido o duplicado.')
    }
    names.add(expectedName.toLowerCase())
    expectedNames.set(id, expectedName)
  }
  if (expectedNames.size !== template.assets.length) {
    throw new ImportError('Faltan IDs en la tabla de activos de la especificación.')
  }
  return { title, chapters, expectedNames, storyboard, period }
}

async function inspectAsset(imagesDirectory, slot, expectedName) {
  const path = join(imagesDirectory, expectedName)
  const entry = { ...slot, expectedName }
  try {
    const bytes = await readLocalFile(path, maxInputBytes)
    let metadata
    try {
      metadata = await sharp(bytes, imageOptions).metadata()
    } catch {
      return { entry: { ...entry, status: 'invalid', sha256: sha256(bytes) } }
    }
    const { format, width, height, pages } = metadata
    const type = format ? `image/${format}` : null
    const status = type === slot.type && width && height && (pages ?? 1) === 1 ? 'ready' : 'mismatch'
    return { bytes, entry: { ...entry, status, detectedType: type, width: width ?? null, height: height ?? null, sha256: sha256(bytes) } }
  } catch (error) {
    if (error.code === 'ENOENT') return { entry }
    return { entry: { ...entry, status: 'invalid' } }
  }
}

export async function inspectAssets(imagesDirectory, specification, specSha256) {
  const assets = []
  for (const slot of template.assets) {
    const { entry } = await inspectAsset(imagesDirectory, slot, specification.expectedNames.get(slot.id))
    assets.push(entry)
  }
  return { version: 1, specSha256, assets }
}

export async function prepareStory(imagesDirectory, specification, specSha256, report, hero) {
  if (!template.assets.some((slot) => slot.chapter === 'atitlan' && slot.id === hero)) {
    throw new ImportError('Selecciona explícitamente un ID de Atitlán como foto protagonista.')
  }
  if (report?.version !== 1 || report.specSha256 !== specSha256 || !Array.isArray(report.assets)) {
    throw new ImportError('El manifiesto local no corresponde a esta versión de la especificación.')
  }

  const invalid = report.assets.filter((entry) => entry?.status !== 'ready').length
  if (report.assets.length !== template.assets.length || invalid > 0) {
    throw new ImportError('La importación requiere todas las imágenes del manifiesto válidas y revisadas.')
  }

  const assets = []
  const chapterImages = new Map()
  let optimizedTotal = 0
  for (const slot of template.assets) {
    const expectedName = specification.expectedNames.get(slot.id)
    const reviewed = report.assets.find((entry) => entry.id === slot.id)
    const { bytes, entry } = await inspectAsset(imagesDirectory, slot, expectedName)
    if (!reviewed || entry.status !== 'ready' || Object.keys(entry).some((field) => entry[field] !== reviewed[field])) {
      throw new ImportError('Los archivos ya no coinciden con el manifiesto revisado. Genera otro manifiesto y revisa la asignación.')
    }

    let optimized
    try {
      optimized = await sharp(bytes, imageOptions)
        .autoOrient()
        .resize({ width: 1440, height: 1440, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 82, effort: 4 })
        .toBuffer({ resolveWithObject: true })
    } catch {
      throw new ImportError('Una imagen no pudo decodificarse completa. Verifica el original local.')
    }

    optimizedTotal += optimized.data.byteLength
    if (optimizedTotal > 17 * 1024 * 1024) {
      throw new ImportError('Las imágenes optimizadas exceden el presupuesto total de la historia.')
    }
    const name = `${slot.id}.webp`
    assets.push({ name, mime: 'image/webp', bytes: optimized.data })
    const images = chapterImages.get(slot.chapter) ?? []
    const image = { asset: name, width: optimized.info.width, height: optimized.info.height }
    if (slot.id === hero) images.unshift(image)
    else images.push(image)
    chapterImages.set(slot.chapter, images)
  }

  const chapters = specification.chapters.map((chapter) => ({
    ...chapter,
    images: chapterImages.get(chapter.id) ?? [],
  }))
  return {
    title: specification.title,
    text: JSON.stringify({ version: 2, period: specification.period, chapters }),
    assets,
  }
}
