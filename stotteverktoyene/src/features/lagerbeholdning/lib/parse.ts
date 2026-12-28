// Parser for innlimt uttakshistorikk.
//
// To formater støttes:
//
//  1) Tab-/mellomromseparert (eldre):
//     "489 d. 17.02.2025 169052 Pinex brusetab 500 mg 20 STK\t5\t100 STK"
//      └ dager  └ dato     └ varenr └ varenavn + pakningsstørrelse    └ pakker └ mengde
//
//  2) Tankestrek-separert (slik kundeuttak limes inn fra FarmaPro/Eik):
//     "87 d. / 27.03.2026 — 22293 — Norvasc tab 5 mg — 100 ENPAC — 1 — 100 ENPAC"
//      └ dager / dato       └ varenr └ varenavn         └ pakn.str └ pakker └ mengde
//
// Feltene tolkes slik:
//   dager   = "antall dager hentet sist" (informativt – perioden uttaket dekker)
//   dato    = dato hentet (dd.mm.yyyy)
//   varenr  = 5–7 sifret varenummer
//   mengde  = totalt antall enheter hentet på dette uttaket (brukes i beregningen)

export interface ParsedUttak {
  dager: number | null;
  dato: Date | null;
  datoText: string;
  varenr: string | null;
  varenavn: string;
  pakningsstorrelse: number | null;
  antallPakker: number | null;
  mengde: number | null;
  enhet: string;
  annullert: boolean;
  raw: string;
  // Settes når uttaket er slått sammen med en gruppe av annen styrke: mengden
  // ganges med faktoren (styrke ÷ målgruppas styrke) i beregningen. Mangler = 1.
  omregningsfaktor?: number;
  // Stabil id (dato, varenr, navn, mengde + løpenummer) som settes av siden, brukt til å
  // ta enkeltuttak ut av beregningen. Følger med når uttaket kopieres ved sammenslåing.
  id?: string;
}

const DATE_RE = /(\d{1,2})\.(\d{1,2})\.(\d{2,4})/;

// Varenummer (Farmalogg) har 3–7 siffer. De fleste har 6 eller 5, men rundt tusen eldre
// preparater har 3–4 siffer (f.eks. 3750 = Enalapril Comp ratiopharm tab 100).
// Navnet slik det står i uttakslisten kan ha varenummeret foran og pakningen bakerst
// («3750 Enalapril Comp … 100 ENPAC»). Brukes når preparatet ikke finnes i katalogen og navnet
// fra listen sendes videre som det er, f.eks. til Standardtekster.
export const rensVarenavn = (navn: string, varenr?: string | null): string => {
  let rent = navn.replace(/\s+/g, " ").trim();
  const vnr = (varenr ?? "").trim();
  if (vnr && rent.startsWith(`${vnr} `)) rent = rent.slice(vnr.length).trim();
  rent = rent.replace(/\s+\d+\s*(?:STK|ENPAC|TBL|KAPS|DOSER?)\.?\s*$/i, "").trim();
  return rent || navn.trim();
};

export const erVarenr = (tekst: string): boolean => /^\d{3,7}$/.test(tekst.trim());

const parseDato = (text: string): Date | null => {
  const m = text.match(DATE_RE);
  if (!m) return null;

  const dd = Number(m[1]);
  const mm = Number(m[2]);
  let yyyy = Number(m[3]);
  if (yyyy < 100) yyyy += 2000;

  if (!dd || !mm || dd > 31 || mm > 12) return null;

  const d = new Date(yyyy, mm - 1, dd);
  return Number.isNaN(d.getTime()) ? null : d;
};

// Tall + (valgfri) enhet fra et felt, f.eks. "100 ENPAC" → { num: 100, enhet: "ENPAC" }.
const parseNumUnit = (text: string): { num: number | null; enhet: string } => {
  const m = text.match(/([\d.,]+)\s*([A-Za-zØÆÅøæå%]+)?/);
  if (!m) return { num: null, enhet: "" };
  const num = Number(m[1].replace(",", "."));
  return { num: Number.isFinite(num) ? num : null, enhet: m[2] ?? "" };
};

