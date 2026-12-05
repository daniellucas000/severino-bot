import { Injectable } from '@nestjs/common';
import { MessageFlags } from 'discord.js';
import {
  Context,
  Options,
  StringOption,
  Subcommand,
  createCommandGroupDecorator,
} from 'necord';
import type { SlashCommandContext } from 'necord';
import { LinksService } from './links.service.js';

const LinkCommand = createCommandGroupDecorator({
  name: 'link',
  description: 'Gerencia links',
});

export class AddLinkDto {
  @StringOption({
    name: 'url',
    description: 'Endereço do link',
    required: true,
    max_length: 200,
  })
  url!: string;

  @StringOption({
    name: 'description',
    description: 'Para que serve',
    required: true,
    max_length: 100,
  })
  description!: string;
}

@Injectable()
@LinkCommand()
export class LinksCommands {
  constructor(private readonly linksService: LinksService) {}

  @Subcommand({ name: 'adicionar', description: 'Registra um link' })
  async add(
    @Context() [interaction]: SlashCommandContext,
    @Options() dto: AddLinkDto,
  ) {
    try {
      this.linksService.add({
        guildId: interaction.guildId!,
        ...dto,
      });
    } catch {
      return interaction.reply({
        content: 'URL inválida.',
        flags: MessageFlags.Ephemeral,
      });
    }

    return interaction.reply('Link registrado.');
  }

  @Subcommand({ name: 'listar', description: 'Mostra os últimos links' })
  async list(@Context() [interaction]: SlashCommandContext) {
    const lines = this.linksService
      .findAll(interaction.guildId!)
      .slice(-5)
      .map((link) => `• ${link.description}: ${link.url}`);

    return interaction.reply({
      content: lines.join('\n') || 'Nenhum link registrado.',
      allowedMentions: { parse: [] },
    });
  }
}
