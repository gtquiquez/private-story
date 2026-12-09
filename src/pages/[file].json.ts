import type { APIRoute, GetStaticPaths } from 'astro';
import { buildPublication } from '../config/build-publication';

export const getStaticPaths: GetStaticPaths = () => (
  buildPublication.active ? [{ params: { file: 'payload' } }] : []
);

export const GET: APIRoute = async () => {
  const envelopes = import.meta.glob<{ default: unknown }>('../content/*.enc.json');
  const path = buildPublication.mode === 'demo' ? 'demo' : 'story';
  const load = envelopes[`../content/${path}.enc.json`];
  if (!load) throw new Error(`Missing encrypted envelope: ${path}.enc.json`);
  return Response.json((await load()).default);
};