// Format 2: feltene er separert med tankestrek (— eller –). Returnerer null hvis
// linja ikke ser ut som dette formatet, slik at vi kan falle tilbake på format 1.
const parseDelimitedLine = (
  cleaned: string,
  annullert: boolean,
  raw: string,
): ParsedUttak | null => {
  if (!/[—–]/.test(cleaned)) return null;

  const fields = cleaned
    .split(/\s*[—–]\s*/)
    .map((f) => f.trim())
    .filter((f) => f.length > 0);
  const last = fields.length - 1;

  // Halen må være: … <antall pakker (heltall)> <mengde (tall + enhet)>.
  if (fields.length < 5 || !/^\d+$/.test(fields[last - 1]) || !/\d/.test(fields[last])) {
    return null;
  }

  const { num: mengde, enhet } = parseNumUnit(fields[last]);
  if (mengde == null) return null;
  const antallPakker = Number(fields[last - 1]);

  // Feltet før «antall pakker» er pakningsstørrelse hvis det starter med et tall
  // (f.eks. "100 ENPAC"). Ellers finnes ikke kolonnen og navnet går helt fram dit.
  let nameEnd = last - 1;
  let pakningsstorrelse: number | null = null;
  if (/^\d/.test(fields[last - 2])) {
    pakningsstorrelse = parseNumUnit(fields[last - 2]).num;
    nameEnd = last - 2;
  }

  const varenrIdx = fields.findIndex((f, i) => i > 0 && erVarenr(f));
  const varenr = varenrIdx >= 0 ? fields[varenrIdx] : null;
  const nameStart = varenrIdx >= 0 ? varenrIdx + 1 : 1;
  const varenavn = fields.slice(nameStart, nameEnd).join(" ").trim();
  if (!varenavn) return null;

  const dagerMatch = fields[0].match(/(\d+)\s*d\.?\b/i);
  const dager = dagerMatch ? Number(dagerMatch[1]) : null;
  const datoMatch = fields[0].match(DATE_RE);
  const dato = parseDato(fields[0]);
  const datoText = datoMatch ? datoMatch[0] : "";

  return {
    dager,
    dato,
    datoText,
    varenr,
    varenavn,
    pakningsstorrelse,
    antallPakker,
    mengde,
    enhet,
    annullert,
    raw,
  };
};

export const parseUttakLine = (line: string): ParsedUttak | null => {
  const raw = line;
  const normalized = line.replace(/\t/g, " ").replace(/\s+/g, " ").trim();
  if (!normalized) return null;

  // Et uttak merket "Annullert" skal ikke telle i beregningen. Fjern ordet før
  // feltene tolkes, men behold flagget.
  const annullert = /\bannullert\b/i.test(normalized);
  const cleaned = normalized.replace(/\bannullert\b/gi, " ").replace(/\s+/g, " ").trim();

  // Prøv tankestrek-formatet først – det gir reneste varenavn. Faller tilbake på
  // posisjonsparsing under hvis linja ikke matcher.
  const delimited = parseDelimitedLine(cleaned, annullert, raw);
  if (delimited) return delimited;

  // "489 d." → 489
  const dagerMatch = cleaned.match(/^(\d+)\s*d\.?\b/i);
  const dager = dagerMatch ? Number(dagerMatch[1]) : null;

  const datoMatch = cleaned.match(DATE_RE);
  const dato = parseDato(cleaned);
  const datoText = datoMatch ? datoMatch[0] : "";

  // Varenummeret står rett etter datoen og har 3–7 siffer. Finnes det ikke der, brukes første
  // 5–7 sifrede tall senere på linja (som før), så vi ikke tar styrker som «500» for varenr.
  const afterDate = datoMatch
    ? cleaned.slice((datoMatch.index ?? 0) + datoMatch[0].length)
    : cleaned;
  const varenrMatch = afterDate.match(/^\s*(\d{3,7})(?=\s)/) ?? afterDate.match(/\b(\d{5,7})\b/);
  const varenr = varenrMatch ? varenrMatch[1] : null;

  // Resten etter varenummeret: varenavn + pakningsstørrelse + antall pakker + mengde.
  const tail = varenrMatch
    ? afterDate.slice((varenrMatch.index ?? 0) + varenrMatch[0].length).trim()
    : afterDate.trim();

  // De to siste tallene er: <antall pakker> <mengde> [enhet]
  const tailMatch = tail.match(/^(.*?)\s+(\d+)\s+([\d.,]+)\s*([A-Za-zØÆÅøæå%]+)?\s*$/);

  let varenavn = tail;
  let pakningsstorrelse: number | null = null;
  let antallPakker: number | null = null;
  let mengde: number | null = null;
  let enhet = "";

  if (tailMatch) {
    varenavn = tailMatch[1].trim();
    antallPakker = Number(tailMatch[2]);
    mengde = Number(tailMatch[3].replace(",", "."));
    enhet = tailMatch[4] ?? "";

    // Pakningsstørrelse = siste "<tall> [enhet]" inne i varenavnet (f.eks. "20 STK").
    const pakMatch = varenavn.match(/(\d+)\s*[A-Za-zØÆÅøæå]*\s*$/);
    if (pakMatch) pakningsstorrelse = Number(pakMatch[1]);
  }

  // Et uttak har alltid en dato. Uten den er det ikke en uttakslinje (f.eks. bare et varenummer).
  if (!datoMatch) return null;

  return {
    dager,
    dato,
    datoText,
    varenr,
    varenavn,
    pakningsstorrelse,
    antallPakker,
    mengde,
    enhet,
    annullert,
    raw,
  };
};

