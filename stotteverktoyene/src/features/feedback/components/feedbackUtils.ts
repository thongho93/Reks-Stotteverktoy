import * as React from "react";
import { darken, lighten, useTheme } from "@mui/material/styles";

/** Aksentfargen på innspillssiden (samme lilla som «Innspill»-fanen). */
/**
 * Blir sann første gang elementet er innenfor `margin` fra synsfeltet, og forblir sann. Brukes til
 * å vente med å hente data for kort som er langt nede i lista. Uten IntersectionObserver
 * (eldre nettlesere, enkelte testmiljøer) regnes alle som synlige.
 */
export function useNearViewport(margin = "600px"): [React.RefObject<HTMLElement | null>, boolean] {
  const ref = React.useRef<HTMLElement | null>(null);
  const [near, setNear] = React.useState(() => typeof IntersectionObserver === "undefined");

  React.useEffect(() => {
    if (near) return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: margin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [near, margin]);

  return [ref, near];
}

export const FEEDBACK_ACCENT = "#8F3BC9";

/**
 * Logger en mislykket innspillshandling og gir feilkoden fra Firebase (f.eks.
 * «permission-denied»), slik at «Kunne ikke sende» ikke skjuler årsaken. Koden tas også
 * med i meldingen til brukeren, siden den ikke avslører noe sensitivt.
 */
export function describeFeedbackError(context: string, err: unknown): string {
  console.error(`[innspill] ${context}:`, err);
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && code ? ` (${code})` : "";
}

/**
 * Ser teksten ut til å inneholde et norsk fødsels- eller d-nummer (11 siffer)? Innspill er
 * synlige for alle i appen, så brukeren advares før et personnummer sendes. Dagen kan være
 * 1–31 (eller 41–71 for d-nummer), og måneden 1–12 (eller +40/+80 for h-nummer og testnummer).
 */
export function looksLikePersonalNumber(text: string): boolean {
  for (const m of text.matchAll(/(?<!\d)(\d{2})(\d{2})(\d{2})[ -]?(\d{5})(?!\d)/g)) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const dayOk = (day >= 1 && day <= 31) || (day >= 41 && day <= 71);
    const monthOk = (month >= 1 && month <= 12) || (month >= 41 && month <= 52) || (month >= 81 && month <= 92);
    if (dayOk && monthOk) return true;
  }
  return false;
}

export function formatDateTime(ms: number): string {
  if (!ms) return "";
  return new Date(ms).toLocaleString("nb-NO", { dateStyle: "short", timeStyle: "short" });
}

export function formatDate(ms: number): string {
  if (!ms) return "";
  return new Date(ms).toLocaleDateString("nb-NO", { dateStyle: "short" });
}

/** Lesbar tekstfarge for en farge som også brukes som bakgrunn/prikk. */
export function useReadableColor() {
  const theme = useTheme();
  return React.useCallback(
    (color: string) => (theme.palette.mode === "dark" ? lighten(color, 0.35) : darken(color, 0.4)),
    [theme.palette.mode]
  );
}
