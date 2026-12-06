const PARIS_TIMEZONE = "Europe/Paris";

const euroFormatter = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const shortDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: PARIS_TIMEZONE,
  day: "numeric",
  month: "short",
});

const fullDateFormatter = new Intl.DateTimeFormat("fr-FR", {
  timeZone: PARIS_TIMEZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const monthPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: PARIS_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatEuro(amount: number, showSign = false): string {
  const formatted = euroFormatter.format(amount);
  if (showSign && amount > 0) {
    return `+${formatted}`;
  }
  return formatted;
}

export function formatDateShort(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return shortDateFormatter.format(d);
}

export function formatDateFull(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "";
  return fullDateFormatter.format(d);
}

/**
 * Retourne "YYYY-MM" dans le fuseau Europe/Paris.
 */
export function getMonthKey(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return getCurrentMonthKey();
  const parts = monthPartsFormatter.formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

export function getCurrentMonthKey(now: Date = new Date()): string {
  const parts = monthPartsFormatter.formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/**
 * Retourne "YYYY-MM-DD" dans le fuseau Europe/Paris pour un input type="date".
 */
export function toDateInputValue(isoDate?: string): string {
  const d = isoDate ? new Date(isoDate) : new Date();
  if (Number.isNaN(d.getTime())) return toDateInputValue();
  const parts = monthPartsFormatter.formatToParts(d);
  const year = parts.find((p) => p.type === "year")?.value ?? "2026";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  const day = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${year}-${month}-${day}`;
}

export function shiftMonth(monthKey: string, delta: number): string {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number.parseInt(yStr, 10);
  const month = Number.parseInt(mStr, 10);
  if (Number.isNaN(year) || Number.isNaN(month)) {
    return getCurrentMonthKey();
  }
  const date = new Date(Date.UTC(year, month - 1 + delta, 15));
  const nextYear = date.getUTCFullYear();
  const nextMonth = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${nextYear}-${nextMonth}`;
}

const FRENCH_MONTHS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export function formatMonthLabel(monthKey: string): string {
  const [yStr, mStr] = monthKey.split("-");
  const monthIndex = Number.parseInt(mStr, 10) - 1;
  const label = FRENCH_MONTHS[monthIndex] ?? mStr;
  return `${label} ${yStr}`;
}
