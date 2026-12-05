import { Injectable } from '@nestjs/common';
import { Context, SlashCommand } from 'necord';
import type { SlashCommandContext } from 'necord';

@Injectable()
export class AppCommands {
  @SlashCommand({ name: 'ping', description: 'Verifica se o bot está online' })
  public async ping(@Context() [interaction]: SlashCommandContext) {
    return interaction.reply('Pong!');
  }
}
