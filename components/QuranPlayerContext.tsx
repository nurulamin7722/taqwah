"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

export interface SurahInfo {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
}

interface QuranPlayerState {
  currentSurah: SurahInfo | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  playSurah: (surah: SurahInfo) => void;
  togglePlay: () => void;
  /** Toggle if this surah is current, otherwise start it. */
  playOrToggle: (surah: SurahInfo) => void;
  stop: () => void;
  close: () => void;
  seek: (time: number) => void;
  playNext: () => void;
  playPrev: () => void;
  setSurahs: (surahs: SurahInfo[]) => void;
}

const AUDIO_BASE_URL = "https://cdn.islamic.network/quran/audio-surah/128/ar.alafasy";

const QuranPlayerContext = createContext<QuranPlayerState | null>(null);

export const formatTime = (seconds: number) => {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const Icon = {
  play: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 translate-x-[1px]">
      <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
    </svg>
  ),
  pause: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="5" width="4" height="14" rx="1" />
    </svg>
  ),
  stop: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <rect x="6" y="6" width="12" height="12" rx="2" />
    </svg>
  ),
  prev: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <path d="M6 5a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1Zm13 .9v12.2a1 1 0 0 1-1.54.84L9.1 13.84a1 1 0 0 1 0-1.68l8.36-5.1A1 1 0 0 1 19 5.9Z" />
    </svg>
  ),
  next: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
      <path d="M18 5a1 1 0 0 1 1 1v12a1 1 0 1 1-2 0V6a1 1 0 0 1 1-1ZM5 5.9v12.2a1 1 0 0 0 1.54.84l8.36-5.1a1 1 0 0 0 0-1.68l-8.36-5.1A1 1 0 0 0 5 5.9Z" />
    </svg>
  ),
  close: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" className="h-4 w-4">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  ),
};

