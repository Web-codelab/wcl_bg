import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Compass,
  Heart,
  History,
  KeyRound,
  Link2,
  ListMusic,
  Loader2,
  Lock,
  Music2,
  Pause,
  Play,
  Radio,
  Search,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import {BackgroundGuideView} from './components/BackgroundGuideView';
import {NowPlayingPanel} from './components/NowPlayingPanel';
import {OfflineIndicator} from './components/OfflineIndicator';
import {PWAInstallButton} from './components/PWAInstallButton';
import {TrackRow} from './components/TrackRow';
import {YouTubePlayerFrame, type YouTubePlayerHandle} from './components/YouTubePlayerFrame';
import {useBackgroundAudio} from './hooks/useBackgroundAudio';
import type {AppTab, RepeatMode, SearchFilter, Track} from './types/music';

const STORAGE_FAVORITES_KEY = 'swara_favorites_v1';
const STORAGE_HISTORY_KEY = 'swara_history_v1';
const STORAGE_QUEUE_KEY = 'swara_queue_v1';

const SEARCH_FILTERS: Array<{id: SearchFilter; label: string}> = [
  {id: 'all', label: 'All Songs'},
  {id: 'lyrics', label: 'Lyrics'},
  {id: 'lofi', label: 'Lo-Fi'},
  {id: 'live', label: 'Live / Unplugged'},
  {id: 'instrumental', label: 'Instrumental'},
];

const QUICK_PROMPTS = [
  'Arijit Singh hits',
  'Hindi Lo-Fi chill',
  'Punjabi top tracks',
  'Coke Studio acoustic',
  '90s Bollywood classics',
];

