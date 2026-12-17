export const BD_TIME_ZONE = "Asia/Dhaka";

const formatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BD_TIME_ZONE,
  hour12: false,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Current wall-clock time in Bangladesh, regardless of the device's time zone. */
export function getDhakaNow(date: Date = new Date()) {
  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  const hours = get("hour") % 24; // some engines return "24" at midnight
  const minutes = get("minute");
  const seconds = get("second");
  const year = get("year");
  const month = get("month");
  const day = get("day");
  return {
    year,
    month,
    day,
    hours,
    minutes,
    seconds,
    /** Minutes since Bangladesh midnight, with fractional seconds. */
    totalMinutes: hours * 60 + minutes + seconds / 60,
    /** "YYYY-MM-DD" in Bangladesh. */
    isoDate: `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`,
    /** "HH:MM" in Bangladesh. */
    hhmm: `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`,
  };
}

/** Day of the year (1–366) in Bangladesh. */
export function getDhakaDayOfYear(date: Date = new Date()) {
  const { year, month, day } = getDhakaNow(date);
  return Math.round((Date.UTC(year, month - 1, day) - Date.UTC(year, 0, 0)) / 86400000);
}
