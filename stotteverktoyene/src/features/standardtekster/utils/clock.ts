// Svarfristen (KLOKKESLETT_DAG): valgene, det tidsavhengige forslaget og hvordan den skrives.
// Brukes både i Standardtekster og i AI-prompten i Lagerbeholdning.
import type { ClockDay } from "../components/ClockTokenInput";

export const CLOCK_TALL_OPTIONS = ["11:00", "12:00", "13:00", "14:00", "15:00"] as const;
// Fraseverdi (ikke et klokkeslett): rendres som "i løpet av dagen" og fjerner
// «(innen) klokken» rett foran tokenet, slik at setningen leser naturlig.
export const DURING_DAY_VALUE = "during-day";
const DURING_DAY_LABEL = "i løpet av dagen";

export function formatClockTallValue(time: string, day: ClockDay): string {
  const trimmedTime = (time ?? "").trim();
  if (!trimmedTime) return "";

  // Fraseverdi ("i løpet av dagen") er ikke et klokkeslett og har ingen dag-del.
  if (trimmedTime === DURING_DAY_VALUE) return DURING_DAY_LABEL;

  const match = trimmedTime.match(/^(\d{1,2}):(\d{2})$/);
  const displayTime =
    match && match[2] === "00" ? String(Number(match[1])) : trimmedTime;

  if (day === "sunday") return `${displayTime} på søndag`;
  return `${displayTime} ${day === "tomorrow" ? "i morgen" : "i dag"}`;
}

export function getAutomaticClockTallDay(time: string, now = new Date()): ClockDay {
  const trimmedTime = (time ?? "").trim();
  const match = trimmedTime.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return "today";

  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return "today";

  const selectedMinutes = hours * 60 + minutes;
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  return selectedMinutes > currentMinutes ? "today" : "tomorrow";
}

// Tidsavhengig standardvalg for klokkeslett-tokenet: før kl. 11 foreslås kl. 11,
// fra kl. 11 til 13 foreslås kl. 14, og etter kl. 13 foreslås "i løpet av dagen".
// Nullstilles naturlig etter midnatt siden det beregnes ut fra nåværende time.
export function getAutomaticClockTallTime(now = new Date()): string {
  const hour = now.getHours();
  if (hour < 11) return "11:00";
  if (hour < 13) return "14:00";
  return DURING_DAY_VALUE;
}
