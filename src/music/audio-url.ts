import { isIP } from 'node:net';
import { ErroDeMusica } from './music.errors.js';

export function validarUrlDeAudio(texto: string): URL {
  let url: URL;
  try {
    url = new URL(texto);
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

export function tituloPadrao(url: URL): string {
  const arquivo = decodeURIComponent(
    url.pathname.split('/').filter(Boolean).pop() ?? '',
  );
  return (arquivo || url.hostname).slice(0, 80);
}
