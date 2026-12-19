// Husker preparater, doser og vedtak mens fanen er åpen, så du ikke mister dem om du går til en annen
// side og tilbake. Lagres bare i denne fanen (sessionStorage), i opptil 30 minutter, og aldri
// i localStorage eller på server. Det er kun preparatnavn, doser og vedtakstall, ingen personopplysninger.

const NOKKEL = "omeq:okt";
const MAKS_ALDER_MS = 30 * 60 * 1000;

export interface LagretRad {
  medicationText: string;
  doseText: string;
  confirmedHighDose?: boolean;
  doseExpression?: string;
}

export interface LagretOkt {
  rows: LagretRad[];
  vedtakOmeq: string;
  erFastlege: boolean;
}

const tekst = (v: unknown) => (typeof v === "string" ? v : "");

export const hentOkt = (): LagretOkt | null => {
  try {
    const raw = sessionStorage.getItem(NOKKEL);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || typeof data.lagret !== "number" || Date.now() - data.lagret > MAKS_ALDER_MS) {
      sessionStorage.removeItem(NOKKEL);
      return null;
    }
    const rows: LagretRad[] = (Array.isArray(data.rows) ? (data.rows as Array<Record<string, unknown>>) : []).map((r) => ({
      medicationText: tekst(r?.medicationText),
      doseText: tekst(r?.doseText),
      confirmedHighDose: r?.confirmedHighDose === true,
      doseExpression: r?.doseExpression ? tekst(r.doseExpression) : undefined,
    }));
    if (rows.length === 0) return null;
    return { rows, vedtakOmeq: tekst(data.vedtakOmeq), erFastlege: data.erFastlege === true };
  } catch {
    return null;
  }
};

export const lagreOkt = (okt: LagretOkt) => {
  try {
    const harInnhold = okt.rows.some((r) => r.medicationText.trim() || r.doseText.trim()) || okt.vedtakOmeq.trim();
    if (!harInnhold) {
      sessionStorage.removeItem(NOKKEL);
      return;
    }
    sessionStorage.setItem(NOKKEL, JSON.stringify({ ...okt, lagret: Date.now() }));
  } catch {
    // sessionStorage kan være utilgjengelig (privat modus e.l.)
  }
};

export const tomOkt = () => {
  try {
    sessionStorage.removeItem(NOKKEL);
  } catch {
    // ignore
  }
};
