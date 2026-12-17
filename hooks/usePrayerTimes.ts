"use client";

import { useState, useEffect } from "react";
import axios from "axios";
import { getDhakaNow } from "@/utils/dhakaTime";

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

interface UmmahPrayerResponse {
  success: boolean;
  service: string;
  data: {
    date: string; // "YYYY-MM-DD"
    timezone: string;
    location: { latitude: number; longitude: number };
    calculation_method: string;
    madhab: string;
    prayer_times: {
      imsak: string;
      fajr: string;
      sunrise: string;
      dhuhr: string;
      asr: string;
      maghrib: string;
      isha: string;
    };
  };
}

interface UsePrayerTimesReturn {
  prayerTimes: PrayerTimes | null;
  loading: boolean;
  error: string | null;
  date: string | null;
  timeZone: string | null;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2026-11-07" -> "07 Nov 2026" (format the UI expects)
const toReadableDate = (isoDate: string) => {
  const [year, month, day] = isoDate.split("-");
  return `${day} ${MONTHS[Number(month) - 1]} ${year}`;
};

const toMinutes = (time: string) => {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
};

const fromMinutes = (total: number) => {
  const normalized = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
};

// Islamic midnight: halfway between sunset (Maghrib) and next Fajr
const computeMidnight = (maghrib: string, fajr: string) => {
  const sunset = toMinutes(maghrib);
  const nextFajr = toMinutes(fajr) + 1440;
  return fromMinutes(Math.round(sunset + (nextFajr - sunset) / 2));
};

export function usePrayerTimes(
  latitude: number | null,
  longitude: number | null
): UsePrayerTimesReturn {
  const [prayerTimes, setPrayerTimes] = useState<PrayerTimes | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [timeZone, setTimeZone] = useState<string | null>(null);
  const [dhakaDate, setDhakaDate] = useState(() => getDhakaNow().isoDate);

  // Refetch after midnight in Bangladesh so an open tab shows the new day's times.
  useEffect(() => {
    const id = setInterval(() => {
      const today = getDhakaNow().isoDate;
      setDhakaDate((prev) => (prev === today ? prev : today));
    }, 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!latitude || !longitude) {
      setLoading(false);
      return;
    }

    const fetchPrayerTimes = async () => {
      try {
        setLoading(true);

        const response = await axios.get<UmmahPrayerResponse>(
          "https://ummahapi.com/api/prayer-times",
          {
            // Islamic Foundation Bangladesh uses the Karachi method with Hanafi Asr.
            params: {
              lat: latitude,
              lng: longitude,
              method: "Karachi",
              madhab: "Hanafi",
              date: dhakaDate,
            },
          }
        );

        if (response.data.success) {
          const { prayer_times: t, date: isoDate, timezone } = response.data.data;
          setPrayerTimes({
            Imsak: t.imsak,
            Fajr: t.fajr,
            Sunrise: t.sunrise,
            Dhuhr: t.dhuhr,
            Asr: t.asr,
            Sunset: t.maghrib,
            Maghrib: t.maghrib,
            Isha: t.isha,
            Midnight: computeMidnight(t.maghrib, t.fajr),
          });
          setDate(toReadableDate(isoDate));
          setTimeZone(timezone);
          setError(null);
        } else {
          setError("Failed to fetch prayer times");
        }
      } catch (err) {
        setError("Failed to fetch prayer times");
        console.error("Error fetching prayer times:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchPrayerTimes();
  }, [latitude, longitude, dhakaDate]);

  return { prayerTimes, loading, error, date, timeZone };
}
