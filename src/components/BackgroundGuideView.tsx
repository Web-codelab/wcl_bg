import React from 'react';
import {CheckCircle2, Headphones, KeyRound, Lock, Smartphone} from 'lucide-react';
import {PWAInstallButton} from './PWAInstallButton';

interface BackgroundGuideViewProps {
  apiConfigured: boolean;
  backgroundKeepAlive: boolean;
  onToggleBackgroundKeepAlive: () => void;
}

export const BackgroundGuideView: React.FC<BackgroundGuideViewProps> = ({
  apiConfigured,
  backgroundKeepAlive,
  onToggleBackgroundKeepAlive,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-100">
          Background Playback & API Setup
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-zinc-400">
          Configure Swara for screen-off listening and connect your YouTube Data API v3 key safely on the server.
        </p>
      </div>

      {/* Section 1: Background & Lock Screen */}
      <div className="rounded-2xl border border-zinc-800 bg-[#13151B] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                Screen-Off & Background Audio Engine
              </h3>
              <p className="text-xs text-zinc-400">
                Media Session lock-screen controls + silent audio focus anchor
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleBackgroundKeepAlive}
            className={`rounded-xl px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] ${
              backgroundKeepAlive
                ? 'bg-rose-600 text-white hover:bg-rose-500'
                : 'border border-zinc-700 bg-zinc-900 text-zinc-300 hover:bg-zinc-800'
            }`}
          >
            {backgroundKeepAlive ? 'Enabled' : 'Disabled — Enable'}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-800/80 bg-[#0B0C10] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Smartphone className="h-4 w-4 text-rose-400" />
              <span>1. Install as Home Screen App</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Install Swara as a PWA so Android and iOS treat it as a standalone media app instead of a regular browser tab.
            </p>
            <div className="mt-3">
              <PWAInstallButton />
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/80 bg-[#0B0C10] p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
              <Headphones className="h-4 w-4 text-rose-400" />
              <span>2. Lock Screen Play / Next Controls</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
              Keep Audio Mode active before locking your phone. If your phone OS pauses playback when locking, tap Play once on the lock-screen media card to continue with screen off.
            </p>
          </div>
        </div>
      </div>

      {/* Section 2: YouTube Data API v3 & Package Name / SHA-1 clarification */}
      <div className="rounded-2xl border border-zinc-800 bg-[#13151B] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-800 text-zinc-200">
              <KeyRound className="h-5 w-5" />
            </div>
            <div>
              <h3 className="font-display text-base font-semibold text-zinc-100">
                YouTube Data API v3 Configuration
              </h3>
              <p className="text-xs text-zinc-400">
                {apiConfigured
                  ? 'YOUTUBE_API_KEY is active on the server — full keyword search is enabled.'
                  : 'Waiting for YOUTUBE_API_KEY in AI Studio Secrets (URL playback already works).'}
              </p>
            </div>
          </div>
          {apiConfigured && <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />}
        </div>

        <div className="space-y-3 text-xs leading-relaxed text-zinc-300">
          <div className="rounded-xl border border-zinc-800/80 bg-[#0B0C10] p-4 space-y-2">
            <p className="font-semibold text-zinc-100">
              Native Kotlin Android App (`app/`) Signing Details:
            </p>
            <div className="space-y-1 text-zinc-400">
              <p>
                App Name: <strong className="text-zinc-100">WCl BG PLAY</strong>
              </p>
              <p>
                Package Name: <code className="text-rose-300 font-mono-nums">com.wclbg.app</code>
              </p>
              <p className="break-all">
                SHA-1 Certificate Fingerprint:{' '}
                <code className="text-rose-300 font-mono-nums">
                  6E:6C:74:51:4B:03:C8:82:02:FD:20:0B:84:C1:C3:FB:7D:03:C0:F6
                </code>
              </p>
              <p className="text-[11px] text-zinc-500">
                Keystore: app/wcl-debug.p12 (alias: wcldebug)
              </p>
            </div>
          </div>

          <ol className="space-y-2 pl-1 text-zinc-400">
            <li>1. For the <strong className="text-zinc-200">Android APK</strong>: restrict your YouTube Data API v3 key to Android apps using Package Name <code className="text-zinc-200">com.wclbg.app</code> and the SHA-1 above, then add <code className="text-zinc-200">YOUTUBE_API_KEY</code> in GitHub Actions Secrets (or root <code className="text-zinc-200">local.properties</code>).</li>
            <li>2. For this <strong className="text-zinc-200">Web Preview</strong>: add <code className="text-rose-300">YOUTUBE_API_KEY</code> in Settings &rarr; Secrets (without Android app restriction).</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