export function QuranPlayerProvider({ children }: { children: React.ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentSurah, setCurrentSurah] = useState<SurahInfo | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [surahs, setSurahs] = useState<SurahInfo[]>([]);

  // Refs so audio event handlers always see fresh values.
  const currentRef = useRef<SurahInfo | null>(null);
  const surahsRef = useRef<SurahInfo[]>([]);
  useEffect(() => {
    currentRef.current = currentSurah;
  }, [currentSurah]);
  useEffect(() => {
    surahsRef.current = surahs;
  }, [surahs]);

  const playSurah = useCallback((surah: SurahInfo) => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextUrl = `${AUDIO_BASE_URL}/${surah.number}.mp3`;
    if (audio.src !== nextUrl) {
      audio.src = nextUrl;
      setCurrentTime(0);
      setDuration(0);
      setIsLoading(true);
    }
    setCurrentSurah(surah);
    audio.play().catch((err) => {
      if (err?.name === "AbortError") return;
      console.error("Playback error:", err);
      setIsPlaying(false);
      setIsLoading(false);
    });
  }, []);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !currentRef.current) return;
    if (audio.paused) {
      audio.play().catch((err) => {
        console.error("Playback error:", err);
        setIsPlaying(false);
      });
    } else {
      audio.pause();
    }
  }, []);

  const playOrToggle = useCallback(
    (surah: SurahInfo) => {
      if (currentRef.current?.number === surah.number) togglePlay();
      else playSurah(surah);
    },
    [playSurah, togglePlay]
  );

  const stop = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  }, []);

  const close = useCallback(() => {
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    }
    setCurrentSurah(null);
    setIsPlaying(false);
    setIsLoading(false);
    setCurrentTime(0);
    setDuration(0);
  }, []);

  const seek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(time)) return;
    audio.currentTime = time;
    setCurrentTime(time);
  }, []);

  const step = useCallback(
    (delta: number) => {
      const list = surahsRef.current;
      const current = currentRef.current;
      if (!current) return;
      // Fall back to number-based navigation if the list isn't loaded.
      const index = list.findIndex((s) => s.number === current.number);
      const target =
        index !== -1
          ? list[index + delta]
          : undefined;
      if (target) playSurah(target);
    },
    [playSurah]
  );

  const playNext = useCallback(() => step(1), [step]);
  const playPrev = useCallback(() => step(-1), [step]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const onTime = () => setCurrentTime(audio.currentTime);
    const onLoaded = () => setDuration(audio.duration || 0);
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onWaiting = () => setIsLoading(true);
    const onPlaying = () => setIsLoading(false);
    const onEnded = () => {
      setIsPlaying(false);
      setTimeout(() => step(1), 500);
    };
    const onError = () => {
      if (!audio.getAttribute("src")) return;
      setIsPlaying(false);
      setIsLoading(false);
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onLoaded);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("waiting", onWaiting);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("canplay", onPlaying);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);

    return () => {
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onLoaded);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("waiting", onWaiting);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("canplay", onPlaying);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [step]);

  const value = useMemo(
    () => ({
      currentSurah,
      isPlaying,
      isLoading,
      currentTime,
      duration,
      playSurah,
      togglePlay,
      playOrToggle,
      stop,
      close,
      seek,
      playNext,
      playPrev,
      setSurahs,
    }),
    [
      currentSurah,
      isPlaying,
      isLoading,
      currentTime,
      duration,
      playSurah,
      togglePlay,
      playOrToggle,
      stop,
      close,
      seek,
      playNext,
      playPrev,
    ]
  );

  const currentIndex = currentSurah
    ? surahs.findIndex((s) => s.number === currentSurah.number)
    : -1;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < surahs.length - 1;
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <QuranPlayerContext.Provider value={value}>
      {children}
      <audio ref={audioRef} preload="none" />
      {currentSurah && (
        <div
          role="region"
          aria-label="কুরআন প্লেয়ার"
          className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px] rounded-2xl border border-slate-200 bg-white/95 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.35)] backdrop-blur"
        >
          <div className="flex items-start gap-3 p-4 pb-3">
            <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-sm font-bold text-white">
              {currentSurah.number}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[11px] font-medium text-emerald-700">
                {isLoading ? "লোড হচ্ছে…" : isPlaying ? "এখন শুনছেন" : "বিরতি"}
              </p>
              <p className="truncate text-sm font-semibold text-slate-900">
                {currentSurah.englishName}
              </p>
              <p className="truncate text-xs text-slate-500">
                {currentSurah.englishNameTranslation}
              </p>
            </div>
            <p className="hidden font-serif text-lg font-bold text-emerald-800 sm:block">
              {currentSurah.name}
            </p>
            <button
              type="button"
              onClick={close}
              aria-label="প্লেয়ার বন্ধ করুন"
              title="বন্ধ করুন"
              className="-mr-1 -mt-1 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              {Icon.close}
            </button>
          </div>

          <div className="px-4">
            <input
              type="range"
              min={0}
              max={duration || 0}
              step={1}
              value={Math.min(currentTime, duration || 0)}
              onChange={(e) => seek(Number(e.target.value))}
              disabled={!duration}
              aria-label="অগ্রগতি"
              className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-emerald-600 disabled:cursor-default"
              style={{
                background: `linear-gradient(to right, rgb(5 150 105) ${progress}%, rgb(226 232 240) ${progress}%)`,
              }}
            />
            <div className="mt-1 flex justify-between font-mono text-[11px] text-slate-500">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          <div className="flex items-center justify-between px-4 pb-4 pt-1">
            <button
              type="button"
              onClick={stop}
              aria-label="থামান"
              title="থামান"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100"
            >
              {Icon.stop}
            </button>
            <div className="flex items-center gap-3">
              <button
              type="button"
              onClick={playPrev}
              disabled={!hasPrev}
              aria-label="আগের সূরা"
              title="আগের সূরা"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              {Icon.prev}
            </button>
              <button
              type="button"
              onClick={togglePlay}
              aria-label={isPlaying ? "বিরতি" : "চালান"}
              title={isPlaying ? "বিরতি" : "চালান"}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-600 text-white shadow-md shadow-emerald-600/30 transition hover:bg-emerald-700 active:scale-95"
            >
              {isLoading && !isPlaying ? (
                <span className="h-5 w-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              ) : isPlaying ? (
                Icon.pause
              ) : (
                Icon.play
              )}
            </button>
              <button
              type="button"
              onClick={playNext}
              disabled={!hasNext}
              aria-label="পরের সূরা"
              title="পরের সূরা"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 transition hover:bg-slate-100 disabled:opacity-30 disabled:hover:bg-transparent"
            >
              {Icon.next}
            </button>
            </div>
            <span className="h-9 w-9" aria-hidden />
          </div>
        </div>
      )}
    </QuranPlayerContext.Provider>
  );
}

export function useQuranPlayer() {
  const context = useContext(QuranPlayerContext);
  if (!context) {
    throw new Error("useQuranPlayer must be used within QuranPlayerProvider");
  }
  return context;
}
