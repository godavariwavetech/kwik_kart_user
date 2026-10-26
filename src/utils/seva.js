import { format } from "date-fns";
import { t } from "../i18n";

const DOW = ["", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

// A recurring seva has no single date — showing its start_date made a daily pooja read as
// though it happened once, last January. Say when it actually runs instead, and name the
// recurrence type (Daily/Weekly/Monthly) so a devotee browsing "All" can tell a recurring
// pooja apart from a one-time one without opening it.
export function recurrenceLabel(s) {
  if (s.seva_type !== 2) {
    return s.start_date ? format(new Date(`${s.start_date}T00:00:00`), "dd MMM yyyy") : null;
  }
  if (s.recurrence_type === 1) return t("poojas.daily");
  const days = String(s.recurrence_days || "")
    .split(",")
    .map((d) => parseInt(d, 10))
    .filter((n) => !isNaN(n));
  if (!days.length) return null;
  if (s.recurrence_type === 2) {
    return t("poojas.weeklyOn", { days: days.map((d) => DOW[d] || d).join(", ") });
  }
  return t("poojas.monthlyOn", { days: days.join(", ") });
}

export const isRecurring = (s) => s.seva_type === 2;
