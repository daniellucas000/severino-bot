import { MusicError } from './music.errors.js';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function validateYouTubeUrl(value: string): URL {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new MusicError('Link inválido.');
  }

  if (url.protocol !== 'https:') {
    throw new MusicError('Utilize um link HTTPS do YouTube.');
  }

  const hostname = url.hostname.toLowerCase();

  if (!YOUTUBE_HOSTS.has(hostname) || url.username || url.password) {
    throw new MusicError('Envie um link válido do YouTube.');
  }

  const isShortUrl = hostname === 'youtu.be' || hostname === 'www.youtu.be';

  const hasVideoId = isShortUrl
    ? url.pathname.split('/').filter(Boolean).length === 1
    : url.pathname === '/watch'
      ? Boolean(url.searchParams.get('v'))
      : /^\/(shorts|live|embed)\/[^/]+\/?$/.test(url.pathname);

  if (!hasVideoId) {
    throw new MusicError(
      'O link não corresponde a um vídeo válido do YouTube.',
    );
  }

  return url;
}
