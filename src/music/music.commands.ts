import { Injectable } from '@nestjs/common';
import { GuildMember, MessageFlags } from 'discord.js';
import {
  Context,
  Options,
  StringOption,
  Subcommand,
  createCommandGroupDecorator,
} from 'necord';
import type { SlashCommandContext } from 'necord';
import { validateYouTubeUrl } from './audio-url.js';
import { MusicError } from './music.errors.js';
import { MusicService } from './music.service.js';
import { YouTubeService } from './youtube.service.js';

const MusicCommand = createCommandGroupDecorator({
  name: 'musica',
  description: 'Toca músicas do YouTube',
});

export class PlayTrackDto {
  @StringOption({
    name: 'url',
    description: 'Link de um vídeo do YouTube',
    required: true,
    max_length: 300,
  })
  url!: string;

  @StringOption({
    name: 'titulo',
    description: 'Nome para mostrar na fila',
    required: false,
    max_length: 80,
  })
  title?: string;
}

@Injectable()
@MusicCommand()
export class MusicCommands {
  constructor(
    private readonly musicService: MusicService,
    private readonly youtubeService: YouTubeService,
  ) {}

  @Subcommand({
    name: 'tocar',
    description: 'Toca ou enfileira uma música do YouTube',
  })
  async play(
    @Context() [interaction]: SlashCommandContext,
    @Options() dto: PlayTrackDto,
  ) {
    const voiceChannel =
      interaction.member instanceof GuildMember
        ? interaction.member.voice.channel
        : null;

    if (!voiceChannel) {
      return interaction.reply({
        content: 'Entre em um canal de voz primeiro.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (!voiceChannel.joinable) {
      return interaction.reply({
        content: 'Não tenho permissão para entrar nesse canal.',
        flags: MessageFlags.Ephemeral,
      });
    }

    await interaction.deferReply();

    try {
      const url = validateYouTubeUrl(dto.url);

      const metadata = await this.youtubeService.getTrackInfo(url.href);

      const title = (dto.title?.trim() || metadata.title).slice(0, 80);

      const result = await this.musicService.play(voiceChannel, {
        url: url.href,
        title,
        requestedBy: interaction.user.id,
      });

      return interaction.editReply({
        content:
          result === 'playing'
            ? `Tocando: ${title}`
            : `Adicionado à fila: ${title}`,
        allowedMentions: { parse: [] },
      });
    } catch (error) {
      const message =
        error instanceof MusicError
          ? error.message
          : 'Algo deu errado ao tocar.';

      return interaction.editReply({
        content: message,
        allowedMentions: { parse: [] },
      });
    }
  }

  @Subcommand({
    name: 'fila',
    description: 'Mostra o que está tocando e a fila',
  })
  async queue(@Context() [interaction]: SlashCommandContext) {
    const { currentTrack, queue } = this.musicService.getQueue(
      interaction.guildId!,
    );

    if (!currentTrack) {
      return interaction.reply({
        content: 'Não há nada tocando.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const upcomingTracks = queue
      .slice(0, 10)
      .map((track, index) => `${index + 1}. ${track.title}`);

    const remainingTracks =
      queue.length > 10 ? `\n… e mais ${queue.length - 10}` : '';

    return interaction.reply({
      content:
        `**Tocando:** ${currentTrack.title}\n${upcomingTracks.join('\n')}${remainingTracks}`.trim(),
      allowedMentions: { parse: [] },
    });
  }

  @Subcommand({
    name: 'pular',
    description: 'Pula a música atual',
  })
  async skip(@Context() [interaction]: SlashCommandContext) {
    const rejection = this.requireSameChannel(interaction);

    if (rejection) {
      return interaction.reply({
        content: rejection,
        flags: MessageFlags.Ephemeral,
      });
    }

    const skipped = this.musicService.skip(interaction.guildId!);

    return interaction.reply(
      skipped ? 'Música pulada.' : 'Não há nada tocando.',
    );
  }

  @Subcommand({
    name: 'sair',
    description: 'Limpa a fila e sai do canal de voz',
  })
  async leave(@Context() [interaction]: SlashCommandContext) {
    const rejection = this.requireSameChannel(interaction);

    if (rejection) {
      return interaction.reply({
        content: rejection,
        flags: MessageFlags.Ephemeral,
      });
    }

    this.musicService.stop(interaction.guildId!);

    return interaction.reply('Saí do canal de voz.');
  }

  private requireSameChannel(
    interaction: SlashCommandContext[0],
  ): string | null {
    const botChannelId = this.musicService.getBotChannelId(
      interaction.guildId!,
    );

    if (!botChannelId) {
      return 'O bot não está em nenhum canal de voz.';
    }

    const userChannelId =
      interaction.member instanceof GuildMember
        ? interaction.member.voice.channelId
        : null;

    return userChannelId === botChannelId
      ? null
      : 'Entre no mesmo canal de voz do bot para usar este comando.';
  }
}
