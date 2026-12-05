const MINUTES_PER_DAY = 1440;
const MS_PER_MINUTE = 60000;
const MAX_DATE_MS = 8640000000000000;

export function parseDeviceTime(timestamp) {
  if (typeof timestamp !== "string") return null;
  const parts = /T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/.exec(timestamp);
  if (!parts) return null;

  const [, hours, minutes, seconds, zone] = parts;
  if (Number(hours) > 23 || Number(minutes) > 59 || Number(seconds) > 59) return null;
  let offset = 0;
  if (zone !== "Z") {
    const zoneHours = Number(zone.slice(1, 3));
    const zoneMinutes = Number(zone.slice(4));
    if (zoneHours > 23 || zoneMinutes > 59) return null;
    offset = (zoneHours * 60 + zoneMinutes) * (zone[0] === "-" ? -1 : 1);
  }

  return { text: hours + ":" + minutes, seconds: Number(seconds), offset };
}

export function readHit(value) {
  if (typeof value !== "string" || value.length > 96) return null;
  try {
    const hit = JSON.parse(value);
    if (!hit || !Number.isInteger(hit.corner) || hit.corner < 0 || hit.corner > 3
      || !Number.isSafeInteger(hit.at) || hit.at < 0 || hit.at > MAX_DATE_MS) return null;
    return { corner: hit.corner, at: hit.at };
  } catch {
    return null;
  }
}

export function hitTimeText(hit, offset) {
  if (!hit || offset === null) return null;
  const minutes = Math.floor(hit.at / MS_PER_MINUTE) + offset;
  const time = (minutes % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  return String(Math.floor(time / 60)).padStart(2, "0") + ":" + String(time % 60).padStart(2, "0");
}
