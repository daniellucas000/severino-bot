import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { IntentsBitField } from 'discord.js';
import { NecordModule } from 'necord';
import { AppCommands } from './app.commands.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    NecordModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        token: config.getOrThrow<string>('DISCORD_TOKEN'),
        intents: [IntentsBitField.Flags.Guilds],
        development: [config.getOrThrow<string>('DISCORD_GUILD_ID')],
      }),
    }),
  ],
  providers: [AppCommands],
})
export class AppModule {}