function readStoredTracks(key: string): Track[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function looksLikeYouTubeLink(value: string): boolean {
  const trimmed = value.trim();
  if (/^[A-Za-z0-9_-]{11}$/.test(trimmed)) return true;
  return /^(https?:\/\/)?(www\.|m\.|music\.)?(youtube\.com|youtu\.be)\//i.test(trimmed);
}

export default function App() {
  const playerRef = useRef<YouTubePlayerHandle | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('discover');
  const [librarySubTab, setLibrarySubTab] = useState<'favorites' | 'history'>('favorites');

  const [apiConfigured, setApiConfigured] = useState<boolean>(false);
  const [statusLoaded, setStatusLoaded] = useState<boolean>(false);

  const [query, setQuery] = useState('');
  const [searchFilter, setSearchFilter] = useState<SearchFilter>('all');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [nextPageToken, setNextPageToken] = useState<string | null>(null);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [queue, setQueue] = useState<Track[]>(() => readStoredTracks(STORAGE_QUEUE_KEY));
  const [favorites, setFavorites] = useState<Track[]>(() => readStoredTracks(STORAGE_FAVORITES_KEY));
  const [history, setHistory] = useState<Track[]>(() => readStoredTracks(STORAGE_HISTORY_KEY));

  const [currentTrack, setCurrentTrack] = useState<Track | null>(() => {
    const initialQueue = readStoredTracks(STORAGE_QUEUE_KEY);
    return initialQueue[0] || null;
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(85);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [showVideo, setShowVideo] = useState(false);
  const [backgroundKeepAlive, setBackgroundKeepAlive] = useState(true);
  const [playerError, setPlayerError] = useState<string | null>(null);
  const [isMobileSheetOpen, setIsMobileSheetOpen] = useState(false);
  const [sleepMinutesLeft, setSleepMinutesLeft] = useState<number | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 2600);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    localStorage.setItem(STORAGE_QUEUE_KEY, JSON.stringify(queue));
  }, [queue]);

  useEffect(() => {
    localStorage.setItem(STORAGE_FAVORITES_KEY, JSON.stringify(favorites));
  }, [favorites]);

  useEffect(() => {
    localStorage.setItem(STORAGE_HISTORY_KEY, JSON.stringify(history));
  }, [history]);

  // Check server YouTube Data API v3 readiness
  useEffect(() => {
    fetch('/api/youtube/status')
      .then((res) => res.json())
      .then((data: {configured?: boolean}) => {
        setApiConfigured(Boolean(data.configured));
      })
      .catch(() => {
        setApiConfigured(false);
      })
      .finally(() => setStatusLoaded(true));
  }, []);

  // Sleep timer countdown
  useEffect(() => {
    if (sleepMinutesLeft === null) return;
    if (sleepMinutesLeft <= 0) {
      playerRef.current?.pause();
      setIsPlaying(false);
      setSleepMinutesLeft(null);
      showToast('Sleep timer ended — playback paused');
      return;
    }
    const timer = window.setTimeout(() => {
      setSleepMinutesLeft((m) => (m !== null ? m - 1 : null));
    }, 60_000);
    return () => window.clearTimeout(timer);
  }, [sleepMinutesLeft, showToast]);

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);

  const recordHistory = useCallback((track: Track) => {
    setHistory((prev) => [track, ...prev.filter((t) => t.id !== track.id)].slice(0, 40));
  }, []);

  const handlePlayTrack = useCallback(
    (track: Track) => {
      setPlayerError(null);
      if (currentTrack?.id === track.id) {
        if (isPlaying) {
          playerRef.current?.pause();
        } else {
          playerRef.current?.play();
        }
        return;
      }

      setCurrentTrack(track);
      setCurrentTime(0);
      setDuration(track.durationSeconds || 0);
      setIsPlaying(true);
      recordHistory(track);

      setQueue((prev) => {
        if (prev.some((item) => item.id === track.id)) return prev;
        return [track, ...prev];
      });
    },
    [currentTrack, isPlaying, recordHistory]
  );

  const handleAddToQueue = useCallback(
    (track: Track) => {
      setQueue((prev) => {
        if (prev.some((item) => item.id === track.id)) {
          showToast('Already in queue');
          return prev;
        }
        showToast('Added to Up Next queue');
        return [...prev, track];
      });
    },
    [showToast]
  );

  const handleRemoveFromQueue = useCallback((trackId: string) => {
    setQueue((prev) => prev.filter((item) => item.id !== trackId));
  }, []);

  const handleToggleFavorite = useCallback(
    (track: Track) => {
      setFavorites((prev) => {
        const exists = prev.some((item) => item.id === track.id);
        if (exists) {
          showToast('Removed from Favorites');
          return prev.filter((item) => item.id !== track.id);
        }
        showToast('Saved to Favorites');
        return [track, ...prev];
      });
    },
    [showToast]
  );

  const handleNext = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === 'one' && currentTrack) {
      playerRef.current?.seekTo(0);
      playerRef.current?.play();
      return;
    }

    const currentIndex = currentTrack ? queue.findIndex((t) => t.id === currentTrack.id) : -1;
    let nextTrack: Track | undefined;

    if (shuffle && queue.length > 1) {
      const candidates = queue.filter((t) => t.id !== currentTrack?.id);
      nextTrack = candidates[Math.floor(Math.random() * candidates.length)];
    } else if (currentIndex >= 0 && currentIndex + 1 < queue.length) {
      nextTrack = queue[currentIndex + 1];
    } else if (repeat === 'all' && queue.length > 0) {
      nextTrack = queue[0];
    }

    if (nextTrack) {
      setPlayerError(null);
      setCurrentTrack(nextTrack);
      setCurrentTime(0);
      setDuration(nextTrack.durationSeconds || 0);
      setIsPlaying(true);
      recordHistory(nextTrack);
    } else {
      setIsPlaying(false);
    }
  }, [queue, repeat, currentTrack, shuffle, recordHistory]);

  const handlePrev = useCallback(() => {
    if (!currentTrack) return;
    if (currentTime > 4) {
      playerRef.current?.seekTo(0);
      return;
    }
    if (queue.length === 0) return;
    const currentIndex = queue.findIndex((t) => t.id === currentTrack.id);
    const prevIndex = currentIndex > 0 ? currentIndex - 1 : queue.length - 1;
    const prevTrack = queue[prevIndex];
    if (prevTrack) {
      setPlayerError(null);
      setCurrentTrack(prevTrack);
      setCurrentTime(0);
      setDuration(prevTrack.durationSeconds || 0);
      setIsPlaying(true);
      recordHistory(prevTrack);
    }
  }, [currentTrack, currentTime, queue, recordHistory]);

  const handleSeek = useCallback((seconds: number) => {
    setCurrentTime(seconds);
    playerRef.current?.seekTo(seconds);
  }, []);

  const handlePlay = useCallback(() => {
    playerRef.current?.play();
    setIsPlaying(true);
  }, []);

  const handlePause = useCallback(() => {
    playerRef.current?.pause();
    setIsPlaying(false);
  }, []);

  const {wakeLockSupported, wakeLockActive, toggleWakeLock, primeAudioAnchor} = useBackgroundAudio({
    currentTrack,
    isPlaying,
    currentTime,
    duration,
    backgroundKeepAlive,
    onPlay: handlePlay,
    onPause: handlePause,
    onNext: handleNext,
    onPrev: handlePrev,
    onSeek: handleSeek,
  });

  const handleTogglePlay = useCallback(() => {
    primeAudioAnchor();
    if (isPlaying) {
      handlePause();
    } else {
      handlePlay();
    }
  }, [isPlaying, handlePause, handlePlay, primeAudioAnchor]);

  const executeSearch = useCallback(
    async (searchText: string, filter: SearchFilter, pageToken?: string) => {
      const trimmed = searchText.trim();
      if (!trimmed) return;

      setIsSearching(true);
      setSearchError(null);
      setHasSearched(true);

      try {
        if (looksLikeYouTubeLink(trimmed)) {
          const res = await fetch(`/api/youtube/resolve?url=${encodeURIComponent(trimmed)}`);
          const data = (await res.json()) as {track?: Track; message?: string};
          if (!res.ok || !data.track) {
            setSearchError(data.message || 'Could not load that YouTube link.');
            return;
          }
          setSearchResults((prev) => [data.track!, ...prev.filter((t) => t.id !== data.track!.id)]);
          setNextPageToken(null);
          primeAudioAnchor();
          handlePlayTrack(data.track);
          return;
        }

        const params = new URLSearchParams({
          q: trimmed,
          filter,
        });
        if (pageToken) params.set('pageToken', pageToken);

        const res = await fetch(`/api/youtube/search?${params.toString()}`);
        const data = (await res.json()) as {
          tracks?: Track[];
          nextPageToken?: string | null;
          error?: string;
          message?: string;
        };

        if (!res.ok) {
          setSearchError(data.message || 'Search failed.');
          if (!pageToken) setSearchResults([]);
          return;
        }

        const incoming = data.tracks || [];
        setSearchResults((prev) => (pageToken ? [...prev, ...incoming] : incoming));
        setNextPageToken(data.nextPageToken || null);
      } catch {
        setSearchError('Network error while searching YouTube.');
      } finally {
        setIsSearching(false);
      }
    },
    [handlePlayTrack, primeAudioAnchor]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActiveTab('discover');
    executeSearch(query, searchFilter);
  };

  const handleFilterClick = (nextFilter: SearchFilter) => {
    setSearchFilter(nextFilter);
    if (query.trim() && !looksLikeYouTubeLink(query)) {
      executeSearch(query, nextFilter);
    }
  };

  const handlePlayerStateChange = useCallback(
    (state: 'playing' | 'paused' | 'buffering' | 'ended') => {
      if (state === 'playing') {
        setIsPlaying(true);
        setIsBuffering(false);
        setPlayerError(null);
      } else if (state === 'paused') {
        setIsPlaying(false);
        setIsBuffering(false);
      } else if (state === 'buffering') {
        setIsBuffering(true);
      } else if (state === 'ended') {
        setIsBuffering(false);
        handleNext();
      }
    },
    [handleNext]
  );

  const handlePlayerProgress = useCallback((curr: number, dur: number) => {
    setCurrentTime(curr);
    if (dur > 0) setDuration(dur);
  }, []);

  const handlePlayerError = useCallback(
    (message: string) => {
      setPlayerError(message);
      setIsBuffering(false);
      setIsPlaying(false);
    },
    []
  );

  const playFromRow = useCallback(
    (track: Track) => {
      primeAudioAnchor();
      handlePlayTrack(track);
    },
    [handlePlayTrack, primeAudioAnchor]
  );

  // Determine video player container classes without ever unmounting the iframe
  const showVisibleVideo = showVideo && Boolean(currentTrack);
  const videoContainerClass = showVisibleVideo
    ? isMobileSheetOpen
      ? 'fixed inset-x-4 top-16 z-50 aspect-video overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl lg:inset-auto lg:right-8 lg:top-24 lg:w-[360px]'
      : 'hidden lg:block fixed right-8 top-24 z-30 aspect-video w-[360px] overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl'
    : 'fixed bottom-0 right-0 -z-10 h-[135px] w-[240px] opacity-0 pointer-events-none';

  return (
    <div className="min-h-screen bg-[#0B0C10] text-[#F4F4F5]">
      {/* Persistent YouTube Player Engine (never unmounted across tabs or sheets) */}
      <div className={videoContainerClass} aria-hidden={!showVisibleVideo}>
        <YouTubePlayerFrame
          ref={playerRef}
          videoId={currentTrack?.id || null}
          volume={volume}
          onStateChange={handlePlayerStateChange}
          onProgress={handlePlayerProgress}
          onError={handlePlayerError}
        />
      </div>

      {/* Top Navigation Bar (Strict 3-Zone Contract; static on mobile to honor <=15% sticky cap) */}
      <header className="border-b border-zinc-800/80 bg-[#0B0C10]/95 backdrop-blur-md lg:sticky lg:top-0 lg:z-30">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('discover')}
            className="font-display text-lg font-extrabold tracking-tight text-zinc-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 rounded-lg"
          >
            WCl BG PLAY
          </button>

          {/* Zone 2: Desktop single-line nav links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium text-zinc-400">
            {(
              [
                ['discover', 'Discover'],
                ['queue', `Queue (${queue.length})`],
                ['library', 'Library'],
                ['background', 'Background'],
              ] as Array<[AppTab, string]>
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-zinc-100 ${
                  activeTab === tabId ? 'text-zinc-100 underline decoration-rose-500 decoration-2 underline-offset-8' : ''
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setActiveTab('background')}
              className="inline-flex items-center gap-2 rounded-xl border border-zinc-800 bg-[#13151B] px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 min-h-[40px] lg:hidden"
            >
              <Lock className="h-3.5 w-3.5 text-rose-400" />
              <span>Setup</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Responsive Workspace (1440px desktop 2-column split, mobile thumb-zone padding) */}
      <main className="mx-auto max-w-[1440px] px-4 pt-5 pb-36 sm:px-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:px-8 lg:py-8">
        {/* Left / Center Primary Content Column */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Persistent Search & Direct Link Bar */}
          <form onSubmit={handleSearchSubmit} className="space-y-3">
            <div className="flex items-center gap-2 rounded-2xl border border-zinc-800 bg-[#13151B] p-1.5 focus-within:border-rose-500/60 transition-colors">
              <div className="flex h-11 w-10 shrink-0 items-center justify-center text-zinc-400">
                <Search className="h-5 w-5" />
              </div>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search YouTube songs or paste any YouTube URL..."
                aria-label="Search YouTube songs or paste a YouTube link"
                className="min-w-0 flex-1 bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={isSearching || !query.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isSearching ? <Loader2 className="h-4 w-4 animate-spin" /> : <span>Search</span>}
              </button>
            </div>

            {/* Interactive Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {SEARCH_FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => handleFilterClick(f.id)}
                  className={`rounded-xl px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                    searchFilter === f.id
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'bg-[#13151B] text-zinc-400 border border-zinc-800/80 hover:text-zinc-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </form>

          {/* Tab: Discover */}
          {activeTab === 'discover' && (
            <div className="space-y-5">
              {/* Server API key status notice when YOUTUBE_API_KEY is not yet set */}
              {statusLoaded && !apiConfigured && (
                <div className="rounded-2xl border border-zinc-800 bg-[#13151B] p-5">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                        <KeyRound className="h-4 w-4 text-rose-400 shrink-0" />
                        <span>YouTube Data API v3 Key Pending</span>
                      </div>
                      <p className="text-xs leading-relaxed text-zinc-400">
                        Add <code className="text-zinc-200">YOUTUBE_API_KEY</code> in Settings &rarr; Secrets for full keyword song search. Meanwhile, paste any YouTube song link above to stream with lock-screen controls right now.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('background')}
                      className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 whitespace-nowrap shrink-0 min-h-[42px]"
                    >
                      View API Guide
                    </button>
                  </div>
                </div>
              )}

              {searchError && (
                <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 text-sm text-rose-200">
                  {searchError}
                </div>
              )}

              {/* Search Results */}
              {searchResults.length > 0 ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between px-1">
                    <h2 className="font-display text-base font-bold text-zinc-100">
                      Search Results
                    </h2>
                    <span className="text-xs text-zinc-400 font-mono-nums">
                      {searchResults.length} tracks
                    </span>
                  </div>
                  <div className="divide-y divide-zinc-800/50 rounded-2xl border border-zinc-800/80 bg-[#0F1117] p-2">
                    {searchResults.map((track) => (
                      <TrackRow
                        key={track.id}
                        track={track}
                        isActive={currentTrack?.id === track.id}
                        isPlaying={isPlaying}
                        isFavorite={favoriteIds.has(track.id)}
                        onPlay={playFromRow}
                        onAddToQueue={handleAddToQueue}
                        onToggleFavorite={handleToggleFavorite}
                      />
                    ))}
                  </div>
                  {nextPageToken && (
                    <div className="pt-2 text-center">
                      <button
                        type="button"
                        disabled={isSearching}
                        onClick={() => executeSearch(query, searchFilter, nextPageToken)}
                        className="rounded-xl border border-zinc-800 bg-[#13151B] px-5 py-2.5 text-xs font-semibold text-zinc-200 hover:bg-zinc-800 min-h-[44px]"
                      >
                        {isSearching ? 'Loading more...' : 'Load More Songs'}
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                !isSearching && (
                  <div className="rounded-3xl border border-zinc-800/80 bg-[#13151B] p-6 sm:p-8">
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-400">
                        <Radio className="h-6 w-6" />
                      </div>
                      <div className="space-y-1.5">
                        <h1 className="font-display text-xl font-bold tracking-tight text-zinc-100 text-balance">
                          {hasSearched ? 'No playable tracks found' : 'Stream YouTube Music in the Background'}
                        </h1>
                        <p className="text-sm leading-relaxed text-zinc-400 max-w-xl">
                          {hasSearched
                            ? 'Try a different song name, artist, or paste a direct YouTube video link.'
                            : 'Search for any song, artist, or playlist mood above—or paste a direct YouTube URL to start playing with lock-screen Media Session controls.'}
                        </p>
                      </div>
                    </div>

                    {apiConfigured ? (
                      <div className="mt-6 space-y-2.5">
                        <p className="text-xs font-medium text-zinc-400">Try a quick search</p>
                        <div className="flex flex-wrap gap-2">
                          {QUICK_PROMPTS.map((prompt) => (
                            <button
                              key={prompt}
                              type="button"
                              onClick={() => {
                                setQuery(prompt);
                                executeSearch(prompt, searchFilter);
                              }}
                              className="rounded-xl border border-zinc-800 bg-[#0B0C10] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-700 hover:bg-zinc-900 min-h-[40px]"
                            >
                              {prompt}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="mt-6 flex items-center gap-2 text-xs text-zinc-400">
                        <Link2 className="h-4 w-4 text-rose-400 shrink-0" />
                        <span>
                          Paste any <code className="text-zinc-200">youtube.com/watch?v=...</code> or <code className="text-zinc-200">youtu.be/...</code> link into the search bar to test playback immediately.
                        </span>
                      </div>
                    )}
                  </div>
                )
              )}
            </div>
          )}

          {/* Tab: Queue */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-100">Up Next Queue</h2>
                  <p className="text-xs text-zinc-400 mt-0.5 font-mono-nums">
                    {queue.length} {queue.length === 1 ? 'track' : 'tracks'} queued
                  </p>
                </div>
                {queue.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setQueue([])}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#13151B] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-zinc-800 min-h-[40px]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                )}
              </div>

              {queue.length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-[#13151B] p-8 text-center">
                  <ListMusic className="mx-auto h-10 w-10 text-zinc-600" />
                  <p className="mt-3 text-sm font-medium text-zinc-300">Your queue is empty</p>
                  <p className="mt-1 text-xs text-zinc-500">
                    Tap + on any song in Discover or Library to add it to Up Next.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/50 rounded-2xl border border-zinc-800/80 bg-[#0F1117] p-2">
                  {queue.map((track) => (
                    <div key={track.id} className="flex items-center gap-1">
                      <div className="min-w-0 flex-1">
                        <TrackRow
                          track={track}
                          isActive={currentTrack?.id === track.id}
                          isPlaying={isPlaying}
                          isFavorite={favoriteIds.has(track.id)}
                          onPlay={playFromRow}
                          onAddToQueue={handleAddToQueue}
                          onToggleFavorite={handleToggleFavorite}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveFromQueue(track.id)}
                        aria-label={`Remove ${track.title} from queue`}
                        className="mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: Library */}
          {activeTab === 'library' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-bold text-zinc-100">Your Library</h2>
                <div className="inline-flex rounded-xl border border-zinc-800 bg-[#13151B] p-1">
                  <button
                    type="button"
                    onClick={() => setLibrarySubTab('favorites')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium min-h-[36px] ${
                      librarySubTab === 'favorites' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'
                    }`}
                  >
                    <Heart className="h-3.5 w-3.5" />
                    <span>Favorites ({favorites.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLibrarySubTab('history')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-medium min-h-[36px] ${
                      librarySubTab === 'history' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'
                    }`}
                  >
                    <History className="h-3.5 w-3.5" />
                    <span>History ({history.length})</span>
                  </button>
                </div>
              </div>

              {(librarySubTab === 'favorites' ? favorites : history).length === 0 ? (
                <div className="rounded-2xl border border-zinc-800 bg-[#13151B] p-8 text-center">
                  <Music2 className="mx-auto h-10 w-10 text-zinc-600" />
                  <p className="mt-3 text-sm font-medium text-zinc-300">
                    {librarySubTab === 'favorites' ? 'No saved favorites yet' : 'No listening history yet'}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">
                    {librarySubTab === 'favorites'
                      ? 'Tap the heart button on any song to save it here.'
                      : 'Songs you play will appear here automatically.'}
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-zinc-800/50 rounded-2xl border border-zinc-800/80 bg-[#0F1117] p-2">
                  {(librarySubTab === 'favorites' ? favorites : history).map((track) => (
                    <TrackRow
                      key={track.id}
                      track={track}
                      isActive={currentTrack?.id === track.id}
                      isPlaying={isPlaying}
                      isFavorite={favoriteIds.has(track.id)}
                      onPlay={playFromRow}
                      onAddToQueue={handleAddToQueue}
                      onToggleFavorite={handleToggleFavorite}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab: Background & API Guide */}
          {activeTab === 'background' && (
            <BackgroundGuideView
              apiConfigured={apiConfigured}
              backgroundKeepAlive={backgroundKeepAlive}
              onToggleBackgroundKeepAlive={() => setBackgroundKeepAlive((v) => !v)}
            />
          )}
        </section>

        {/* Desktop Persistent Now Playing Studio Panel */}
        <aside className="hidden lg:block lg:col-span-5 xl:col-span-4">
          <div className="sticky top-24 rounded-3xl border border-zinc-800/90 bg-[#13151B] p-6 shadow-2xl">
            {showVisibleVideo && <div className="mb-4 aspect-video w-full" aria-hidden="true" />}
            <NowPlayingPanel
              track={currentTrack}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              shuffle={shuffle}
              repeat={repeat}
              isFavorite={currentTrack ? favoriteIds.has(currentTrack.id) : false}
              showVideo={showVideo}
              backgroundKeepAlive={backgroundKeepAlive}
              wakeLockSupported={wakeLockSupported}
              wakeLockActive={wakeLockActive}
              sleepMinutesLeft={sleepMinutesLeft}
              playerError={playerError}
              onTogglePlay={handleTogglePlay}
              onNext={handleNext}
              onPrev={handlePrev}
              onSeek={handleSeek}
              onVolumeChange={(v) => {
                setVolume(v);
                playerRef.current?.setVolume(v);
              }}
              onToggleShuffle={() => setShuffle((s) => !s)}
              onCycleRepeat={() =>
                setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
              }
              onToggleFavorite={handleToggleFavorite}
              onToggleShowVideo={() => setShowVideo((v) => !v)}
              onToggleBackgroundKeepAlive={() => setBackgroundKeepAlive((b) => !b)}
              onToggleWakeLock={toggleWakeLock}
              onSetSleepTimer={setSleepMinutesLeft}
            />
          </div>
        </aside>
      </main>

      {/* Mobile Bottom Dock: Mini-Player + 4-Tab Nav (stays <= 15% of mobile viewport) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-zinc-800/90 bg-[#0B0C10]/95 backdrop-blur-md pb-safe lg:hidden">
        {currentTrack && (
          <div className="flex h-[52px] items-center justify-between gap-2 border-b border-zinc-800/70 px-3">
            <button
              type="button"
              onClick={() => setIsMobileSheetOpen(true)}
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
            >
              <img
                src={currentTrack.thumbnail}
                alt={currentTrack.title}
                referrerPolicy="no-referrer"
                className="h-9 w-9 shrink-0 rounded-lg object-cover bg-zinc-900"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-zinc-100">{currentTrack.title}</p>
                <p className="truncate text-[11px] text-zinc-400">{currentTrack.channelTitle}</p>
              </div>
            </button>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Pause' : 'Play'}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-100 hover:bg-zinc-800"
              >
                {isPlaying ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Next track"
                className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-300 hover:bg-zinc-800"
              >
                <SkipForward className="h-4.5 w-4.5 fill-current" />
              </button>
            </div>
          </div>
        )}

        <nav className="grid h-14 grid-cols-4 items-center">
          {(
            [
              ['discover', 'Discover', Compass],
              ['queue', 'Queue', ListMusic],
              ['library', 'Library', Heart],
              ['background', 'Background', Lock],
            ] as const
          ).map(([tabId, label, Icon]) => {
            const active = activeTab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`flex h-full flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
                  active ? 'text-rose-400' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Mobile Expandable Now Playing Bottom Sheet */}
      {isMobileSheetOpen && (
        <div className="fixed inset-0 z-40 flex flex-col justify-end bg-black/70 backdrop-blur-sm lg:hidden">
          <div className="max-h-[92vh] overflow-y-auto rounded-t-3xl border-t border-zinc-800 bg-[#13151B] p-5 pb-8 shadow-2xl">
            {showVisibleVideo && <div className="mb-4 aspect-video w-full" aria-hidden="true" />}
            <NowPlayingPanel
              track={currentTrack}
              isPlaying={isPlaying}
              isBuffering={isBuffering}
              currentTime={currentTime}
              duration={duration}
              volume={volume}
              shuffle={shuffle}
              repeat={repeat}
              isFavorite={currentTrack ? favoriteIds.has(currentTrack.id) : false}
              showVideo={showVideo}
              backgroundKeepAlive={backgroundKeepAlive}
              wakeLockSupported={wakeLockSupported}
              wakeLockActive={wakeLockActive}
              sleepMinutesLeft={sleepMinutesLeft}
              playerError={playerError}
              isMobileSheet
              onCloseSheet={() => setIsMobileSheetOpen(false)}
              onTogglePlay={handleTogglePlay}
              onNext={handleNext}
              onPrev={handlePrev}
              onSeek={handleSeek}
              onVolumeChange={(v) => {
                setVolume(v);
                playerRef.current?.setVolume(v);
              }}
              onToggleShuffle={() => setShuffle((s) => !s)}
              onCycleRepeat={() =>
                setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'))
              }
              onToggleFavorite={handleToggleFavorite}
              onToggleShowVideo={() => setShowVideo((v) => !v)}
              onToggleBackgroundKeepAlive={() => setBackgroundKeepAlive((b) => !b)}
              onToggleWakeLock={toggleWakeLock}
              onSetSleepTimer={setSleepMinutesLeft}
            />
          </div>
        </div>
      )}

      {/* Subtle Action Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-32 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-zinc-700 bg-zinc-900/95 px-4 py-2 text-xs font-medium text-zinc-100 shadow-xl backdrop-blur-md lg:bottom-6"
        >
          {toastMessage}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
