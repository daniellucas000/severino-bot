import { Module } from '@nestjs/common';
import { LinksCommands } from './links.commands.js';
import { LinksService } from './links.service.js';

@Module({ providers: [LinksService, LinksCommands] })
export class LinksModule {}
