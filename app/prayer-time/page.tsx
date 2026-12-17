"use client";

import { getDhakaNow } from "@/utils/dhakaTime";

import { useEffect, useState } from "react";
import { usePrayerTimes } from "@/hooks/usePrayerTimes";
import { ErrorDisplay } from "@/components/LoadingError";
import { JAMAAT_TIMES } from "@/utils/prayerUtils";

// Hardcoded Bangladesh location (Dhaka)
const BANGLADESH_COORDINATES = {
  latitude: 23.8053793,
  longitude: 90.3612129,
  timezone: "Asia/Dhaka",
};

type PrayerKey = "Fajr" | "Sunrise" | "Dhuhr" | "Asr" | "Maghrib" | "Isha";

const prayerOrder: PrayerKey[] = [
  "Fajr",
  "Sunrise",
  "Dhuhr",
  "Asr",
  "Maghrib",
  "Isha",
];

const prayerBengaliNames: Record<PrayerKey, string> = {
  Fajr: "ফজর",
  Sunrise: "সূর্যোদয়",
  Dhuhr: "যোহর",
  Asr: "আসর",
  Maghrib: "মাগরিব",
  Isha: "ইশা",
};

const prayerIcons: Record<PrayerKey, string> = {
  Fajr: "🌙",
  Sunrise: "🌅",
  Dhuhr: "☀️",
  Asr: "🌤️",
  Maghrib: "🌇",
  Isha: "⭐",
};

const toBengaliDigits = (value: string | number) =>
  String(value).replace(/\d/g, (digit) =>
    String.fromCharCode(0x09e6 + Number(digit))
  );

const formatTimeParts = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const period = hours >= 12 ? "PM" : "AM";
  const hour12 = ((hours + 11) % 12) + 1;
  return {
    time: `${hour12}:${String(minutes).padStart(2, "0")}`,
    period,
  };
};

const parseTimeToMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
};

const getCurrentTimeInMinutes = () => getDhakaNow().totalMinutes;

