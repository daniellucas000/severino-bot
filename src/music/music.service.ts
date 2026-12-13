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
const CONNECTION_TIMEOUT_MS = 20_000;
const RECONNECTION_TIMEOUT_MS = 5_000;

@Injectable()
export class MusicService implements OnModuleDestroy {
  private readonly logger = new Logger(MusicService.name);

  private readonly guilds = new Map<string, GuildQueue>();
  private readonly pendingConnections = new Map<string, Promise<GuildQueue>>();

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

    if (!guildQueue) {
      guildQueue = await this.getOrCreateGuildQueue(channel);
    }

    if (guildQueue.channelId !== channel.id) {
      throw new MusicError(
        'O bot já está tocando em outro canal de voz deste servidor.',
      );
    }

    if (guildQueue.queue.length >= MAX_QUEUE_SIZE) {
      throw new MusicError(
        `A fila está cheia (máximo de ${MAX_QUEUE_SIZE} músicas).`,
      );
    }

    clearTimeout(guildQueue.inactivityTimer);
    guildQueue.inactivityTimer = undefined;

    guildQueue.queue.push(track);

    if (
      !guildQueue.currentTrack &&
      guildQueue.player.state.status === AudioPlayerStatus.Idle
    ) {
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

    return guildQueue.player.stop(true);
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
    guildQueue.currentTrack = undefined;

    guildQueue.player.stop(true);

    if (
      guildQueue.connection.state.status !== VoiceConnectionStatus.Destroyed
    ) {
      guildQueue.connection.destroy();
    }

    this.logger.log(`Fila encerrada no servidor ${guildId}.`);

    return true;
  }

  onModuleDestroy(): void {
    for (const guildId of [...this.guilds.keys()]) {
      this.stop(guildId);
    }
  }

  private async getOrCreateGuildQueue(
    channel: VoiceBasedChannel,
  ): Promise<GuildQueue> {
    const guildId = channel.guild.id;

    const existingQueue = this.guilds.get(guildId);

    if (existingQueue) {
      return existingQueue;
    }

    const pendingConnection = this.pendingConnections.get(guildId);

    if (pendingConnection) {
      const guildQueue = await pendingConnection;

      if (guildQueue.channelId !== channel.id) {
        throw new MusicError(
          'O bot já está entrando em outro canal de voz deste servidor.',
        );
      }

      return guildQueue;
    }

    const connectionPromise = this.joinChannel(channel);

    this.pendingConnections.set(guildId, connectionPromise);

    try {
      return await connectionPromise;
    } finally {
      if (this.pendingConnections.get(guildId) === connectionPromise) {
        this.pendingConnections.delete(guildId);
      }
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
      await entersState(
        connection,
        VoiceConnectionStatus.Ready,
        CONNECTION_TIMEOUT_MS,
      );

      if (connection.state.status !== VoiceConnectionStatus.Ready) {
        throw new MusicError('A conexão com o canal de voz foi interrompida.');
      }
    } catch (error) {
      if (connection.state.status !== VoiceConnectionStatus.Destroyed) {
        connection.destroy();
      }

      if (error instanceof MusicError) {
        throw error;
      }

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
      if (this.guilds.get(guildId) !== guildQueue) {
        return;
      }

      guildQueue.currentTrack = undefined;

      this.playNext(guildId);
    });

    player.on('error', (error) => {
      this.logger.error(
        `Falha ao reproduzir ${guildQueue.currentTrack?.title}: ${error.message}`,
        error.stack,
      );

      if (this.guilds.get(guildId) !== guildQueue) {
        return;
      }

      guildQueue.currentTrack = undefined;

      this.playNext(guildId);
    });

    connection.on(VoiceConnectionStatus.Disconnected, async () => {
      try {
        await entersState(
          connection,
          VoiceConnectionStatus.Signalling,
          RECONNECTION_TIMEOUT_MS,
        );
      } catch {
        try {
          await entersState(
            connection,
            VoiceConnectionStatus.Connecting,
            RECONNECTION_TIMEOUT_MS,
          );
        } catch {
          this.stop(guildId);
        }
      }
    });

    connection.on('stateChange', (_, newState) => {
      if (
        newState.status === VoiceConnectionStatus.Destroyed &&
        this.guilds.get(guildId) === guildQueue
      ) {
        this.stop(guildId);
      }
    });

    this.logger.log(
      `Conectado ao canal ${channel.name} no servidor ${guildId}.`,
    );

    return guildQueue;
  }

  private playNext(guildId: string): void {
    const guildQueue = this.guilds.get(guildId);

    if (!guildQueue) {
      return;
    }

    clearTimeout(guildQueue.inactivityTimer);
    guildQueue.inactivityTimer = undefined;

    const track = guildQueue.queue.shift();

    if (!track) {
      guildQueue.currentTrack = undefined;

      guildQueue.inactivityTimer = setTimeout(() => {
        this.stop(guildId);
      }, INACTIVITY_TIMEOUT_MS);

      return;
    }

    guildQueue.currentTrack = track;

    try {
      const resource = this.youtubeService.createAudioResource(track.url);

      guildQueue.player.play(resource);

      this.logger.log(`Reproduzindo: ${track.title}`);
    } catch (error) {
      this.logger.error(
        `Não consegui iniciar ${track.title}: ${String(error)}`,
      );

      guildQueue.currentTrack = undefined;

      this.playNext(guildId);
    }
  }
}
