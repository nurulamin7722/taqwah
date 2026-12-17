"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuranPlayer } from "@/components/QuranPlayerContext";
import { surahBengaliNames } from "@/utils/surahBengaliNames";

interface Verse {
  id: number;
  text: string;
  translation: string;
}

interface SurahListItem {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

interface SurahData extends SurahListItem {
  verses: Verse[];
}

interface EditionAyah {
  numberInSurah: number;
  text: string;
}

const BISMILLAH = "بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ";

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
const StopIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor" className="h-3.5 w-3.5">
    <rect x="6" y="6" width="12" height="12" rx="2" />
  </svg>
);
const CopyIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M5 15V6a2 2 0 0 1 2-2h9" />
  </svg>
);
const CheckIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
    <path d="M5 13l4 4L19 7" />
  </svg>
);

// The API prefixes ayah 1 of most surahs with the Bismillah; we show it separately.
const stripBismillah = (text: string) => {
  const clean = text.replace(/^\uFEFF/, "");
  const words = clean.split(" ");
  return words[0]?.startsWith("بِسْمِ") && words.length > 4 ? words.slice(4).join(" ") : clean;
};

const toBn = (n: number) => n.toLocaleString("bn-BD");

export default function QuranBengaliPage() {
  const [surahs, setSurahs] = useState<SurahListItem[]>([]);
  const [selected, setSelected] = useState<SurahData | null>(null);
  const [listLoading, setListLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [copiedId, setCopiedId] = useState<number | null>(null);

  const {
    currentSurah,
    isPlaying,
    isLoading: audioLoading,
    playOrToggle,
    stop,
    setSurahs: setContextSurahs,
  } = useQuranPlayer();

  const loadSurah = useCallback(async (surahNumber: number) => {
    try {
      setDetailLoading(true);
      setError(null);
      const res = await fetch(
        `https://api.alquran.cloud/v1/surah/${surahNumber}/editions/quran-uthmani,bn.bengali`
      );
      if (!res.ok) throw new Error("সূরা লোড করা যায়নি");
      const json = await res.json();
      const [arabic, bengali] = json.data as Array<
        SurahListItem & { ayahs: EditionAyah[] }
      >;

      setSelected({
        number: arabic.number,
        name: arabic.name,
        englishName: arabic.englishName,
        englishNameTranslation: arabic.englishNameTranslation,
        numberOfAyahs: arabic.numberOfAyahs,
        revelationType: arabic.revelationType,
        verses: arabic.ayahs.map((ayah, i) => ({
          id: ayah.numberInSurah,
          text:
            i === 0 && arabic.number !== 1 && arabic.number !== 9
              ? stripBismillah(ayah.text)
              : ayah.text,
          translation: bengali?.ayahs[i]?.text ?? "",
        })),
      });

      const url = new URL(window.location.href);
      url.searchParams.set("surah", String(surahNumber));
      window.history.replaceState(null, "", url);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "সূরা লোড করা যায়নি");
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        const res = await fetch("https://api.alquran.cloud/v1/surah");
        if (!res.ok) throw new Error("সূরার তালিকা লোড করা যায়নি");
        const data = await res.json();
        setSurahs(data.data);
        setContextSurahs(data.data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "সূরার তালিকা লোড করা যায়নি");
      } finally {
        setListLoading(false);
      }
    };
    run();

    const initial = Number(new URLSearchParams(window.location.search).get("surah"));
    if (initial >= 1 && initial <= 114) loadSurah(initial);
  }, [loadSurah, setContextSurahs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        s.englishName.toLowerCase().includes(q) ||
        surahBengaliNames[s.number]?.includes(q) ||
        s.name.includes(q) ||
        String(s.number) === q
    );
  }, [surahs, query]);

  const copyVerse = async (verse: Verse) => {
    if (!selected) return;
    const text = `সূরা ${surahBengaliNames[selected.number] ?? selected.englishName}, আয়াত ${verse.id}\n\n${verse.text}\n\n${verse.translation}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(verse.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error("Failed to copy:", err);
    }
  };

  const isCurrent = !!selected && currentSurah?.number === selected.number;
  const active = isCurrent && isPlaying;
  const buffering = isCurrent && audioLoading && !isPlaying;
  const showBismillah = selected && selected.number !== 1 && selected.number !== 9;

  const prevSurah = selected ? surahs.find((s) => s.number === selected.number - 1) : undefined;
  const nextSurah = selected ? surahs.find((s) => s.number === selected.number + 1) : undefined;

  return (
    <main className="min-h-screen px-3 pb-40 pt-6 sm:px-6 sm:pt-10">
      <div className="mx-auto max-w-6xl">
        <header className="mb-6">
          <p className="text-sm font-semibold text-emerald-700">আল-কুরআন বাংলা</p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            অর্থসহ কুরআন পড়ুন ও শুনুন
          </h1>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[280px_1fr]">
          {/* Sidebar */}
          <aside
            className={`${selected ? "hidden lg:block" : "block"} lg:sticky lg:top-20 lg:self-start`}
          >
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <div className="border-b border-slate-100 p-3">
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="সূরা খুঁজুন…"
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
              <ul className="max-h-[70vh] overflow-y-auto p-1.5 lg:max-h-[calc(100vh-12rem)]">
                {listLoading
                  ? Array.from({ length: 12 }).map((_, i) => (
                      <li key={i} className="m-1 h-11 animate-pulse rounded-lg bg-slate-100" />
                    ))
                  : filtered.map((s) => {
                      const isSel = selected?.number === s.number;
                      const isPlayingThis = currentSurah?.number === s.number && isPlaying;
                      return (
                        <li key={s.number}>
                          <button
                            type="button"
                            onClick={() => loadSurah(s.number)}
                            className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                              isSel ? "bg-emerald-50 text-emerald-900" : "hover:bg-slate-50"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md font-mono text-xs font-semibold ${
                                isSel ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-600"
                              }`}
                            >
                              {s.number}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-slate-800">
                                {surahBengaliNames[s.number] ?? s.englishName}
                              </span>
                              <span className="block truncate text-[11px] text-slate-400">
                                {s.englishName} · {s.numberOfAyahs} আয়াত
                              </span>
                            </span>
                            {isPlayingThis && (
                              <span className="text-[10px] font-semibold text-emerald-700">চলছে</span>
                            )}
                          </button>
                        </li>
                      );
                    })}
              </ul>
            </div>
          </aside>

          {/* Content */}
          <section className="min-w-0">
            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {!selected && !detailLoading ? (
              <div className="hidden rounded-2xl border border-dashed border-slate-200 p-12 text-center lg:block">
                <p className="text-lg font-medium text-slate-700">একটি সূরা নির্বাচন করুন</p>
                <p className="mt-1 text-sm text-slate-500">বাম পাশের তালিকা থেকে যেকোনো সূরা বেছে নিন</p>
              </div>
            ) : (
              <>
                {selected && (
                  <button
                    type="button"
                    onClick={() => setSelected(null)}
                    className="mb-3 text-sm font-medium text-emerald-700 lg:hidden"
                  >
                    ← সব সূরা
                  </button>
                )}

                {detailLoading && !selected ? (
                  <div className="space-y-3">
                    <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-32 animate-pulse rounded-2xl bg-slate-100" />
                    ))}
                  </div>
                ) : selected ? (
                  <div className={detailLoading ? "pointer-events-none opacity-50 transition" : "transition"}>
                    {/* Surah header */}
                    <div className="rounded-2xl border border-emerald-100 bg-gradient-to-b from-emerald-50 to-white p-5 sm:p-7">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <p className="text-xs font-semibold text-emerald-700">
                            সূরা {toBn(selected.number)} ·{" "}
                            {selected.revelationType === "Meccan" ? "মাক্কী" : "মাদানী"} ·{" "}
                            {toBn(selected.numberOfAyahs)} আয়াত
                          </p>
                          <h2 className="mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl">
                            {surahBengaliNames[selected.number] ?? selected.englishName}
                          </h2>
                          <p className="mt-0.5 text-sm text-slate-500">
                            {selected.englishName} — {selected.englishNameTranslation}
                          </p>
                        </div>
                        <p
                          lang="ar"
                          dir="rtl"
                          className="font-serif text-3xl font-bold text-emerald-800 sm:text-4xl"
                        >
                          {selected.name}
                        </p>
                      </div>

                      <div className="mt-5 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => playOrToggle(selected)}
                          className="inline-flex items-center gap-2 rounded-full bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm shadow-emerald-600/30 transition hover:bg-emerald-700 active:scale-95"
                        >
                          {buffering ? (
                            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
                          ) : active ? (
                            <PauseIcon />
                          ) : (
                            <PlayIcon />
                          )}
                          {active ? "বিরতি" : isCurrent ? "চালিয়ে যান" : "তিলাওয়াত শুনুন"}
                        </button>
                        {isCurrent && (
                          <button
                            type="button"
                            onClick={stop}
                            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                          >
                            <StopIcon />
                            থামান
                          </button>
                        )}
                      </div>
                    </div>

                    {showBismillah && (
                      <p
                        lang="ar"
                        dir="rtl"
                        className="my-8 text-center font-serif text-2xl text-slate-800 sm:text-3xl"
                      >
                        {BISMILLAH}
                      </p>
                    )}

                    {/* Verses */}
                    <ol className={`divide-y divide-slate-100 ${showBismillah ? "" : "mt-6"}`}>
                      {selected.verses.map((verse) => (
                        <li key={verse.id} className="group py-6">
                          <div className="mb-3 flex items-center justify-between">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-800">
                              {toBn(verse.id)}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyVerse(verse)}
                              title="আয়াত কপি করুন"
                              aria-label="আয়াত কপি করুন"
                              className={`flex h-8 w-8 items-center justify-center rounded-lg transition ${
                                copiedId === verse.id
                                  ? "text-emerald-600"
                                  : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              }`}
                            >
                              {copiedId === verse.id ? <CheckIcon /> : <CopyIcon />}
                            </button>
                          </div>
                          <p
                            lang="ar"
                            dir="rtl"
                            className="font-serif text-2xl leading-[2.2] text-slate-900 sm:text-[1.75rem]"
                          >
                            {verse.text}
                          </p>
                          {verse.translation && (
                            <p className="mt-3 text-[15px] leading-relaxed text-slate-600">
                              {verse.translation}
                            </p>
                          )}
                        </li>
                      ))}
                    </ol>

                    {/* Prev / next */}
                    <nav className="mt-6 grid grid-cols-2 gap-3 border-t border-slate-100 pt-6">
                      {prevSurah ? (
                        <button
                          type="button"
                          onClick={() => loadSurah(prevSurah.number)}
                          className="rounded-xl border border-slate-200 p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/50"
                        >
                          <span className="block text-xs text-slate-400">← আগের সূরা</span>
                          <span className="block truncate text-sm font-semibold text-slate-800">
                            {surahBengaliNames[prevSurah.number] ?? prevSurah.englishName}
                          </span>
                        </button>
                      ) : (
                        <span />
                      )}
                      {nextSurah && (
                        <button
                          type="button"
                          onClick={() => loadSurah(nextSurah.number)}
                          className="rounded-xl border border-slate-200 p-3 text-right transition hover:border-emerald-300 hover:bg-emerald-50/50"
                        >
                          <span className="block text-xs text-slate-400">পরের সূরা →</span>
                          <span className="block truncate text-sm font-semibold text-slate-800">
                            {surahBengaliNames[nextSurah.number] ?? nextSurah.englishName}
                          </span>
                        </button>
                      )}
                    </nav>
                  </div>
                ) : null}
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
