// Hjelpefunksjoner for doseenhet i OMEQ-beregningen.

// Injeksjoner og infusjoner (parenteral). Her skriver brukeren inn doseringen legen har
// angitt direkte (i µg eller mg), ikke antall enheter.
export const isParenteralForm = (form?: string | null): boolean =>
  /injeks|infus/i.test(String(form ?? ""));

// Dråper (Dropizol, Oramorph). Her skriver brukeren antall dråper per døgn.
export const isDropForm = (form?: string | null): boolean => /dråpe/i.test(String(form ?? ""));

// Enheten for doseringen på parenterale preparater følger styrken:
// står styrken i µg/mcg (f.eks. Fentanyl 50 µg/ml) skrives dosen i µg, ellers i mg.
export const parenteralDoseUnit = (strength?: { unit: string } | null): "mg" | "µg" => {
  const unit = String(strength?.unit ?? "").trim().toLowerCase();
  if (unit.includes("mg")) return "mg";
  return unit.includes("µg") || unit.includes("ug") || unit.includes("mcg") ? "µg" : "mg";
};

// Døgndose kan skrives på flere måter:
//   «8»          et tall (komma eller punktum som desimaltegn)
//   «1/2», «½»   brøk («1½» = 1,5)
//   «2x4»        produkt: 2 tbl × 4 ganger daglig (x, × og * som gangetegn)
//   «1-0-1»      doseringsskjema: summen av tre eller flere ledd (morgen, middag, kveld)
//   «1+1»        sum av to eller flere ledd
const TALL = String.raw`(?:\d+\.?\d*|\.\d+)`;
const ENKEL = new RegExp(`^${TALL}$`);
const BROK = new RegExp(`^(${TALL})/(${TALL})$`);

const enkelVerdi = (part: string): number | null => {
  if (ENKEL.test(part)) return Number(part);
  const m = part.match(BROK);
  if (!m) return null;
  const nevner = Number(m[2]);
  return nevner > 0 ? Number(m[1]) / nevner : null;
};

// Brøktegn og «1½» gjøres om til desimaltall før tolkning.
const normaliserDose = (raw: string): string =>
  String(raw ?? "")
    .replace(/\s+/g, "")
    .replace(/,/g, ".")
    .replace(/(\d)([½¼¾])/g, (_, d: string, b: string) => `${Number(d) + ({ "½": 0.5, "¼": 0.25, "¾": 0.75 } as Record<string, number>)[b]}`)
    .replace(/½/g, "0.5")
    .replace(/¼/g, "0.25")
    .replace(/¾/g, "0.75");

export const parseDoseInput = (raw: string): number | null => {
  const text = normaliserDose(raw);
  if (!text) return null;

  let value: number | null = null;

  if (/[x×*]/i.test(text)) {
    const parts = text.split(/[x×*]/i).map(enkelVerdi);
    if (parts.length >= 2 && parts.every((p) => p != null)) {
      value = (parts as number[]).reduce((acc, p) => acc * p, 1);
    }
  } else if (text.includes("-") && !text.includes("+")) {
    // To ledd med bindestrek («1-2») kan være et intervall, ikke et doseringsskjema.
    const parts = text.split("-").map(enkelVerdi);
    if (parts.length >= 3 && parts.every((p) => p != null)) {
      value = (parts as number[]).reduce((acc, p) => acc + p, 0);
    }
  } else if (text.includes("+") && !text.includes("-")) {
    const parts = text.split("+").map(enkelVerdi);
    if (parts.length >= 2 && parts.every((p) => p != null)) {
      value = (parts as number[]).reduce((acc, p) => acc + p, 0);
    }
  } else if (!/[+-]/.test(text)) {
    value = enkelVerdi(text);
  }

  if (value == null || !Number.isFinite(value)) return null;

  // Unngå flyttallsstøy som 0,1 × 3 = 0,30000000000000004
  return Math.round(value * 1e6) / 1e6;
};

// Er dosen skrevet som et uttrykk (2x4, 1-0-1, 1+1, 1/2) og ikke bare et tall?
export const isDoseProduct = (raw: string): boolean => {
  const kompakt = String(raw ?? "").replace(/\s+/g, "").replace(/,/g, ".");
  return kompakt !== "" && !ENKEL.test(kompakt) && parseDoseInput(raw) != null;
};