export default function NamazerSomoyPage() {
  const {
    prayerTimes,
    loading: prayerLoading,
    error: prayerError,
  } = usePrayerTimes(
    BANGLADESH_COORDINATES.latitude,
    BANGLADESH_COORDINATES.longitude
  );

  const [nextPrayer, setNextPrayer] = useState<PrayerKey | null>(null);
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!prayerTimes) return;

    const updateCountdown = () => {
      const currentMinutes = getCurrentTimeInMinutes();
      const timesInMinutes = prayerOrder.map((key) =>
        parseTimeToMinutes(prayerTimes[key])
      );

      let nextIndex = timesInMinutes.findIndex((time) => time > currentMinutes);
      if (nextIndex === -1) {
        nextIndex = 0;
      }

      const prevIndex = (nextIndex - 1 + prayerOrder.length) % prayerOrder.length;
      const nextTime = timesInMinutes[nextIndex];
      const prevTime = timesInMinutes[prevIndex];

      const totalDuration = (nextTime - prevTime + 24 * 60) % (24 * 60) || 24 * 60;
      const remaining = (nextTime - currentMinutes + 24 * 60) % (24 * 60);
      const totalSeconds = Math.round(remaining * 60);

      setNextPrayer(prayerOrder[nextIndex]);
      setCountdown({
        hours: Math.floor(totalSeconds / 3600),
        minutes: Math.floor((totalSeconds % 3600) / 60),
        seconds: totalSeconds % 60,
      });
      setProgress(1 - remaining / totalDuration);
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);

    return () => clearInterval(interval);
  }, [prayerTimes]);

  if (prayerError) {
    return <ErrorDisplay error={prayerError} />;
  }

  if (!prayerTimes || !nextPrayer || prayerLoading) {
    return (
      <main className="min-h-screen bg-white px-3 sm:px-6 py-6 sm:py-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="rounded-xl sm:rounded-[32px] bg-slate-50 p-6 sm:p-10 border border-slate-200 shadow-sm animate-pulse">
            <div className="mx-auto h-40 sm:h-56 w-40 sm:w-56 rounded-full border-4 border-slate-200 animate-pulse" />
            <div className="mt-6 sm:mt-10 grid grid-cols-2 gap-3 sm:gap-4">
              {Array.from({ length: 2 }).map((_, index) => (
                <div
                  key={index}
                  className="h-20 rounded-2xl bg-slate-100 border border-slate-200 animate-pulse"
                />
              ))}
            </div>
          </div>
          <div className="mt-8 space-y-4">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-16 rounded-2xl bg-slate-100 border border-slate-200 animate-pulse"
              />
            ))}
          </div>
        </div>
      </main>
    );
  }


  return (
    <main className="min-h-screen bg-white px-3 sm:px-6 py-8 sm:py-12">
      <div className="mx-auto w-full max-w-3xl">
        {/* Header */}
        <div className="mb-6 sm:mb-8 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-semibold text-emerald-700 mb-2">
            <span>🕌 সালাত ও ইবাদত</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
            নামাজের সময়সূচি
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            দৈনিক পাঁচ ওয়াক্ত নামাজের সঠিক সময় ও লাইভ কাউন্টডাউন
          </p>
        </div>

        {/* Circular Timer Hero Card */}
        <div className="glass-card rounded-2xl sm:rounded-3xl p-6 sm:p-10 border border-slate-200/90 shadow-xl shadow-emerald-500/5 relative overflow-hidden bg-white">
          {/* Ambient Light */}
          <div className="absolute -top-28 left-1/2 -translate-x-1/2 w-80 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

          {(() => {
            const nextIdx = prayerOrder.indexOf(nextPrayer);
            const prevKey = prayerOrder[(nextIdx - 1 + prayerOrder.length) % prayerOrder.length];
            const nextT = formatTimeParts(prayerTimes[nextPrayer]);
            const prevT = formatTimeParts(prayerTimes[prevKey]);
            const jamaat = JAMAAT_TIMES[nextPrayer];
            const pct = Math.round(Math.min(Math.max(progress, 0), 1) * 100);
            const units = [
              { value: countdown.hours, label: "ঘণ্টা" },
              { value: countdown.minutes, label: "মিনিট" },
              { value: countdown.seconds, label: "সেকেন্ড" },
            ];
            return (
              <div className="relative">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-emerald-700">পরবর্তী নামাজ</p>
                    <h2 className="mt-1 text-3xl sm:text-4xl font-extrabold text-slate-900">
                      {prayerBengaliNames[nextPrayer]}
                    </h2>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">ওয়াক্ত শুরু</p>
                    <p className="mt-1 text-xl sm:text-2xl font-bold text-slate-900 font-mono">
                      {toBengaliDigits(nextT.time)}
                      <span className="ml-1 text-xs font-sans font-medium text-slate-500">{nextT.period}</span>
                    </p>
                    {jamaat && (
                      <p className="text-xs font-semibold text-emerald-700">
                        জামাত {toBengaliDigits(formatTimeParts(jamaat).time)} {formatTimeParts(jamaat).period}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
                  {units.map((u, i) => (
                    <div
                      key={u.label}
                      className={`rounded-2xl border py-3 sm:py-4 text-center ${
                        i === 2 ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"
                      }`}
                    >
                      <p
                        className={`text-3xl sm:text-5xl font-extrabold font-mono tabular-nums ${
                          i === 2 ? "text-emerald-700" : "text-slate-900"
                        }`}
                      >
                        {toBengaliDigits(String(u.value).padStart(2, "0"))}
                      </p>
                      <p className="mt-1 text-[11px] sm:text-xs font-medium text-slate-500">{u.label}</p>
                    </div>
                  ))}
                </div>

                <div className="mt-6">
                  <div
                    className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                  >
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-[width] duration-1000 ease-linear"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] sm:text-xs text-slate-500">
                    <span>
                      {prayerBengaliNames[prevKey]} {toBengaliDigits(prevT.time)} {prevT.period}
                    </span>
                    <span>
                      {prayerBengaliNames[nextPrayer]} {toBengaliDigits(nextT.time)} {nextT.period}
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Sehri & Iftar Quick Bar */}
          <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 text-center">
              <p className="text-[11px] font-semibold text-slate-500">🌙 সেহরি শেষ</p>
              <p className="mt-1 text-base sm:text-xl font-bold text-slate-900 font-mono">
                {toBengaliDigits(formatTimeParts(prayerTimes.Fajr).time)}
                <span className="ml-1.5 text-[10px] font-sans text-slate-500 font-medium">
                  {formatTimeParts(prayerTimes.Fajr).period}
                </span>
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 sm:p-4 text-center">
              <p className="text-[11px] font-semibold text-slate-500">✨ ইফতার (মাগরিব)</p>
              <p className="mt-1 text-base sm:text-xl font-bold text-emerald-700 font-mono">
                {toBengaliDigits(formatTimeParts(prayerTimes.Maghrib).time)}
                <span className="ml-1.5 text-[10px] font-sans text-slate-500 font-medium">
                  {formatTimeParts(prayerTimes.Maghrib).period}
                </span>
              </p>
            </div>
          </div>
        </div>

        {/* 6 Prayer Rows List */}
        <div className="mt-6 sm:mt-8 space-y-3">
          {prayerOrder.map((prayerKey) => {
            const isNext = prayerKey === nextPrayer;
            return (
              <div
                key={prayerKey}
                className={`flex items-center justify-between rounded-2xl border px-4 sm:px-6 py-3.5 sm:py-4 transition-all duration-300 ${
                  isNext
                    ? "border-emerald-400 bg-emerald-50/70 shadow-md shadow-emerald-500/10 scale-[1.01]"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/50 shadow-xs"
                }`}
              >
                <div className="flex items-center gap-3 sm:gap-4">
                  <div className={`flex h-11 w-11 sm:h-12 sm:w-12 items-center justify-center rounded-xl text-xl sm:text-2xl shadow-inner ${
                    isNext ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-700"
                  }`}>
                    {prayerIcons[prayerKey]}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-base sm:text-lg font-bold text-slate-900">
                        {prayerBengaliNames[prayerKey]}
                      </p>
                      {isNext && (
                        <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          পরবর্তী
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {prayerKey}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col items-end">
                  <p className="text-base sm:text-xl font-bold font-mono text-slate-900">
                    {toBengaliDigits(formatTimeParts(prayerTimes[prayerKey]).time)}
                    <span className="ml-1.5 text-[11px] font-sans font-medium text-slate-500">
                      {formatTimeParts(prayerTimes[prayerKey]).period}
                    </span>
                  </p>
                  {JAMAAT_TIMES[prayerKey] && (
                    <p className="mt-0.5 text-xs font-semibold text-emerald-700">
                      জামাত {toBengaliDigits(formatTimeParts(JAMAAT_TIMES[prayerKey]!).time)}{" "}
                      {formatTimeParts(JAMAAT_TIMES[prayerKey]!).period}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
