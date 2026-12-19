// Husker innlimt uttakshistorikk og doser mens fanen er åpen, slik at du ikke mister dem
// når du går til Standardtekster med «Svar» og tilbake igjen, eller laster siden på nytt.
//
// Personvern: uttakshistorikk er helsenær, så den ligger KUN i sessionStorage. Det er lokalt i
// denne nettleserfanen, forsvinner når fanen lukkes, og sendes aldri til serveren eller logges.
// Den tømmes også av «Nullstill alt» / Escape, og etter 30 minutter uten endringer.

const NOKKEL = "lagerbeholdning:okt";
const MAKS_ALDER_MS = 30 * 60 * 1000;

export type OktData = Record<string, unknown>;

export const hentOkt = (): OktData | null => {
  try {
    const raa = sessionStorage.getItem(NOKKEL);
    if (!raa) return null;
    const { lagret, data } = JSON.parse(raa) as { lagret?: unknown; data?: unknown };
    if (typeof lagret !== "number" || Date.now() - lagret > MAKS_ALDER_MS) {
      sessionStorage.removeItem(NOKKEL);
      return null;
    }
    return data && typeof data === "object" && !Array.isArray(data) ? (data as OktData) : null;
  } catch {
    return null;
  }
};

export const lagreOkt = (data: OktData): void => {
  try {
    sessionStorage.setItem(NOKKEL, JSON.stringify({ lagret: Date.now(), data }));
  } catch {
    // Lagring er en bekvemmelighet. Siden virker uten.
  }
};

export const tomOkt = (): void => {
  try {
    sessionStorage.removeItem(NOKKEL);
  } catch {
    // ignore
  }
};

/** Leser et objekt (nøkkel → verdi) fra lagret data, eller et tomt objekt hvis formen er feil. */
export const recordAv = <T,>(verdi: unknown): Record<string, T> =>
  verdi && typeof verdi === "object" && !Array.isArray(verdi) ? (verdi as Record<string, T>) : {};
