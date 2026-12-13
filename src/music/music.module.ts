import { Module } from '@nestjs/common';
import { MusicCommands } from './music.commands.js';
import { MusicService } from './music.service.js';

@Module({ providers: [MusicService, MusicCommands] })
export class MusicModule {}
