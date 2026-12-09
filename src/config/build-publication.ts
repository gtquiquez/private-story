import config from '../../config/publication.json';
import { publicationState } from './publication.mjs';

const pages = process.env.PUBLICATION_MODE === 'pages';
const publication = publicationState(config);

export const buildPublication = {
  mode: pages ? 'pages' : 'demo',
  active: !pages || publication.status === 'active',
  expiresAt: pages ? publication.expiresAt : null,
} as const;
