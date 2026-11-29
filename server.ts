import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VIDEO_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const FILTER_SUFFIX_MAP: Record<string, string> = {
  all: 'song',
  lyrics: 'lyrics audio',
  lofi: 'lofi remix',
  live: 'live acoustic unplugged',
  instrumental: 'instrumental karaoke',
};

interface NormalizedTrack {
  id: string;
  title: string;
  channelTitle: string;
  thumbnail: string;
  duration: string;
  durationSeconds: number;
  viewCount?: string;
  publishedAt?: string;
}

function getYouTubeApiKey(): string {
  return (process.env.YOUTUBE_API_KEY || '').trim();
}

function parseIsoDuration(iso: string): {formatted: string; seconds: number} {
  const match = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!match) {
    return {formatted: '0:00', seconds: 0};
  }
  const hours = Number(match[1] || 0);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const totalSeconds = hours * 3600 + minutes * 60 + seconds;
  const paddedSec = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return {
      formatted: `${hours}:${String(minutes).padStart(2, '0')}:${paddedSec}`,
      seconds: totalSeconds,
    };
  }
  return {
    formatted: `${minutes}:${paddedSec}`,
    seconds: totalSeconds,
  };
}

function formatViewCount(raw?: string): string | undefined {
  if (!raw) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1)}B plays`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M plays`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K plays`;
  return `${num} plays`;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function extractYouTubeVideoId(input: string): string | null {
  const trimmed = input.trim();
  if (VIDEO_ID_REGEX.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const allowedHosts = new Set([
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'music.youtube.com',
      'youtu.be',
      'www.youtu.be',
    ]);
    if (!allowedHosts.has(host)) {
      return null;
    }
    if (host.includes('youtu.be')) {
      const candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
      return VIDEO_ID_REGEX.test(candidate) ? candidate : null;
    }
    const vParam = parsed.searchParams.get('v') || '';
    if (VIDEO_ID_REGEX.test(vParam)) {
      return vParam;
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if ((parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') && parts[1]) {
      return VIDEO_ID_REGEX.test(parts[1]) ? parts[1] : null;
    }
    return null;
  } catch {
    return null;
  }
}

async function fetchVideoDetails(videoIds: string[], apiKey: string): Promise<Map<string, {duration: string; durationSeconds: number; viewCount?: string; embeddable: boolean}>> {
  const map = new Map<string, {duration: string; durationSeconds: number; viewCount?: string; embeddable: boolean}>();
  if (videoIds.length === 0) return map;

  const url = new URL('https://www.googleapis.com/youtube/v3/videos');
  url.searchParams.set('part', 'contentDetails,statistics,status');
  url.searchParams.set('id', videoIds.join(','));
  url.searchParams.set('key', apiKey);

  const response = await fetch(url.toString());
  if (!response.ok) return map;

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      contentDetails?: {duration?: string};
      statistics?: {viewCount?: string};
      status?: {embeddable?: boolean};
    }>;
  };

  for (const item of data.items || []) {
    const dur = parseIsoDuration(item.contentDetails?.duration || '');
    map.set(item.id, {
      duration: dur.formatted,
      durationSeconds: dur.seconds,
      viewCount: formatViewCount(item.statistics?.viewCount),
      embeddable: item.status?.embeddable !== false,
    });
  }
  return map;
}

async function startServer() {
  const app = express();
  app.use(express.json({limit: '256kb'}));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ok: true});
  });

  app.get('/api/youtube/status', (_req: Request, res: Response) => {
    const apiKey = getYouTubeApiKey();
    res.json({
      configured: apiKey.length > 0,
      oembedAvailable: true,
    });
  });

  app.get('/api/youtube/search', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const filterKey = typeof req.query.filter === 'string' && req.query.filter in FILTER_SUFFIX_MAP ? req.query.filter : 'all';
    const pageToken = typeof req.query.pageToken === 'string' ? req.query.pageToken.trim() : '';

    if (!rawQuery) {
      res.status(400).json({error: 'MISSING_QUERY', message: 'Please enter a song name or artist to search.'});
      return;
    }

    if (rawQuery.length > 120) {
      res.status(400).json({error: 'QUERY_TOO_LONG', message: 'Search query must be 120 characters or fewer.'});
      return;
    }

    const apiKey = getYouTubeApiKey();
    if (!apiKey) {
      res.status(503).json({
        error: 'YOUTUBE_API_KEY_MISSING',
        message: 'YouTube Data API v3 key is not configured yet. Add YOUTUBE_API_KEY in AI Studio Secrets, or paste any YouTube song link directly to play.',
      });
      return;
    }

    try {
      const searchUrl = new URL('https://www.googleapis.com/youtube/v3/search');
      const suffix = FILTER_SUFFIX_MAP[filterKey] || '';
      const composedQuery = filterKey === 'all' ? rawQuery : `${rawQuery} ${suffix}`;

      searchUrl.searchParams.set('part', 'snippet');
      searchUrl.searchParams.set('type', 'video');
      searchUrl.searchParams.set('videoEmbeddable', 'true');
      searchUrl.searchParams.set('maxResults', '16');
      searchUrl.searchParams.set('q', composedQuery);
      searchUrl.searchParams.set('key', apiKey);
      if (pageToken && /^[A-Za-z0-9_-]{1,64}$/.test(pageToken)) {
        searchUrl.searchParams.set('pageToken', pageToken);
      }

      const ytRes = await fetch(searchUrl.toString());
      const payload = (await ytRes.json()) as {
        nextPageToken?: string;
        error?: {code?: number; message?: string; errors?: Array<{reason?: string}>};
        items?: Array<{
          id?: {videoId?: string};
          snippet?: {
            title?: string;
            channelTitle?: string;
            publishedAt?: string;
            thumbnails?: {
              high?: {url?: string};
              medium?: {url?: string};
              default?: {url?: string};
            };
          };
        }>;
      };

      if (!ytRes.ok) {
        const reason = payload.error?.errors?.[0]?.reason || 'YOUTUBE_API_ERROR';
        const message = payload.error?.message || 'Unable to reach YouTube Data API v3.';
        res.status(ytRes.status === 403 ? 403 : 502).json({
          error: reason,
          message,
        });
        return;
      }

      const rawItems = (payload.items || []).filter((item) => item.id?.videoId && VIDEO_ID_REGEX.test(item.id.videoId));
      const ids = rawItems.map((item) => item.id!.videoId!);
      const detailsMap = await fetchVideoDetails(ids, apiKey);

      const tracks: NormalizedTrack[] = [];
      for (const item of rawItems) {
        const videoId = item.id!.videoId!;
        const details = detailsMap.get(videoId);
        if (details && !details.embeddable) {
          continue;
        }
        const thumb =
          item.snippet?.thumbnails?.high?.url ||
          item.snippet?.thumbnails?.medium?.url ||
          item.snippet?.thumbnails?.default?.url ||
          `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

        tracks.push({
          id: videoId,
          title: decodeHtmlEntities(item.snippet?.title || 'Untitled Track'),
          channelTitle: decodeHtmlEntities(item.snippet?.channelTitle || 'YouTube'),
          thumbnail: thumb,
          duration: details?.duration || '0:00',
          durationSeconds: details?.durationSeconds || 0,
          viewCount: details?.viewCount,
          publishedAt: item.snippet?.publishedAt,
        });
      }

      res.json({
        tracks,
        nextPageToken: payload.nextPageToken || null,
      });
    } catch {
      res.status(502).json({
        error: 'NETWORK_ERROR',
        message: 'Failed to contact YouTube Data API v3.',
      });
    }
  });

  app.get('/api/youtube/resolve', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const videoId = extractYouTubeVideoId(rawUrl);

    if (!videoId) {
      res.status(400).json({
        error: 'INVALID_YOUTUBE_URL',
        message: 'Please provide a valid YouTube video URL or 11-character video ID.',
      });
      return;
    }

    const apiKey = getYouTubeApiKey();
    if (apiKey) {
      try {
        const url = new URL('https://www.googleapis.com/youtube/v3/videos');
        url.searchParams.set('part', 'snippet,contentDetails,statistics,status');
        url.searchParams.set('id', videoId);
        url.searchParams.set('key', apiKey);
        const ytRes = await fetch(url.toString());
        if (ytRes.ok) {
          const data = (await ytRes.json()) as {
            items?: Array<{
              id: string;
              snippet?: {title?: string; channelTitle?: string; thumbnails?: {high?: {url?: string}; medium?: {url?: string}}};
              contentDetails?: {duration?: string};
              statistics?: {viewCount?: string};
              status?: {embeddable?: boolean};
            }>;
          };
          const item = data.items?.[0];
          if (item) {
            if (item.status?.embeddable === false) {
              res.status(422).json({
                error: 'EMBED_DISABLED',
                message: 'The uploader disabled embedded playback for this video.',
              });
              return;
            }
            const dur = parseIsoDuration(item.contentDetails?.duration || '');
            res.json({
              track: {
                id: videoId,
                title: item.snippet?.title || 'YouTube Track',
                channelTitle: item.snippet?.channelTitle || 'YouTube',
                thumbnail:
                  item.snippet?.thumbnails?.high?.url ||
                  item.snippet?.thumbnails?.medium?.url ||
                  `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
                duration: dur.formatted,
                durationSeconds: dur.seconds,
                viewCount: formatViewCount(item.statistics?.viewCount),
              } satisfies NormalizedTrack,
            });
            return;
          }
        }
      } catch {
        // Fall through to oEmbed resolution
      }
    }

    try {
      const oembedUrl = new URL('https://www.youtube.com/oembed');
      oembedUrl.searchParams.set('url', `https://www.youtube.com/watch?v=${videoId}`);
      oembedUrl.searchParams.set('format', 'json');

      const oembedRes = await fetch(oembedUrl.toString());
      if (!oembedRes.ok) {
        res.status(404).json({
          error: 'VIDEO_NOT_FOUND',
          message: 'Could not load metadata for that YouTube video. It may be private or unavailable.',
        });
        return;
      }

      const oembed = (await oembedRes.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };

      res.json({
        track: {
          id: videoId,
          title: oembed.title || 'YouTube Track',
          channelTitle: oembed.author_name || 'YouTube',
          thumbnail: oembed.thumbnail_url || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
          duration: 'Live / Stream',
          durationSeconds: 0,
        } satisfies NormalizedTrack,
      });
    } catch {
      res.status(502).json({
        error: 'RESOLVE_FAILED',
        message: 'Could not resolve the YouTube video link.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Swara Music server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
