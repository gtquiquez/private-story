import { expect, it } from 'vitest';
import demo from '../../src/content/demo.enc.json';
import { decryptStory } from '../../src/security/crypto';
import { readChapters } from '../../src/navigation/chapters';

it('lee los ocho capítulos del sobre autenticado sin publicar su texto', async () => {
  const story = await decryptStory(demo, 'demo-private-story-2026');
  const { chapters } = readChapters(story);
  expect(chapters).toHaveLength(8);
  expect(chapters[0]?.images[0]?.asset.name).toBe('brujula.png');
  expect(chapters[7]).toMatchObject({ id: 'epilogue', title: 'Carta de prueba', images: [] });
});

it('conserva los sobres de la primera fase, incluso texto que empieza con una llave', () => {
  const { chapters } = readChapters({ title: 'Legado', text: '{texto}', assets: [] });
  expect(chapters).toHaveLength(1);
  expect(chapters[0]?.text).toBe('{texto}');
});

it('rechaza un capítulo reordenado o una imagen ausente del sobre', async () => {
  const story = await decryptStory(demo, 'demo-private-story-2026');
  const chapterData = JSON.parse(story.text);
  expect(() => readChapters({ ...story, assets: [] })).toThrow('Imagen');
  chapterData.chapters.reverse();
  expect(() => readChapters({ ...story, text: JSON.stringify(chapterData) })).toThrow('Capítulo');
});