// En ny uttaks-record starter på en "N d."-linje (f.eks. "489 d." eller "10 d.").
const isRecordStart = (line: string): boolean => /^\s*\d+\s*d\.?(?=$|\s)/i.test(line);

// Deler innlimt tekst i én streng per uttak («N d.»-markør), eller per linje uten markører.
const byggRecords = (input: string): string[] => {
  const lines = input
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // Bygg records. Feltene kan stå på samme linje (tab/space-separert) ELLER
  // fordelt over flere linjer – begge deler samles til én record per "N d."-markør.
  const records: string[] = [];
  let current: string[] | null = null;

  for (const line of lines) {
    if (isRecordStart(line)) {
      if (current) records.push(current.join(" "));
      current = [line];
    } else if (current) {
      current.push(line);
    }
    // Linjer før første "N d."-markør ignoreres.
  }
  if (current) records.push(current.join(" "));

  // Fant vi ingen markører? Tolk hver linje som sin egen record.
  return records.length > 0 ? records : lines;
};

/**
 * Ser innlimt tekst ut som uttakshistorikk fra Reks? Minst én linje må ha både dato og mengde.
 * Et enkelt varenummer, eller annen tekst, godtas ikke.
 */
export const erUttakshistorikk = (tekst: string): boolean =>
  parseUttakInput(tekst).some((u) => u.dato != null && u.mengde != null);

export const parseUttakInput = (input: string): ParsedUttak[] =>
  byggRecords(input)
    .map(parseUttakLine)
    .filter((u): u is ParsedUttak => u !== null);

/** Uttak (som starter på «N d.») som ikke kunne tolkes og dermed ikke er med i beregningen. */
export const finnAvvisteUttak = (input: string): string[] =>
  byggRecords(input).filter((r) => parseUttakLine(r) === null);

/** Samme tekst uansett linjeskift og mellomrom, så innlimt og kopiert historikk kan sammenlignes. */
export const normaliserLinjer = (tekst: string): string =>
  tekst
    .split(/\r\n?|\n/)
    .map((linje) => linje.trim())
    .filter(Boolean)
    .join("\n");

/** Kort tall som kjenner igjen en historikk uten at selve teksten må huskes (FNV-1a). */
export const fingeravtrykk = (tekst: string): string => {
  let h = 0x811c9dc5;
  const s = normaliserLinjer(tekst);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${s.length}-${h >>> 0}`;
};
