import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { IntentsBitField } from 'discord.js';
import { NecordModule } from 'necord';
import { AppCommands } from './app.commands.js';
import { LinksModule } from './links/links.module.js';
import { MusicModule } from './music/music.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    NecordModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        token: config.getOrThrow<string>('DISCORD_TOKEN'),
        intents: [
          IntentsBitField.Flags.Guilds,
          IntentsBitField.Flags.GuildVoiceStates,
        ],
        development: [config.getOrThrow<string>('DISCORD_GUILD_ID')],
      }),
    }),
    LinksModule,
    MusicModule,
  ],
  providers: [AppCommands],
})
export class AppModule {}
