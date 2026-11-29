import React, {forwardRef, useEffect, useImperativeHandle, useRef} from 'react';

interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  setVolume: (volume: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  destroy: () => void;
}

interface YTWindow extends Window {
  YT?: {
    Player: new (
      element: HTMLElement | string,
      options: {
        height?: string;
        width?: string;
        videoId?: string;
        playerVars?: Record<string, string | number>;
        events?: {
          onReady?: (event: {target: YTPlayerInstance}) => void;
          onStateChange?: (event: {data: number; target: YTPlayerInstance}) => void;
          onError?: (event: {data: number}) => void;
        };
      }
    ) => YTPlayerInstance;
    PlayerState?: {
      ENDED: number;
      PLAYING: number;
      PAUSED: number;
      BUFFERING: number;
      CUED: number;
    };
  };
  onYouTubeIframeAPIReady?: () => void;
}

export interface YouTubePlayerHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
}

interface YouTubePlayerFrameProps {
  videoId: string | null;
  volume: number;
  onStateChange: (state: 'playing' | 'paused' | 'buffering' | 'ended') => void;
  onProgress: (currentTime: number, duration: number) => void;
  onError: (message: string) => void;
}

let ytApiPromise: Promise<void> | null = null;

function ensureYouTubeIframeAPI(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  const win = window as YTWindow;
  if (win.YT?.Player) return Promise.resolve();

  if (!ytApiPromise) {
    ytApiPromise = new Promise<void>((resolve) => {
      const prevReady = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        if (prevReady) prevReady();
        resolve();
      };

      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement('script');
        script.src = 'https://www.youtube.com/iframe_api';
        script.async = true;
        document.head.appendChild(script);
      }
    });
  }
  return ytApiPromise;
}

export const YouTubePlayerFrame = forwardRef<YouTubePlayerHandle, YouTubePlayerFrameProps>(
  ({videoId, volume, onStateChange, onProgress, onError}, ref) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const readyRef = useRef(false);
    const pendingVideoIdRef = useRef<string | null>(videoId);
    const latestCallbacksRef = useRef({onStateChange, onProgress, onError, volume});

    latestCallbacksRef.current = {onStateChange, onProgress, onError, volume};

    useImperativeHandle(ref, () => ({
      play: () => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.playVideo();
        }
      },
      pause: () => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.pauseVideo();
        }
      },
      seekTo: (seconds: number) => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.seekTo(seconds, true);
        }
      },
      setVolume: (vol: number) => {
        if (readyRef.current && playerRef.current) {
          playerRef.current.setVolume(vol);
        }
      },
    }));

    useEffect(() => {
      let mounted = true;
      let progressTimer: number | null = null;

      ensureYouTubeIframeAPI().then(() => {
        if (!mounted || !hostRef.current) return;
        const win = window as YTWindow;
        if (!win.YT?.Player) return;

        const targetEl = document.createElement('div');
        hostRef.current.innerHTML = '';
        hostRef.current.appendChild(targetEl);

        playerRef.current = new win.YT.Player(targetEl, {
          width: '100%',
          height: '100%',
          videoId: pendingVideoIdRef.current || undefined,
          playerVars: {
            autoplay: 1,
            playsinline: 1,
            enablejsapi: 1,
            rel: 0,
            modestbranding: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: (event) => {
              if (!mounted) return;
              readyRef.current = true;
              event.target.setVolume(latestCallbacksRef.current.volume);
              if (pendingVideoIdRef.current) {
                event.target.loadVideoById(pendingVideoIdRef.current);
              }
            },
            onStateChange: (event) => {
              if (!mounted) return;
              const code = event.data;
              if (code === 1) {
                latestCallbacksRef.current.onStateChange('playing');
              } else if (code === 2) {
                latestCallbacksRef.current.onStateChange('paused');
              } else if (code === 3) {
                latestCallbacksRef.current.onStateChange('buffering');
              } else if (code === 0) {
                latestCallbacksRef.current.onStateChange('ended');
              }
            },
            onError: (event) => {
              if (!mounted) return;
              const errCode = event.data;
              if (errCode === 101 || errCode === 150) {
                latestCallbacksRef.current.onError(
                  'Uploader disabled external playback for this track. Skipping to next.'
                );
              } else if (errCode === 100) {
                latestCallbacksRef.current.onError('This YouTube video is private or removed.');
              } else {
                latestCallbacksRef.current.onError('Unable to play this track. Try another song.');
              }
            },
          },
        });

        progressTimer = window.setInterval(() => {
          const p = playerRef.current;
          if (!p || !readyRef.current) return;
          try {
            const current = p.getCurrentTime() || 0;
            const total = p.getDuration() || 0;
            latestCallbacksRef.current.onProgress(current, total);
          } catch {
            // Ignore transient player readiness errors
          }
        }, 500);
      });

      return () => {
        mounted = false;
        readyRef.current = false;
        if (progressTimer !== null) window.clearInterval(progressTimer);
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Ignore destroy errors
          }
          playerRef.current = null;
        }
      };
    }, []);

    useEffect(() => {
      pendingVideoIdRef.current = videoId;
      if (readyRef.current && playerRef.current && videoId) {
        playerRef.current.loadVideoById(videoId);
      }
    }, [videoId]);

    useEffect(() => {
      if (readyRef.current && playerRef.current) {
        playerRef.current.setVolume(volume);
      }
    }, [volume]);

    return <div ref={hostRef} className="h-full w-full" />;
  }
);

YouTubePlayerFrame.displayName = 'YouTubePlayerFrame';
