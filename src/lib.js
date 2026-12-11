import { locales } from "./i18n.js";
export function load(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
}
export function persist(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
export function kgDate(at = Date.now()) {
  return new Date(at + 6 * 3600000).toISOString().slice(0, 10);
}
export function kgInput(at) {
  return new Date(at + 6 * 3600000).toISOString().slice(0, 16);
}
export function fromKgInput(value) {
  return new Date(value + ":00+06:00").toISOString();
}
export function plusDays(value, days) {
  const at = Date.parse(value + "T12:00:00Z");
  return Number.isFinite(at)
    ? new Date(at + days * 86400000).toISOString().slice(0, 10)
    : "";
}
export function formatDate(value, lang, options = {}) {
  // Some WebKit versions do not ship Kyrgyz date locales.
  if (lang === "ky") {
    const at = new Date(new Date(value).getTime() + 6 * 3600000);
    const months = [
      "январь",
      "февраль",
      "март",
      "апрель",
      "май",
      "июнь",
      "июль",
      "август",
      "сентябрь",
      "октябрь",
      "ноябрь",
      "декабрь",
    ];
    const month = months[at.getUTCMonth()];
    const day =
      Object.hasOwn(options, "day") && options.day === undefined
        ? ""
        : `${at.getUTCDate()} `;
    return `${day}${month}${options.year ? ` ${at.getUTCFullYear()}` : ""}`;
  }
  return new Intl.DateTimeFormat(locales[lang], {
    day: "numeric",
    month: "long",
    timeZone: "Asia/Bishkek",
    ...options,
  }).format(new Date(value));
}
export function formatTime(value, lang) {
  return new Intl.DateTimeFormat(locales[lang], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Bishkek",
  }).format(new Date(value));
}
export function money(value, currency, lang) {
  const amount = currency === "USD" ? value / 87.5 : value;
  return `${new Intl.NumberFormat(lang === "ky" ? "ru-RU" : locales[lang], { maximumFractionDigits: currency === "USD" ? 2 : 0 }).format(amount)} ${currency === "USD" ? "$" : lang === "en" ? "KGS" : "сом"}`;
}
export function dayCount(n, lang) {
  if (lang === "ky") return `${n} күн`;
  if (lang === "en") return `${n} ${n === 1 ? "day" : "days"}`;
  return `${n} ${n % 100 >= 11 && n % 100 <= 14 ? "дней" : n % 10 === 1 ? "день" : n % 10 >= 2 && n % 10 <= 4 ? "дня" : "дней"}`;
}
export async function api(path, method = "GET", data, signal) {
  const response = await fetch("/api" + path, {
    method,
    credentials: "same-origin",
    headers:
      method === "GET"
        ? {}
        : { "Content-Type": "application/json", "X-JolGo-Client": "web" },
    body: data === undefined ? undefined : JSON.stringify(data),
    signal: signal || AbortSignal.timeout(7000),
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "SERVER_ERROR");
    error.code = result.error;
    throw error;
  }
  return result;
}
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("unavailable"));
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          timestamp: p.timestamp,
        }),
      reject,
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    );
  });
}
export function downloadFile(
  filename,
  text,
  type = "text/plain;charset=utf-8",
) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(new Blob([text], { type }));
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export { offlineStatus, saveOffline, removeOffline } from "./offline.js";
