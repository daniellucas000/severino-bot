import { Injectable, Logger } from '@nestjs/common';
import { createAudioResource, StreamType } from '@discordjs/voice';
import type { AudioResource } from '@discordjs/voice';
import { spawn } from 'node:child_process';
import type { ChildProcessByStdio } from 'node:child_process';
import type { Readable, Writable } from 'node:stream';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { ErroDeMusica } from './music.errors.js';

const require = createRequire(import.meta.url);
const ffmpegExecutablePath: string | null = require('ffmpeg-static');

@Injectable()
export class YouTubeService {
  private readonly logger = new Logger(YouTubeService.name);
  private readonly ytDlpPath = resolve(process.cwd(), 'bin', 'yt-dlp');

  createAudioResource(url: string): AudioResource {
    if (!ffmpegExecutablePath) {
      throw new ErroDeMusica('Não foi possível localizar o FFmpeg.');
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
      },
    );

    const ffmpegProcess: ChildProcessByStdio<Writable, Readable, Readable> =
      spawn(ffmpegExecutablePath, ffmpegArgs, {
        stdio: ['pipe', 'pipe', 'pipe'],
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

    ffmpegProcess.on('error', (error) => {
      this.logger.error(`Falha ao executar FFmpeg: ${error.message}`);
      ytDlpProcess.kill();
    });

    ffmpegProcess.stdout.on('close', () => {
      ytDlpProcess.kill();
    });

    return createAudioResource(ffmpegProcess.stdout, {
      inputType: StreamType.Raw,
    });
  }
}
