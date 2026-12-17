"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ErrorDisplay } from "@/components/LoadingError";
import { useQuranPlayer } from "@/components/QuranPlayerContext";
import { surahBengaliNames } from "@/utils/surahBengaliNames";

interface SurahInfo {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

interface SurahResponse {
  data: SurahInfo[];
}

type Filter = "all" | "Meccan" | "Medinan";

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "সকল" },
  { id: "Meccan", label: "মাক্কী" },
  { id: "Medinan", label: "মাদানী" },
];

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4 translate-x-[1px]">
    <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.6-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" />
  </svg>
);

const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
    <rect x="6" y="5" width="4" height="14" rx="1" />
    <rect x="14" y="5" width="4" height="14" rx="1" />
  </svg>
);

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" className="h-4 w-4">
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

export default function QuranPage() {
  const [surahs, setSurahs] = useState<SurahInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const {
    currentSurah,
    isPlaying,
    isLoading: audioLoading,
    playOrToggle,
    setSurahs: setContextSurahs,
  } = useQuranPlayer();

  useEffect(() => {
    const fetchSurahs = async () => {
      try {
        setLoading(true);
        const response = await fetch("https://api.alquran.cloud/v1/surah");
        if (!response.ok) throw new Error("Failed to load surah list");
        const data = (await response.json()) as SurahResponse;
        setSurahs(data.data);
        setContextSurahs(data.data);
        setError(null);
      } catch (err) {
        console.error("Error fetching surah list:", err);
        setError("Unable to load the Quran list right now.");
      } finally {
        setLoading(false);
      }
    };
    fetchSurahs();
  }, [setContextSurahs]);

  const filteredSurahs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return surahs.filter((surah) => {
      if (filter !== "all" && surah.revelationType !== filter) return false;
      if (!query) return true;
      return (
        surah.englishName.toLowerCase().includes(query) ||
        surah.englishNameTranslation.toLowerCase().includes(query) ||
        surahBengaliNames[surah.number]?.includes(query) ||
        surah.name.includes(query) ||
        surah.number.toString() === query
      );
    });
  }, [surahs, searchQuery, filter]);

  if (error) return <ErrorDisplay error={error} />;

  return (
    <main className="min-h-screen px-3 pb-40 pt-8 sm:px-6 sm:pt-12">
      <div className="mx-auto w-full max-w-5xl">
        {/* Header */}
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-emerald-700">আল-কুরআনুল কারীম</p>
            <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              সূরা তালিকা ও তিলাওয়াত
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              ১১৪টি সূরা · কারী মিশারী রাশিদ আল-আফাসি
            </p>
          </div>
          <Link
            href="/quran/bengali"
            className="inline-flex items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100"
          >
            বাংলা অনুবাদসহ পড়ুন →
          </Link>
        </header>

        {/* Toolbar */}
        <div className="sticky top-14 sm:top-16 z-30 -mx-3 mt-6 border-b border-slate-100 bg-white/90 px-3 py-3 backdrop-blur sm:-mx-6 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                <SearchIcon />
              </span>
              <input
                type="search"
                placeholder="সূরার নাম বা নম্বর লিখুন…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-4 text-sm text-slate-900 placeholder-slate-400 transition focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              />
            </label>
            <div className="flex rounded-xl border border-slate-200 bg-slate-50 p-1">
              {FILTERS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`flex-1 rounded-lg px-4 py-1.5 text-sm font-medium transition sm:flex-none ${
                    filter === f.id
                      ? "bg-white text-emerald-800 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          {!loading && (
            <p className="mt-2 text-xs text-slate-500">
              {filteredSurahs.length}টি সূরা
              {filteredSurahs.length !== surahs.length && ` (মোট ${surahs.length})`}
            </p>
          )}
        </div>

        {/* List */}
        {loading ? (
          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {Array.from({ length: 10 }).map((_, i) => (
              <div key={i} className="h-[76px] animate-pulse rounded-2xl bg-slate-100" />
            ))}
          </div>
        ) : filteredSurahs.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-200 py-16 text-center">
            <p className="font-medium text-slate-800">কোনো সূরা পাওয়া যায়নি</p>
            <p className="mt-1 text-sm text-slate-500">অন্য নাম বা নম্বর দিয়ে চেষ্টা করুন</p>
          </div>
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredSurahs.map((surah) => {
              const isCurrent = currentSurah?.number === surah.number;
              const active = isCurrent && isPlaying;
              const buffering = isCurrent && audioLoading && !isPlaying;
              return (
                <li
                  key={surah.number}
                  className={`group flex items-center gap-3 rounded-2xl border bg-white p-3 transition sm:gap-4 sm:p-4 ${
                    isCurrent
                      ? "border-emerald-500 ring-1 ring-emerald-500/30"
                      : "border-slate-200 hover:border-slate-300 hover:shadow-sm"
                  }`}
                >
                  <span
                    className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold ${
                      isCurrent ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    {surah.number}
                  </span>

                  <Link
                    href={`/quran/bengali?surah=${surah.number}`}
                    className="min-w-0 flex-1"
                    title="বাংলা অনুবাদসহ পড়ুন"
                  >
                    <p className="truncate font-semibold text-slate-900 group-hover:text-emerald-800">
                      {surahBengaliNames[surah.number] || surah.englishName}
                      <span className="ml-2 text-xs font-normal text-slate-400">
                        {surah.englishName}
                      </span>
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {surah.revelationType === "Meccan" ? "মাক্কী" : "মাদানী"} ·{" "}
                      {surah.numberOfAyahs} আয়াত · {surah.englishNameTranslation}
                    </p>
                  </Link>

                  <p className="hidden flex-shrink-0 font-serif text-xl font-bold text-emerald-800 sm:block">
                    {surah.name}
                  </p>

                  <button
                    type="button"
                    onClick={() => playOrToggle(surah)}
                    aria-label={active ? "বিরতি" : "শুনুন"}
                    title={active ? "বিরতি" : "শুনুন"}
                    className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full transition active:scale-95 ${
                      isCurrent
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "border border-slate-200 text-emerald-700 hover:border-emerald-600 hover:bg-emerald-600 hover:text-white"
                    }`}
                  >
                    {buffering ? (
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                    ) : active ? (
                      <PauseIcon />
                    ) : (
                      <PlayIcon />
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </main>
  );
}
