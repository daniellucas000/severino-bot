import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import {
  AudioPlayerStatus,
  VoiceConnectionStatus,
  createAudioPlayer,
  entersState,
  joinVoiceChannel,
} from '@discordjs/voice';
import type { AudioPlayer, VoiceConnection } from '@discordjs/voice';
import type { VoiceBasedChannel } from 'discord.js';
import { MusicError } from './music.errors.js';
import { YouTubeService } from './youtube.service.js';

export interface Track {
  url: string;
  title: string;
  requestedBy: string;
}

interface GuildQueue {
  connection: VoiceConnection;
  player: AudioPlayer;
  channelId: string;
  queue: Track[];
  currentTrack?: Track;
  inactivityTimer?: NodeJS.Timeout;
}

const MAX_QUEUE_SIZE = 20;
const INACTIVITY_TIMEOUT_MS = 2 * 60_000;

@Injectable()
export class MusicService implements OnModuleDestroy {
  private readonly logger = new Logger(MusicService.name);
  private readonly guilds = new Map<string, GuildQueue>();

  constructor(private readonly youtubeService: YouTubeService) {}

  async play(
    channel: VoiceBasedChannel,
    track: Track,
  ): Promise<'playing' | 'queued'> {
    const guildId = channel.guild.id;
    let guildQueue = this.guilds.get(guildId);

    if (guildQueue && guildQueue.channelId !== channel.id) {
      throw new MusicError(
        'O bot já está tocando em outro canal de voz deste servidor.',
      );
    }

    if (guildQueue && guildQueue.queue.length >= MAX_QUEUE_SIZE) {
      throw new MusicError(
        `A fila está cheia (máximo de ${MAX_QUEUE_SIZE} músicas).`,
      );
    }

    guildQueue ??= await this.joinChannel(channel);

    guildQueue.queue.push(track);

    if (!guildQueue.currentTrack) {
      this.playNext(guildId);
      return 'playing';
    }

    return 'queued';
  }

  skip(guildId: string): boolean {
    const guildQueue = this.guilds.get(guildId);

    if (!guildQueue?.currentTrack) {
      return false;
    }

    guildQueue.player.stop(true);

    return true;
  }

  getQueue(guildId: string): {
    currentTrack?: Track;
    queue: Track[];
  } {
    const guildQueue = this.guilds.get(guildId);

    return {
      currentTrack: guildQueue?.currentTrack,
      queue: [...(guildQueue?.queue ?? [])],
    };
  }

  getBotChannelId(guildId: string): string | undefined {
    return this.guilds.get(guildId)?.channelId;
  }

  stop(guildId: string): boolean {
    const guildQueue = this.guilds.get(guildId);

    if (!guildQueue) {
      return false;
    }

    this.guilds.delete(guildId);

    clearTimeout(guildQueue.inactivityTimer);

    guildQueue.queue.length = 0;
    guildQueue.player.stop(true);

    if (
      guildQueue.connection.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      guildQueue.connection.destroy();
    }

    return true;
  }

  onModuleDestroy(): void {
    for (const guildId of [...this.guilds.keys()]) {
      this.stop(guildId);
    }
  }

  private async joinChannel(channel: VoiceBasedChannel): Promise<GuildQueue> {
    const guildId = channel.guild.id;

    const connection = joinVoiceChannel({
      channelId: channel.id,
      guildId,
      adapterCreator: channel.guild.voiceAdapterCreator,
      selfDeaf: true,
    });

    try {
      await entersState(connection, VoiceConnectionStatus.Ready, 20_000);
    } catch {
      connection.destroy();

      throw new MusicError('Não consegui entrar no canal de voz.');
    }

    const player = createAudioPlayer();

    connection.subscribe(player);

    const guildQueue: GuildQueue = {
      connection,
      player,
      channelId: channel.id,
      queue: [],
    };

    this.guilds.set(guildId, guildQueue);

    player.on(AudioPlayerStatus.Idle, () => {
      this.playNext(guildId);
    });

    player.on('error', (error) => {
      this.logger.error(
        `Falha ao tocar ${guildQueue.currentTrack?.title}: ${error.message}`,
      );
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await Promise.race([
          entersState(connection, VoiceConnectionStatus.Signalling, 5_000),
          entersState(connection, VoiceConnectionStatus.Connecting, 5_000),
        ]);
      } catch {
        this.stop(guildId);
      }
    });

    return guildQueue;
  }

  private playNext(guildId: string): void {
    const guildQueue = this.guilds.get(guildId);

    if (!guildQueue) {
      return;
    }

    clearTimeout(guildQueue.inactivityTimer);

    const track = guildQueue.queue.shift();

    guildQueue.currentTrack = track;

    if (!track) {
      guildQueue.inactivityTimer = setTimeout(
        () => this.stop(guildId),
        INACTIVITY_TIMEOUT_MS,
      );

      return;
    }

    try {
      const resource = this.youtubeService.createAudioResource(track.url);

      guildQueue.player.play(resource);
    } catch (error) {
      this.logger.error(
        `Não consegui iniciar ${track.title}: ${String(error)}`,
      );

      guildQueue.currentTrack = undefined;

      this.playNext(guildId);
    }
  }
}
