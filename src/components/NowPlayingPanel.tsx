import React, {useState} from 'react';
import {
  ChevronDown,
  Headphones,
  Heart,
  Lock,
  Moon,
  Music2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Smartphone,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {RepeatMode, Track} from '../types/music';

interface NowPlayingPanelProps {
  track: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  shuffle: boolean;
  repeat: RepeatMode;
  isFavorite: boolean;
  showVideo: boolean;
  backgroundKeepAlive: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  sleepMinutesLeft: number | null;
  playerError: string | null;
  isMobileSheet?: boolean;
  onCloseSheet?: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (seconds: number) => void;
  onVolumeChange: (volume: number) => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onToggleFavorite: (track: Track) => void;
  onToggleShowVideo: () => void;
  onToggleBackgroundKeepAlive: () => void;
  onToggleWakeLock: () => void;
  onSetSleepTimer: (minutes: number | null) => void;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export const NowPlayingPanel: React.FC<NowPlayingPanelProps> = ({
  track,
  isPlaying,
  isBuffering,
  currentTime,
  duration,
  volume,
  shuffle,
  repeat,
  isFavorite,
  showVideo,
  backgroundKeepAlive,
  wakeLockSupported,
  wakeLockActive,
  sleepMinutesLeft,
  playerError,
  isMobileSheet = false,
  onCloseSheet,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onVolumeChange,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFavorite,
  onToggleShowVideo,
  onToggleBackgroundKeepAlive,
  onToggleWakeLock,
  onSetSleepTimer,
}) => {
  const [imgError, setImgError] = useState(false);
  const [showSleepMenu, setShowSleepMenu] = useState(false);

  const safeDuration = duration > 0 ? duration : track?.durationSeconds || 0;
  const progressPct = safeDuration > 0 ? Math.min(100, (currentTime / safeDuration) * 100) : 0;

  return (
    <div className="flex h-full flex-col justify-between gap-5">
      {/* Header row (Mobile sheet drag handle + Audio/Video switch) */}
      <div>
        {isMobileSheet && (
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={onCloseSheet}
              aria-label="Minimize player"
              className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <ChevronDown className="h-6 w-6" />
            </button>
            <div className="h-1.5 w-10 rounded-full bg-zinc-700" aria-hidden="true" />
            <div className="w-11" />
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center rounded-xl bg-zinc-900 p-1 border border-zinc-800">
            <button
              type="button"
              onClick={() => showVideo && onToggleShowVideo()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                !showVideo ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Headphones className="h-3.5 w-3.5" />
              <span>Audio Mode</span>
            </button>
            <button
              type="button"
              onClick={() => !showVideo && onToggleShowVideo()}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[34px] ${
                showVideo ? 'bg-zinc-800 text-zinc-100 shadow-sm' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Tv className="h-3.5 w-3.5" />
              <span>Video</span>
            </button>
          </div>

          {/* Sleep Timer */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowSleepMenu((s) => !s)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[38px] ${
                sleepMinutesLeft !== null
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
              }`}
            >
              <Moon className="h-3.5 w-3.5" />
              <span className="font-mono-nums">
                {sleepMinutesLeft !== null ? `${sleepMinutesLeft}m` : 'Sleep'}
              </span>
            </button>
            {showSleepMenu && (
              <div className="absolute right-0 top-11 z-30 w-36 rounded-2xl border border-zinc-800 bg-[#181B23] p-1.5 shadow-xl">
                {[15, 30, 45, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      onSetSleepTimer(mins);
                      setShowSleepMenu(false);
                    }}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-zinc-800 min-h-[36px]"
                  >
                    <span>{mins} minutes</span>
                  </button>
                ))}
                {sleepMinutesLeft !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetSleepTimer(null);
                      setShowSleepMenu(false);
                    }}
                    className="mt-1 flex w-full items-center rounded-xl border-t border-zinc-800 px-3 py-2 text-xs font-medium text-rose-400 hover:bg-zinc-800 min-h-[36px]"
                  >
                    Turn off timer
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Artwork Stage (or placeholder spacing when Video mode overlays the persistent iframe) */}
      {!showVideo ? (
        <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-3xl border border-zinc-800/80 bg-[#13151B] shadow-2xl">
          {track && !imgError ? (
            <img
              src={track.thumbnail}
              alt={track.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-zinc-900 via-[#13151B] to-zinc-950 p-6 text-center">
              <Music2 className="h-14 w-14 text-zinc-700" />
              <p className="mt-3 text-sm font-medium text-zinc-500">
                {track ? track.title : 'Select a song to start listening'}
              </p>
            </div>
          )}

          {track && (
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-4">
              <div className="flex items-center justify-between text-xs text-zinc-200">
                <span className="inline-flex items-center gap-1.5 font-medium">
                  <Lock className="h-3.5 w-3.5 text-rose-400" />
                  <span>{backgroundKeepAlive ? 'Lock-screen ready' : 'Standard playback'}</span>
                </span>
                {isBuffering && <span className="text-zinc-400">Buffering...</span>}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-zinc-800 bg-black/50 p-3 text-center text-xs text-zinc-400">
          Video player is active above — switch to Audio Mode before locking your screen for battery-friendly background listening.
        </div>
      )}

      {/* Track Title + Favorite */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h2 className="font-display truncate text-lg font-bold tracking-tight text-zinc-100">
            {track ? track.title : 'No track selected'}
          </h2>
          <p className="mt-0.5 truncate text-sm text-zinc-400">
            {track ? track.channelTitle : 'Search a song or paste a YouTube link'}
          </p>
        </div>
        {track && (
          <button
            type="button"
            onClick={() => onToggleFavorite(track)}
            aria-label={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
              isFavorite ? 'text-rose-500 bg-rose-500/10' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
            }`}
          >
            <Heart className={`h-5 w-5 ${isFavorite ? 'fill-rose-500' : ''}`} />
          </button>
        )}
      </div>

      {playerError && (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
          {playerError}
        </div>
      )}

      {/* Seek Scrubber */}
      <div>
        <input
          type="range"
          min={0}
          max={safeDuration > 0 ? safeDuration : 100}
          value={safeDuration > 0 ? Math.min(currentTime, safeDuration) : 0}
          disabled={!track || safeDuration <= 0}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Seek audio position"
          style={{
            background: `linear-gradient(to right, #E11D48 ${progressPct}%, #27272A ${progressPct}%)`,
          }}
          className="swara-range h-1.5 w-full rounded-full disabled:opacity-40"
        />
        <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-400 font-mono-nums">
          <span>{formatTime(currentTime)}</span>
          <span>{safeDuration > 0 ? formatTime(safeDuration) : track?.duration || '0:00'}</span>
        </div>
      </div>

      {/* Primary Transport Controls */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onToggleShuffle}
          aria-label="Toggle shuffle"
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
            shuffle ? 'text-rose-400 bg-rose-500/10' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
          }`}
        >
          <Shuffle className="h-4.5 w-4.5" />
        </button>

        <button
          type="button"
          onClick={onPrev}
          disabled={!track}
          aria-label="Previous track"
          className="flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
        >
          <SkipBack className="h-5 w-5 fill-current" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          disabled={!track}
          aria-label={isPlaying ? 'Pause' : 'Play'}
          className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg shadow-rose-950/50 transition-transform hover:bg-rose-500 active:scale-95 disabled:opacity-40"
        >
          {isPlaying ? (
            <Pause className="h-6 w-6 fill-current" />
          ) : (
            <Play className="h-6 w-6 translate-x-0.5 fill-current" />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          disabled={!track}
          aria-label="Next track"
          className="flex h-12 w-12 items-center justify-center rounded-2xl text-zinc-200 transition-colors hover:bg-zinc-800 disabled:opacity-40"
        >
          <SkipForward className="h-5 w-5 fill-current" />
        </button>

        <button
          type="button"
          onClick={onCycleRepeat}
          aria-label={`Repeat mode: ${repeat}`}
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors ${
            repeat !== 'off' ? 'text-rose-400 bg-rose-500/10' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
          }`}
        >
          {repeat === 'one' ? <Repeat1 className="h-4.5 w-4.5" /> : <Repeat className="h-4.5 w-4.5" />}
        </button>
      </div>

      {/* Background Anchor + Volume Controls */}
      <div className="space-y-2.5 border-t border-zinc-800/80 pt-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleBackgroundKeepAlive}
            className={`flex flex-1 items-center justify-between rounded-xl border px-3 py-2 text-xs font-medium transition-colors min-h-[42px] ${
              backgroundKeepAlive
                ? 'border-rose-500/30 bg-rose-500/10 text-zinc-100'
                : 'border-zinc-800 bg-zinc-900 text-zinc-400'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Lock className="h-3.5 w-3.5 text-rose-400" />
              <span>Background & Screen-Off Anchor</span>
            </span>
            <span className={backgroundKeepAlive ? 'text-rose-400 font-semibold' : 'text-zinc-500'}>
              {backgroundKeepAlive ? 'On' : 'Off'}
            </span>
          </button>

          {wakeLockSupported && (
            <button
              type="button"
              onClick={onToggleWakeLock}
              title="Keep screen awake while browsing"
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors min-h-[42px] whitespace-nowrap shrink-0 ${
                wakeLockActive
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" />
              <span>{wakeLockActive ? 'Awake' : 'Auto Lock'}</span>
            </button>
          )}
        </div>

        <div className="hidden lg:flex items-center gap-3">
          <button
            type="button"
            onClick={() => onVolumeChange(volume === 0 ? 85 : 0)}
            aria-label={volume === 0 ? 'Unmute' : 'Mute'}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            {volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volume"
            style={{
              background: `linear-gradient(to right, #E11D48 ${volume}%, #27272A ${volume}%)`,
            }}
            className="swara-range h-1.5 flex-1 rounded-full"
          />
          <span className="w-8 text-right text-xs text-zinc-400 font-mono-nums">{volume}%</span>
        </div>
      </div>
    </div>
  );
};
