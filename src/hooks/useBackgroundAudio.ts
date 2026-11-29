import {useCallback, useEffect, useRef, useState} from 'react';
import type {Track} from '../types/music';

interface UseBackgroundAudioOptions {
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  backgroundKeepAlive: boolean;
  onPlay: () => void;
  onPause: () => void;
  onNext: () => void;
  onPrev: () => void;
  onSeek: (time: number) => void;
}

/**
 * Generates a valid 1-second silent PCM WAV Blob URL so the browser registers
 * a persistent OS audio focus & lock-screen Media Session notification.
 */
function createSilentWavUrl(): string {
  const sampleRate = 8000;
  const numSamples = sampleRate; // 1 second
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const blob = new Blob([buffer], {type: 'audio/wav'});
  return URL.createObjectURL(blob);
}

export function useBackgroundAudio({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  backgroundKeepAlive,
  onPlay,
  onPause,
  onNext,
  onPrev,
  onSeek,
}: UseBackgroundAudioOptions) {
  const anchorAudioRef = useRef<HTMLAudioElement | null>(null);
  const silentUrlRef = useRef<string | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);

  // Initialize silent audio anchor element once
  useEffect(() => {
    const url = createSilentWavUrl();
    silentUrlRef.current = url;

    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    // Very low non-zero volume helps keep iOS/Android audio focus active
    audio.volume = 0.01;
    anchorAudioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
      anchorAudioRef.current = null;
      if (silentUrlRef.current) {
        URL.revokeObjectURL(silentUrlRef.current);
      }
    };
  }, []);

  // Keep silent anchor synced with playback state when backgroundKeepAlive is on
  useEffect(() => {
    const audio = anchorAudioRef.current;
    if (!audio) return;

    if (isPlaying && backgroundKeepAlive && currentTrack) {
      audio.play().catch(() => {
        // Browser may require user gesture before audio.play()
      });
    } else {
      audio.pause();
    }
  }, [isPlaying, backgroundKeepAlive, currentTrack]);

  // Register Media Session metadata & lock-screen handlers
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    if (!currentTrack) {
      navigator.mediaSession.metadata = null;
      navigator.mediaSession.playbackState = 'none';
      return;
    }

    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.channelTitle,
      album: 'Swara Music',
      artwork: [
        {src: currentTrack.thumbnail, sizes: '480x360', type: 'image/jpeg'},
        {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png'},
      ],
    });

    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  }, [currentTrack, isPlaying]);

  useEffect(() => {
    if (!('mediaSession' in navigator)) return;

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler | null]> = [
      ['play', () => onPlay()],
      ['pause', () => onPause()],
      ['previoustrack', () => onPrev()],
      ['nexttrack', () => onNext()],
      [
        'seekbackward',
        (details) => {
          const offset = details.seekOffset || 10;
          onSeek(Math.max(0, currentTime - offset));
        },
      ],
      [
        'seekforward',
        (details) => {
          const offset = details.seekOffset || 10;
          const max = duration > 0 ? duration : currentTime + offset;
          onSeek(Math.min(max, currentTime + offset));
        },
      ],
      [
        'seekto',
        (details) => {
          if (typeof details.seekTime === 'number') {
            onSeek(details.seekTime);
          }
        },
      ],
    ];

    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {
        // Ignore unsupported MediaSessionAction in older browsers
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          navigator.mediaSession.setActionHandler(action, null);
        } catch {
          // Ignore
        }
      }
    };
  }, [onPlay, onPause, onPrev, onNext, onSeek, currentTime, duration]);

  // Update lock-screen progress bar
  useEffect(() => {
    if (!('mediaSession' in navigator) || !('setPositionState' in navigator.mediaSession)) return;
    if (!currentTrack || duration <= 0 || !Number.isFinite(duration)) return;

    try {
      navigator.mediaSession.setPositionState({
        duration,
        playbackRate: 1,
        position: Math.min(Math.max(0, currentTime), duration),
      });
    } catch {
      // Ignore transient duration/position mismatches
    }
  }, [currentTrack, currentTime, duration]);

  // Recover playback if mobile browser throttles iframe on background / screen lock
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden' && isPlaying && backgroundKeepAlive) {
        setTimeout(() => onPlay(), 150);
        setTimeout(() => onPlay(), 650);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [isPlaying, backgroundKeepAlive, onPlay]);

  const toggleWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) return false;

    if (wakeLockRef.current) {
      await wakeLockRef.current.release();
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return false;
    }

    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener('release', () => {
        wakeLockRef.current = null;
        setWakeLockActive(false);
      });
      return true;
    } catch {
      setWakeLockActive(false);
      return false;
    }
  }, []);

  useEffect(() => {
    return () => {
      if (wakeLockRef.current) {
        wakeLockRef.current.release().catch(() => {});
      }
    };
  }, []);

  const primeAudioAnchor = useCallback(() => {
    const audio = anchorAudioRef.current;
    if (audio && backgroundKeepAlive) {
      audio.play().catch(() => {});
    }
  }, [backgroundKeepAlive]);

  return {
    wakeLockSupported: typeof navigator !== 'undefined' && 'wakeLock' in navigator,
    wakeLockActive,
    toggleWakeLock,
    primeAudioAnchor,
  };
}
