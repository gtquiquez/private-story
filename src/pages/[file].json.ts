import type { APIRoute, GetStaticPaths } from 'astro';
import { buildPublication } from '../config/build-publication';

export const getStaticPaths: GetStaticPaths = () => (
  buildPublication.active ? [{ params: { file: 'payload' } }] : []
);

export const GET: APIRoute = async ({ url }) => {
  if (import.meta.env.DEV && buildPublication.mode === 'demo' && process.env.PRIVATE_STORY_LOCAL_ENVELOPE) {
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) {
      return new Response(null, { status: 404 });
    }
    const { readFile } = await import('node:fs/promises');
    try {
      const envelope = JSON.parse(await readFile(process.env.PRIVATE_STORY_LOCAL_ENVELOPE, 'utf8'));
      return Response.json(envelope, { headers: { 'Cache-Control': 'no-store' } });
    } catch {
      return Response.json({ error: 'Sobre local no disponible' }, { status: 500 });
    }
  }
  const envelopes = import.meta.glob<{ default: unknown }>('../content/*.enc.json');
  const path = buildPublication.mode === 'demo' ? 'demo' : 'story';
  const load = envelopes[`../content/${path}.enc.json`];
  if (!load) throw new Error(`Missing encrypted envelope: ${path}.enc.json`);
  return Response.json((await load()).default);
};
