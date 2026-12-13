import { isIP } from 'node:net';
import { ErroDeMusica } from './music.errors.js';

const YOUTUBE_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtu.be',
  'www.youtu.be',
]);

export function validarUrlDeAudio(text: string): URL {
  let url: URL;

  try {
    url = new URL(text);
  } catch {
    throw new ErroDeMusica('Link inválido.');
  }

  if (url.protocol !== 'https:') {
    throw new ErroDeMusica('Use um link https.');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');

  if (host === 'localhost' || host.endsWith('.localhost') || isIP(host) !== 0) {
    throw new ErroDeMusica('Use o endereço com nome de domínio, não um IP.');
  }

  return url;
}

export function isYouTubeUrl(url: URL): boolean {
  return YOUTUBE_HOSTS.has(url.hostname.toLowerCase());
}

export function tituloPadrao(url: URL): string {
  const fileName = decodeURIComponent(
    url.pathname.split('/').filter(Boolean).pop() ?? '',
  );

  return (fileName || url.hostname).slice(0, 80);
}
