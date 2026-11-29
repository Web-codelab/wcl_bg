export interface Track {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  viewCount?: string;
  publishedAt?: string;
}

export type SearchFilter = 'all' | 'lyrics' | 'lofi' | 'live' | 'instrumental';

export type RepeatMode = 'off' | 'all' | 'one';

export type AppTab = 'discover' | 'queue' | 'library' | 'background';
