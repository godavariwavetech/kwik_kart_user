// "18:00:00" -> "06:00 PM" (SQL TIME -> display, used by prasadam + performances).
export const fmtTime = (hms) => {
  if (!hms) return "";
  const [h, m] = String(hms).split(":").map(Number);
  const ampm = h >= 12 ? "PM" : "AM";
  const hr = h % 12 || 12;
  return `${String(hr).padStart(2, "0")}:${String(m).padStart(2, "0")} ${ampm}`;
};

// "18:00:00" + "20:00:00" -> "06:00 PM – 08:00 PM". Both ends are optional on a programme,
// so the dash is only drawn when there are two times to put it between — writing the range
// inline as `${fmtTime(a)} – ${fmtTime(b)}` rendered a bare "–" on every untimed row.
export const timeRange = (start, end) =>
  [fmtTime(start), fmtTime(end)].filter(Boolean).join(" – ");

// sub_events_t.start_datetime/end_datetime are DATETIME, which arrive as an ISO string rather
// than the SQL TIME every helper above takes — passing one straight to fmtTime parses the
// year as the hour. Convert once here so there is still only one time formatter.
export const dtTime = (dt) => {
  if (!dt) return "";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return "";
  return fmtTime(`${d.getHours()}:${d.getMinutes()}:00`);
};

// Same contract as timeRange: both ends are optional, so the dash is only drawn between two.
export const dtRange = (start, end) => [dtTime(start), dtTime(end)].filter(Boolean).join(" – ");

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "30 Jul, 06:00 PM" — a DATETIME shown in full, for a deadline or a chosen start. Takes a
// Date or an ISO string, since one caller holds a picker's Date and the other an API string.
export const dtStamp = (dt) => {
  if (!dt) return "";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${dtTime(d)}`;
};

// "20 May 2026" — a date on its own, for the auction boards' date pill that sits beside a
// separate time pill (Figma 2707:16663). `dtStamp` puts both in one string; these are two
// controls, so the date must be able to stand alone.
export const dtDate = (dt) => {
  if (!dt) return "";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

// Local YYYY-MM-DD for grouping — matches DateStrip's isoDate. Deliberately local, not
// toISOString(), which shifts an evening sub-event onto the next day in IST.
export const dtDay = (dt) => {
  if (!dt) return "";
  const d = new Date(dt);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

// Minutes from now until today's `hms` (SQL TIME); negative once it has passed. Drives the
// dashboard's "In 25 mins" countdown pill — null when there's no time to count down to.
export const minsUntil = (hms) => {
  if (!hms) return null;
  const [h, m] = String(hms).split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const now = new Date();
  return h * 60 + m - (now.getHours() * 60 + now.getMinutes());
};

// fmtTime shifted by `mins` minutes (performance timeline derives reporting/sound-check).
export const shiftTime = (hms, mins) => {
  if (!hms) return "";
  const [h, m] = String(hms).split(":").map(Number);
  const total = (h * 60 + m + mins + 1440) % 1440;
  return fmtTime(`${Math.floor(total / 60)}:${total % 60}:00`);
};
