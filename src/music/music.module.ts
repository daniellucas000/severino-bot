import { Module } from '@nestjs/common';
import { MusicCommands } from './music.commands.js';
import { MusicService } from './music.service.js';
import { YouTubeService } from './youtube.service.js';

@Module({
  providers: [MusicCommands, MusicService, YouTubeService],
})
export class MusicModule {}
