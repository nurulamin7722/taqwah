"use client";

import { getDhakaNow, getDhakaDayOfYear } from "@/utils/dhakaTime";

import { useEffect, useState, useRef } from "react";
import Link from "next/link";
import { formatTime, getNextPrayer, JAMAAT_TIMES } from "@/utils/prayerUtils";

interface PrayerTimes {
  [key: string]: string;
  Fajr: string;
  Sunrise: string;
  Dhuhr: string;
  Asr: string;
  Sunset: string;
  Maghrib: string;
  Isha: string;
  Imsak: string;
  Midnight: string;
}

interface PrayerTimesDisplayProps {
  prayerTimes: PrayerTimes | null;
  location: string;
  date: string | null;
  timeZone?: string | null;
}

const prayerBengaliNames: Record<string, string> = {
  Fajr: "ফজর",
  Sunrise: "সূর্যোদয়",
  Dhuhr: "যোহর",
  Asr: "আসর",
  Sunset: "সূর্যাস্ত",
  Maghrib: "মাগরিব",
  Isha: "ইশা",
  Imsak: "ইমসাক",
  Midnight: "মধ্যরাত",
};

const toBengaliDigits = (value: string | number) =>
  String(value).replace(/\d/g, (digit) =>
    String.fromCharCode(0x09e6 + Number(digit))
  );

