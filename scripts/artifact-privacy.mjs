const wordWindow = 5
const entityNames = {
  amp: '&', apos: "'", quot: '"', lt: '<', gt: '>', nbsp: ' ',
  aacute: 'á', eacute: 'é', iacute: 'í', oacute: 'ó', uacute: 'ú',
  uuml: 'ü', ntilde: 'ñ', laquo: '«', raquo: '»', ndash: '–', mdash: '—',
}
const binaryMetadata = ['exif\0\0', 'icc_profile\0']
const imageData = /data:image\/|(?:^|[^\w+/])(?:\/9j\/[A-Za-z0-9+/]{16}|iVBORw0KGgo|R0lGOD[lh]|UklGR[A-Za-z0-9+/]{6}XRUJQV)/i
const metadataMarkup = /<metadata[\s>]|<\?xpacket\b|<x:xmpmeta[\s>]|<(?:exif|iptc):|\b(?:gpslatitude|gpslongitude|datetimeoriginal|cameramodel)["']?\s*[:=]/i

function codePoint(value, radix, fallback) {
  const number = Number.parseInt(value, radix)
  return number <= 0x10ffff ? String.fromCodePoint(number) : fallback
}

function decode(value) {
  return value
    .replace(/(?:%[0-9a-f]{2})+/gi, (match) => {
      try {
        return decodeURIComponent(match)
      } catch {
        return match
      }
    })
    .replace(/\\(?:u\{([0-9a-f]{1,6})\}|u([0-9a-f]{4})|x([0-9a-f]{2}))/gi,
      (match, braced, unicode, hex) => codePoint(braced ?? unicode ?? hex, 16, match))
    .replace(/&(?:#x([0-9a-f]{1,6})|#(\d{1,7})|([a-z]+));/gi,
      (match, hex, decimal, name) => {
        if (hex) return codePoint(hex, 16, match)
        if (decimal) return codePoint(decimal, 10, match)
        const key = name.toLowerCase()
        return Object.hasOwn(entityNames, key) ? entityNames[key] : match
      })
    .normalize('NFC')
    .toLowerCase()
}

function textWords(value) {
  return value.match(/[\p{L}\p{N}]+/gu) ?? []
}

export function createPrivateAudit(specification) {
  const phrases = new Map()
  const names = [...specification.expectedNames.values()].map(decode)
  const sourcePhrases = [
    specification.period ?? '',
    ...specification.chapters.flatMap(({ title, text, context }) => [
      title, ...title.split(' — '), text, ...(context ?? '').split(' · '),
    ]),
    ...(specification.storyboard ?? '').split(/\r?\n/).filter((line) => !line.startsWith('### ')),
  ]
  for (const phrase of sourcePhrases) {
    const words = textWords(decode(phrase))
    const length = Math.min(words.length, wordWindow)
    if (length < 2) continue
    const markers = phrases.get(length) ?? new Set()
    for (let index = 0; index <= words.length - length; index += 1) {
      markers.add(words.slice(index, index + length).join(' '))
    }
    phrases.set(length, markers)
  }
  const containsPhrase = (value) => {
    const words = textWords(value)
    for (const [length, markers] of phrases) {
      for (let index = 0; index <= words.length - length; index += 1) {
        if (markers.has(words.slice(index, index + length).join(' '))) return true
      }
    }
    return false
  }
  return (value) => {
    const decoded = decode(decode(value))
    if (imageData.test(decoded) || metadataMarkup.test(decoded) || binaryMetadata.some((signature) => decoded.includes(signature)) ||
        names.some((name) => decoded.includes(name))) return true

    const visible = decoded.replace(/<\/?[a-z][^>]*>/gi, ' ')
    return containsPhrase(decoded) || (visible !== decoded && containsPhrase(visible))
  }
}
