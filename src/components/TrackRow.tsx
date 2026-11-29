import React, {useState} from 'react';
import {Heart, ListPlus, Music2, Pause, Play} from 'lucide-react';
import type {Track} from '../types/music';

interface TrackRowProps {
  track: Track;
  isActive: boolean;
  isPlaying: boolean;
  isFavorite: boolean;
  onPlay: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onToggleFavorite: (track: Track) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  isActive,
  isPlaying,
  isFavorite,
  onPlay,
  onAddToQueue,
  onToggleFavorite,
}) => {
  const [imgError, setImgError] = useState(false);

  return (
    <div
      className={`group flex items-center gap-3.5 rounded-2xl px-3 py-2.5 transition-colors min-h-[68px] ${
        isActive
          ? 'bg-rose-500/10 border border-rose-500/25'
          : 'border border-transparent hover:bg-[#13151B] hover:border-zinc-800/80'
      }`}
    >
      {/* Thumbnail + Play Trigger */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        aria-label={isActive && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
        className="relative h-12 w-16 shrink-0 overflow-hidden rounded-xl bg-zinc-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        {!imgError && track.thumbnail ? (
          <img
            src={track.thumbnail}
            alt={track.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-zinc-800 to-zinc-900 text-zinc-500">
            <Music2 className="h-5 w-5" />
          </div>
        )}
        <div
          className={`absolute inset-0 flex items-center justify-center bg-black/50 transition-opacity ${
            isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
          }`}
        >
          {isActive && isPlaying ? (
            <Pause className="h-5 w-5 fill-white text-white" />
          ) : (
            <Play className="h-5 w-5 fill-white text-white" />
          )}
        </div>
      </button>

      {/* Primary Track Details (clean unboxed metadata) */}
      <button
        type="button"
        onClick={() => onPlay(track)}
        className="min-w-0 flex-1 text-left focus-visible:outline-none"
      >
        <p
          className={`truncate text-sm font-semibold leading-snug ${
            isActive ? 'text-rose-400' : 'text-zinc-100'
          }`}
        >
          {track.title}
        </p>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-400 truncate">
          <span className="truncate">{track.channelTitle}</span>
          {track.duration && track.duration !== '0:00' && (
            <>
              <span aria-hidden="true" className="text-zinc-600">·</span>
              <span className="font-mono-nums shrink-0">{track.duration}</span>
            </>
          )}
          {track.viewCount && (
            <>
              <span aria-hidden="true" className="text-zinc-600 hidden sm:inline">·</span>
              <span className="hidden sm:inline shrink-0">{track.viewCount}</span>
            </>
          )}
        </div>
      </button>

      {/* Tactile Action Buttons (>= 44x44px hitboxes) */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onAddToQueue(track)}
          title="Add to queue"
          aria-label={`Add ${track.title} to queue`}
          className="flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <ListPlus className="h-4.5 w-4.5" />
        </button>
        <button
          type="button"
          onClick={() => onToggleFavorite(track)}
          title={isFavorite ? 'Remove from favorites' : 'Save to favorites'}
          aria-label={isFavorite ? `Remove ${track.title} from favorites` : `Save ${track.title} to favorites`}
          className={`flex h-11 w-11 items-center justify-center rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500 ${
            isFavorite
              ? 'text-rose-500 hover:bg-rose-500/10'
              : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'
          }`}
        >
          <Heart className={`h-4.5 w-4.5 ${isFavorite ? 'fill-rose-500' : ''}`} />
        </button>
      </div>
    </div>
  );
};