/** "17:15" -> "৫:১৫ PM" (Bengali digits). */
const to12h = (time: string, withPeriod = true) => {
  const [h, m] = time.split(":").map(Number);
  const out = `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
  return toBengaliDigits(withPeriod ? `${out} ${h >= 12 ? "PM" : "AM"}` : out);
};

const toBengaliDate = (dateString: string) => {
  const months: Record<string, string> = {
    Jan: "জানুয়ারি",
    Feb: "ফেব্রুয়ারি",
    Mar: "মার্চ",
    Apr: "এপ্রিল",
    May: "মে",
    Jun: "জুন",
    Jul: "জুলাই",
    Aug: "আগস্ট",
    Sep: "সেপ্টেম্বর",
    Oct: "অক্টোবর",
    Nov: "নভেম্বর",
    Dec: "ডিসেম্বর",
  };

  // dateString format: "20 Feb 2026"
  const parts = dateString.split(" ");
  if (parts.length === 3) {
    const day = toBengaliDigits(parts[0]);
    const month = months[parts[1]] || parts[1];
    const year = toBengaliDigits(parts[2]);
    return `${day} ${month} ${year}`;
  }
  return dateString;
};

const ayatOfTheDay = [
  {
    text:
      "হে মুমিনগণ! তোমরা ধৈর্য ও সালাতের মাধ্যমে সাহায্য প্রার্থনা কর। নিশ্চয়ই আল্লাহ ধৈর্যশীলদের সঙ্গে আছেন।",
    source: "সুরা আল-বাকারা, আয়াত ১৫৩",
  },
  {
    text:
      "আর তোমরা তোমাদের প্রভুর ক্ষমা ও জান্নাতের দিকে অগ্রসর হও।",
    source: "সুরা আলে ইমরান, আয়াত ১৩৩",
  },
  {
    text:
      "স্মরণ করো, আল্লাহর স্মরণেই অন্তর প্রশান্ত হয়।",
    source: "সুরা রাদ, আয়াত ২৮",
  },
  {
    text:
      "নিশ্চয়ই কষ্টের সঙ্গে রয়েছে স্বস্তি।",
    source: "সুরা ইনশিরাহ, আয়াত ৬",
  },
  {
    text:
      "তোমরা আল্লাহর রহমত থেকে নিরাশ হয়ো না।",
    source: "সুরা ইউসুফ, আয়াত ৮৭",
  },
];

const hadithOfTheDay = [
  {
    text: "যে ব্যক্তি আল্লাহর উপর ভরসা করে, আল্লাহ তার জন্য যথেষ্ট।",
    source: "সহিহ বুখারি",
  },
  {
    text: "সবচেয়ে উত্তম কাজ হলো সময়মতো নামাজ আদায় করা।",
    source: "সহিহ মুসলিম",
  },
  {
    text: "দয়া করো, আসমানের মালিক তোমার প্রতি দয়া করবেন।",
    source: "তিরমিজি",
  },
  {
    text: "যে ব্যক্তি মানুষের উপকার করে, সে শ্রেষ্ঠ মানুষ।",
    source: "মুসনাদ আহমদ",
  },
  {
    text: "পরিচ্ছন্নতা ঈমানের অর্ধেক।",
    source: "সহিহ মুসলিম",
  },
];

const getCurrentTimeInMinutes = () => getDhakaNow().totalMinutes;

export function PrayerTimesDisplay({
  prayerTimes,
  location,
  date,
  timeZone,
}: PrayerTimesDisplayProps) {
  const [nextPrayer, setNextPrayer] = useState<any>(null);
  const [countdown, setCountdown] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [sehriCountdown, setSehriCountdown] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [iftarCountdown, setIftarCountdown] = useState({ hours: 0, minutes: 0, seconds: 0 });
  const [quoteTab, setQuoteTab] = useState<"ayat" | "hadith">("ayat");
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [azanEnabled, setAzanEnabled] = useState(false);
  const [lastPlayedPrayer, setLastPlayedPrayer] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState<string>("");
  const azanAudioRef = useRef<HTMLAudioElement | null>(null);

  // Load azan setting from localStorage
  useEffect(() => {
    const savedSetting = localStorage.getItem("azanEnabled");
    if (savedSetting !== null) {
      setAzanEnabled(savedSetting === "true");
    }
  }, []);

  // Update current time
  useEffect(() => {
    const updateCurrentTime = () => {
      const now = getDhakaNow();
      const hours = String(now.hours).padStart(2, "0");
      const minutes = String(now.minutes).padStart(2, "0");
      const seconds = String(now.seconds).padStart(2, "0");
      const bengaliTime = `${toBengaliDigits(hours)}:${toBengaliDigits(minutes)}:${toBengaliDigits(seconds)}`;
      setCurrentTime(bengaliTime);
    };

    updateCurrentTime();
    const interval = setInterval(updateCurrentTime, 1000);
    return () => clearInterval(interval);
  }, []);

  // Save azan setting to localStorage
  const toggleAzan = () => {
    const newValue = !azanEnabled;
    setAzanEnabled(newValue);
    localStorage.setItem("azanEnabled", String(newValue));
  };

  // Check if it's time for azan
  useEffect(() => {
    if (!azanEnabled || !prayerTimes) return;

    const checkAzanTime = () => {
      const currentTime = getDhakaNow().hhmm;

      const prayerNames = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

      for (const prayerName of prayerNames) {
        const prayerTime = prayerTimes[prayerName];
        if (prayerTime === currentTime && lastPlayedPrayer !== `${prayerName}-${currentTime}`) {
          // Play azan
          if (azanAudioRef.current) {
            azanAudioRef.current.play().catch((err) => {
              console.error("Error playing azan:", err);
            });
            setLastPlayedPrayer(`${prayerName}-${currentTime}`);

            // Show notification
            if ("Notification" in window && Notification.permission === "granted") {
              new Notification(`${prayerBengaliNames[prayerName]} নামাজের সময়`, {
                body: `${prayerBengaliNames[prayerName]} নামাজের সময় হয়েছে (${prayerTime})`,
                icon: "/icon-192x192.png",
              });
            }
          }
        }
      }
    };

    // Request notification permission
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }

    // Check every 30 seconds
    const interval = setInterval(checkAzanTime, 30000);
    checkAzanTime(); // Check immediately

    return () => clearInterval(interval);
  }, [azanEnabled, prayerTimes, lastPlayedPrayer]);

  const todayIndex = getDhakaDayOfYear();
  const ayatIndex = (todayIndex + quoteOffset) % ayatOfTheDay.length;
  const hadithIndex = (todayIndex + quoteOffset) % hadithOfTheDay.length;
  const ayat = ayatOfTheDay[ayatIndex];
  const hadith = hadithOfTheDay[hadithIndex];

  useEffect(() => {
    if (!prayerTimes) return;

    const updateTimers = () => {
      const currentTimeInMinutes = getCurrentTimeInMinutes();

      // Main prayer countdown
      const next = getNextPrayer(prayerTimes);
      setNextPrayer(next);
      if (next) {
        setCountdown(next.timeUntil);
      }

      // Sehri ends countdown (Fajr)
      const [sehriHours, sehriMinutes] = prayerTimes.Fajr.split(":").map(Number);
      const sehriTimeInMinutes = sehriHours * 60 + sehriMinutes;
      let sehriTimeDiff = sehriTimeInMinutes - currentTimeInMinutes;
      if (sehriTimeDiff < 0) {
        sehriTimeDiff += 24 * 60;
      }
      const sehriTotalSeconds = Math.round(sehriTimeDiff * 60);
      setSehriCountdown({
        hours: Math.floor(sehriTotalSeconds / 3600),
        minutes: Math.floor((sehriTotalSeconds % 3600) / 60),
        seconds: sehriTotalSeconds % 60,
      });

      // Iftar countdown (Maghrib)
      const [iftarHours, iftarMinutes] = prayerTimes.Maghrib.split(":").map(Number);
      const iftarTimeInMinutes = iftarHours * 60 + iftarMinutes;
      let iftarTimeDiff = iftarTimeInMinutes - currentTimeInMinutes;
      if (iftarTimeDiff < 0) {
        iftarTimeDiff += 24 * 60;
      }
      const iftarTotalSeconds = Math.round(iftarTimeDiff * 60);
      setIftarCountdown({
        hours: Math.floor(iftarTotalSeconds / 3600),
        minutes: Math.floor((iftarTotalSeconds % 3600) / 60),
        seconds: iftarTotalSeconds % 60,
      });
    };

    updateTimers();
    const interval = setInterval(updateTimers, 1000);

    return () => clearInterval(interval);
  }, [prayerTimes]);

  if (!prayerTimes || !nextPrayer) {
    return (
      <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
        <div className="glass-card rounded-2xl sm:rounded-3xl p-5 sm:p-8 mb-6 sm:mb-8 border border-slate-200/90 shadow-xl bg-white animate-pulse">
          {/* Skeleton for Location and Date */}
          <div className="mb-6 pb-5 border-b border-slate-100 flex items-center justify-between">
            <div className="space-y-2">
              <div className="h-4 w-32 bg-slate-200 rounded-md" />
              <div className="h-3 w-44 bg-slate-100 rounded-md" />
            </div>
            <div className="h-9 w-28 bg-slate-200 rounded-xl" />
          </div>

          <div className="text-center mb-8">
            <div className="h-3.5 w-36 bg-slate-200 rounded mx-auto mb-3" />
            <div className="h-12 w-48 bg-slate-200 rounded-xl mx-auto mb-6" />

            {/* Timer skeleton */}
            <div className="flex justify-center items-center gap-3">
              <div className="h-20 w-20 bg-slate-200 rounded-2xl" />
              <div className="h-8 w-3 bg-slate-200 rounded" />
              <div className="h-20 w-20 bg-slate-200 rounded-2xl" />
              <div className="h-8 w-3 bg-slate-200 rounded" />
              <div className="h-20 w-20 bg-slate-200 rounded-2xl" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="h-32 rounded-2xl bg-slate-100 border border-slate-200" />
            <div className="h-32 rounded-2xl bg-slate-100 border border-slate-200" />
          </div>
        </div>

        {/* Quick Links Skeleton */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 sm:gap-4 mb-6 sm:mb-8 animate-pulse">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card rounded-2xl p-4 sm:p-5 border border-slate-200 bg-white h-20" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto px-3 sm:px-4 py-4 sm:py-6">
      {/* Next Prayer Hero Section */}
      <section className="rounded-2xl sm:rounded-3xl border border-slate-200 bg-white p-4 sm:p-8 mb-4 sm:mb-6 shadow-sm">
        {/* Top bar: location/date/clock + azan toggle */}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900">{location}</p>
            <p className="mt-0.5 truncate text-xs text-slate-500">
              {date && toBengaliDate(date)}
              {currentTime && (
                <>
                  {" · "}
                  <span className="font-mono font-semibold text-emerald-700 tabular-nums">{currentTime}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleAzan}
            aria-pressed={azanEnabled}
            title={azanEnabled ? "আজান বন্ধ করুন" : "আজান চালু করুন"}
            className={`flex flex-shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
              azanEnabled
                ? "border-emerald-600 bg-emerald-600 text-white"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
            }`}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5">
              <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
              <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
              {!azanEnabled && <path d="M3 3l18 18" />}
            </svg>
            {azanEnabled ? "আজান চালু" : "আজান বন্ধ"}
          </button>
        </div>

        {/* Next prayer */}
        <div className="mt-5 sm:mt-8 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-emerald-700">পরবর্তী নামাজ</p>
            <h2 className="mt-1 text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900">
              {prayerBengaliNames[nextPrayer.prayer.name]}
            </h2>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-500">ওয়াক্ত শুরু</p>
            <p className="mt-0.5 text-xl sm:text-2xl font-bold font-mono text-slate-900">
              {to12h(nextPrayer.prayer.time)}
            </p>
            {JAMAAT_TIMES[nextPrayer.prayer.name] && (
              <p className="text-xs font-semibold text-emerald-700">
                জামাত {to12h(JAMAAT_TIMES[nextPrayer.prayer.name]!)}
              </p>
            )}
          </div>
        </div>

        {/* Countdown */}
        <div className="mt-4 sm:mt-6 grid grid-cols-3 gap-2 sm:gap-3">
          {[
            { value: countdown.hours, label: "ঘণ্টা" },
            { value: countdown.minutes, label: "মিনিট" },
            { value: countdown.seconds, label: "সেকেন্ড" },
          ].map((u, i) => (
            <div
              key={u.label}
              className={`rounded-2xl border py-3 sm:py-5 text-center ${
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

        {/* Today's times strip */}
        <div className="mt-4 sm:mt-6 grid grid-cols-6 gap-1 rounded-2xl border border-slate-100 bg-slate-50/60 p-1.5">
          {["Fajr", "Sunrise", "Dhuhr", "Asr", "Maghrib", "Isha"].map((key) => {
            const isNext = key === nextPrayer.prayer.name;
            return (
              <div
                key={key}
                className={`rounded-xl px-0.5 py-2 text-center ${isNext ? "bg-white shadow-sm ring-1 ring-emerald-200" : ""}`}
              >
                <p className={`text-[10px] sm:text-xs font-medium ${isNext ? "text-emerald-700" : "text-slate-500"}`}>
                  {prayerBengaliNames[key]}
                </p>
                <p className={`mt-0.5 text-[11px] sm:text-sm font-bold font-mono tabular-nums ${isNext ? "text-emerald-800" : "text-slate-800"}`}>
                  {to12h(prayerTimes[key], false)}
                </p>
              </div>
            );
          })}
        </div>

        {/* Sehri & Iftar */}
        <div className="mt-3 sm:mt-4 grid grid-cols-2 gap-2 sm:gap-3">
          {[
            { title: "সেহরি শেষ", c: sehriCountdown, at: prayerTimes.Fajr, accent: "text-emerald-700" },
            { title: "ইফতার", c: iftarCountdown, at: prayerTimes.Maghrib, accent: "text-amber-700" },
          ].map((card) => (
            <div key={card.title} className="rounded-2xl border border-slate-200 p-3 sm:p-4">
              <div className="flex items-baseline justify-between gap-2">
                <p className={`text-xs font-semibold ${card.accent}`}>{card.title}</p>
                <p className="text-[11px] sm:text-xs font-mono text-slate-500">{to12h(card.at)}</p>
              </div>
              <p className="mt-1.5 text-lg sm:text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                {toBengaliDigits(
                  `${String(card.c.hours).padStart(2, "0")}:${String(card.c.minutes).padStart(2, "0")}:${String(card.c.seconds).padStart(2, "0")}`
                )}
              </p>
              <p className="text-[10px] sm:text-[11px] text-slate-400">বাকি</p>
            </div>
          ))}
        </div>

        <Link
          href="/prayer-time"
          className="mt-4 block text-center text-sm font-semibold text-emerald-700 hover:text-emerald-800"
        >
          পূর্ণ সময়সূচি দেখুন →
        </Link>
      </section>

      {/* Quick Links */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4 mb-4 sm:mb-6">
        {[
          { href: "/quran", icon: "📖", title: "আল-কুরআন", sub: "অডিও ও সূরা অনুসন্ধান", tone: "bg-emerald-100 text-emerald-700", hover: "hover:border-emerald-400" },
          { href: "/hadith", icon: "📚", title: "সহীহ হাদিস", sub: "বুখারী ও মুসলিম সংকলন", tone: "bg-indigo-100 text-indigo-700", hover: "hover:border-indigo-400" },
          { href: "/dua", icon: "🙏", title: "দোয়া", sub: "প্রতিদিনের মাসনূন দোয়া", tone: "bg-amber-100 text-amber-700", hover: "hover:border-amber-400" },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className={`flex flex-col items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 text-center transition sm:flex-row sm:gap-3.5 sm:p-5 sm:text-left ${l.hover}`}
          >
            <span className={`flex h-10 w-10 sm:h-12 sm:w-12 flex-shrink-0 items-center justify-center rounded-xl text-xl sm:text-2xl ${l.tone}`}>
              {l.icon}
            </span>
            <span className="min-w-0">
              <span className="block text-sm sm:text-base font-bold text-slate-900">{l.title}</span>
              <span className="hidden sm:block text-xs text-slate-500 mt-0.5">{l.sub}</span>
            </span>
          </Link>
        ))}
      </div>

      {/* Quote / Ayat of the Day */}
      <div className="rounded-2xl sm:rounded-3xl p-4 sm:p-7 border border-slate-200 shadow-sm bg-white relative overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setQuoteTab("ayat")}
              aria-pressed={quoteTab === "ayat"}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                quoteTab === "ayat"
                  ? "bg-emerald-600 text-white font-bold shadow-sm shadow-emerald-600/30"
                  : "bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200"
              }`}
            >
              আজকের আয়াত
            </button>
            <button
              type="button"
              onClick={() => setQuoteTab("hadith")}
              aria-pressed={quoteTab === "hadith"}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                quoteTab === "hadith"
                  ? "bg-emerald-600 text-white font-bold shadow-sm shadow-emerald-600/30"
                  : "bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200"
              }`}
            >
              আজকের হাদিস
            </button>
          </div>

          <button
            type="button"
            onClick={() => setQuoteOffset((prev) => prev + 1)}
            className="flex items-center gap-1.5 rounded-full bg-slate-100 hover:bg-slate-200 px-3.5 py-1.5 text-xs font-medium text-slate-700 transition-all border border-slate-200"
          >
            <span className="text-sm">⟳</span>
            <span>অন্যটি দেখুন</span>
          </button>
        </div>

        <div className="mt-6 text-center px-2 sm:px-6">
          <p className="text-4xl text-emerald-600/30 font-serif leading-none">“</p>
          <p className="mt-1 text-base sm:text-xl font-medium text-slate-800 leading-relaxed max-w-2xl mx-auto">
            {quoteTab === "ayat" ? ayat.text : hadith.text}
          </p>
          <div className="mt-4 flex items-center justify-center gap-3">
            <span className="h-px w-8 bg-emerald-500/40" />
            <p className="text-xs font-semibold tracking-wider text-emerald-700">
              {quoteTab === "ayat" ? ayat.source : hadith.source}
            </p>
            <span className="h-px w-8 bg-emerald-500/40" />
          </div>
        </div>
      </div>

      {/* Azan Audio */}
      <audio
        ref={azanAudioRef}
        src="/azan1.mp3"
        preload="auto"
      />
    </div>
  );
}
