import type { Story, StoryAsset } from '../security/crypto';

const chapterIds = ['cafe', 'glamping', 'coincidencias', 'sanmartin', 'empire', 'atitlan', 'antigua', 'epilogue'];
const raster = /^image\/(png|jpeg|webp|gif|avif)$/;

export type Chapter = {
  id: string;
  title: string;
  text: string;
  context?: string;
  images: { asset: StoryAsset; width: number; height: number }[];
  attachments: StoryAsset[];
};

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Formato de capítulo inválido');
  }
  return value as Record<string, unknown>;
}

export function readChapters(story: Story): { chapters: Chapter[]; period?: string } {
  // The first release stored a single plain-text chapter inside the envelope.
  let structured: unknown;
  if (story.text.trimStart().startsWith('{')) {
    try {
      structured = JSON.parse(story.text);
    } catch {
      // Legacy stories can contain ordinary prose beginning with a brace.
    }
  }
  if (typeof structured !== 'object' || structured === null ||
      !('version' in structured || 'chapters' in structured)) {
    return { chapters: [{
      id: 'cafe', title: story.title, text: story.text,
      images: story.assets.filter(({ mime }) => raster.test(mime)).map(asset => ({ asset, width: 4, height: 3 })),
      attachments: story.assets.filter(({ mime }) => !raster.test(mime)),
    }] };
  }

  const { version, chapters, period } = record(structured);
  if (version !== 2 || (period !== undefined && (typeof period !== 'string' || period.length > 160)) ||
      !Array.isArray(chapters) || chapters.length !== chapterIds.length) {
    throw new Error('Versión de capítulos inválida');
  }
  const assets = new Map(story.assets.map(asset => [asset.name, asset]));
  const used = new Set<string>();
  const result = chapters.map((entry: unknown, index) => {
    const { id, title, text, images, context } = record(entry);
    if (typeof id !== 'string' || id !== chapterIds[index] ||
        typeof title !== 'string' || !title.trim() || title.length > 160 ||
        typeof text !== 'string' || !text.trim() || text.length > 16_000 ||
        (context !== undefined && (typeof context !== 'string' || context.length > 180)) ||
        !Array.isArray(images) || images.length > 4 || (id === 'epilogue' && images.length > 0)) {
      throw new Error('Capítulo inválido');
    }
    const media = images.map((item: unknown) => {
      const { asset: name, width, height } = record(item);
      const asset = typeof name === 'string' ? assets.get(name) : undefined;
      if (!asset || used.has(asset.name) || !raster.test(asset.mime) ||
          typeof width !== 'number' || !Number.isSafeInteger(width) || width < 1 || width > 4096 ||
          typeof height !== 'number' || !Number.isSafeInteger(height) || height < 1 || height > 4096) {
        throw new Error('Imagen de capítulo inválida');
      }
      used.add(asset.name);
      return { asset, width, height };
    });
    return { id, title, text, ...(typeof context === 'string' ? { context } : {}), images: media, attachments: [] };
  });
  return { chapters: result, ...(typeof period === 'string' ? { period } : {}) };
}
