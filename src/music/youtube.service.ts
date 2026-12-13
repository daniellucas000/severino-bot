import { Injectable, Logger } from '@nestjs/common';
import { createAudioResource, StreamType } from '@discordjs/voice';
import type { AudioResource } from '@discordjs/voice';
import { execFile, spawn } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { MusicError } from './music.errors.js';

const require = createRequire(import.meta.url);
const ffmpegExecutablePath = require('ffmpeg-static') as string | null;
const execFileAsync = promisify(execFile);

export interface YouTubeTrackInfo {
  title: string;
  duration: number;
}

@Injectable()
export class YouTubeService {
  private readonly logger = new Logger(YouTubeService.name);
  private readonly ytDlpPath = resolve(process.cwd(), 'bin', 'yt-dlp');

  async getTrackInfo(url: string): Promise<YouTubeTrackInfo> {
    try {
      const { stdout } = await execFileAsync(
        this.ytDlpPath,
        [
          '--dump-single-json',
          '--no-warnings',
          '--no-progress',
          '--no-playlist',
          '--skip-download',
          url,
        ],
        {
          maxBuffer: 10 * 1024 * 1024,
          timeout: 30_000,
          windowsHide: true,
        },
      );

      const metadata = JSON.parse(stdout) as {
        title?: string;
        duration?: number;
      };

      if (!metadata.title) {
        throw new MusicError('Não consegui identificar o título desse vídeo.');
      }

      return {
        title: metadata.title,
        duration: metadata.duration ?? 0,
      };
    } catch (error) {
      if (error instanceof MusicError) {
        throw error;
      }

      this.logger.error(
        `Falha ao obter informações do YouTube: ${String(error)}`,
      );

      throw new MusicError(
        'Não consegui obter informações desse vídeo do YouTube.',
      );
    }
  }

  createAudioResource(url: string): AudioResource {
    if (!ffmpegExecutablePath) {
      throw new MusicError('Não foi possível localizar o FFmpeg.');
    }

    const ytDlpArgs = [
      '--no-warnings',
      '--no-progress',
      '--no-playlist',
      '--format',
      'bestaudio',
      '--output',
      '-',
      url,
    ];

    const ffmpegArgs = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-i',
      'pipe:0',
      '-f',
      's16le',
      '-ar',
      '48000',
      '-ac',
      '2',
      'pipe:1',
    ];

    const ytDlpProcess: ChildProcessByStdio<null, Readable, Readable> = spawn(
      this.ytDlpPath,
      ytDlpArgs,
      {
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      },
    );

    const ffmpegProcess: ChildProcessByStdio<Writable, Readable, Readable> =
      spawn(ffmpegExecutablePath, ffmpegArgs, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });

    ytDlpProcess.stdout.pipe(ffmpegProcess.stdin);

    ytDlpProcess.stderr.on('data', (data: Buffer) => {
      this.logger.debug(`yt-dlp: ${data.toString().trim()}`);
    });

    ffmpegProcess.stderr.on('data', (data: Buffer) => {
      this.logger.error(`FFmpeg: ${data.toString().trim()}`);
    });

    ytDlpProcess.on('error', (error) => {
      this.logger.error(`Falha ao executar yt-dlp: ${error.message}`);

      ffmpegProcess.stdin.destroy(error);
    });

    ytDlpProcess.on('close', (code) => {
      if (code !== 0 && code !== null) {
        this.logger.error(`yt-dlp encerrou com código ${code}.`);
      }
    });

    ffmpegProcess.stdin.on('error', (error) => {
      if ((error as NodeJS.ErrnoException).code !== 'EPIPE') {
        this.logger.error(`Falha na entrada do FFmpeg: ${error.message}`);
      }
    });

    ffmpegProcess.on('error', (error) => {
      this.logger.error(`Falha ao executar FFmpeg: ${error.message}`);

      ytDlpProcess.kill();
    });

    ffmpegProcess.on('close', (code) => {
      if (code !== 0 && code !== null) {
        this.logger.error(`FFmpeg encerrou com código ${code}.`);
      }

      if (ytDlpProcess.exitCode === null) {
        ytDlpProcess.kill();
      }
    });

    ffmpegProcess.stdout.on('close', () => {
      if (ytDlpProcess.exitCode === null) {
        ytDlpProcess.kill();
      }
    });

    return createAudioResource(ffmpegProcess.stdout, {
      inputType: StreamType.Raw,
    });
  }
}
