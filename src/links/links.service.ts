import { Injectable } from '@nestjs/common';

export interface Link {
  guildId: string;
  url: string;
  description: string;
}

@Injectable()
export class LinksService {
  private readonly links: Link[] = [];

  add(link: Link): void {
    const { protocol } = new URL(link.url);

    if (protocol !== 'http:' && protocol !== 'https:') {
      throw new Error('Invalid URL');
    }

    this.links.push(link);
  }

  findAll(guildId: string): Link[] {
    return this.links.filter((link) => link.guildId === guildId);
  }
}
