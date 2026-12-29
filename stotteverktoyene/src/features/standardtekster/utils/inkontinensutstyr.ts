import type { PreparatRow } from "../types";

// Brukes i standardteksten når to eller flere av preparatene er inkontinensutstyr.
export const INKONTINENSUTSTYR = "inkontinensutstyr";

// Produktkatalogen har ingen kategorier, så varene kjennes igjen på navnet. Reglene går på
// merke og varetype, slik at nye varer fra de samme merkene fanges opp av seg selv.
//
// Regnes med: det som samler opp eller stopper urin og avføring (bleier, innlegg, bukser,
// underlag, uridom, urinposer), og det som holder det på plass (fikseringstruser, poseholdere).
// Regnes ikke med: katetre, stomiutstyr, hudpleie, prøvetaking, babybleier og menstruasjonsbind.
const REGLER: ReadonlyArray<{ med: RegExp; uten?: RegExp }> = [
  {
    med: /^tena\b/i,
    uten: /\b(barrier|body|cellduk|sjampo|skin|smekke|u-test|vaskekrem|wash|wet|zinc|zink)\b/i,
  },
  { med: /^attends\b/i, uten: /\b(barrier|hydrogel|prof care|skin|smekke|wash)\b/i },
  { med: /^(abena|abri)[ -](fix|flex|form|leaf|let|light|man|pants|san|slip|soft|wing)\b/i },
  { med: /^molicare\b/i, uten: /\bskin\b/i },
  { med: /^(absorin|depend|drynites|molimed)\b/i },
  { med: /^kylie super\b/i },
  { med: /^comfort (truse|bokser)\b/i },
  { med: /\b(maxibleie|innleggsbleie|stellekladd)\b/i },
  // Stopper lekkasje
  { med: /^efemia\b|\bkontinensbue\b|\banalpropp\b/i },
  // Uridom, urinposer og det som fester dem
  { med: /\b(uridom|urido|urid|uridrop)\b/i },
  { med: /\b(urinp\b|urinpose|urinoppsaml|benpose|knepose)/i, uten: /\bbarn\b/i },
  { med: /^rusch nattpose\b/i },
  { med: /^(conveen|moveen)\b/i, uten: /\beasi/i },
  { med: /^(comfisleeve|fixette|leggyfix)\b/i },
];

export function erInkontinensutstyr(navn: string | null | undefined): boolean {
  const s = (navn ?? "").trim();
  return Boolean(s) && REGLER.some(({ med, uten }) => med.test(s) && !uten?.test(s));
}

export type TekstPreparat = {
  text: string;
  // Radene navnet står for. Flere enn én når inkontinensutstyr er slått sammen.
  rowIds: number[];
};

// Navnene slik de skal stå i teksten. To eller flere inkontinensvarer blir til ett felles navn
// på plassen til den første. Andre preparater beholder navnet sitt.
//
// `behold` brukes for tekster med både PREPARAT1 og PREPARAT2. Der er de to ulike roller
// («PREPARAT1 er utsolgt, vi kan tilby PREPARAT2»), og begge navnene må stå.
export function samleInkontinensutstyr(
  rows: PreparatRow[],
  { behold = false }: { behold?: boolean } = {},
): TekstPreparat[] {
  const picked = rows.filter((r) => r.picked);
  const gruppe = behold ? [] : picked.filter((r) => r.inkontinensutstyr);
  if (gruppe.length < 2) return picked.map((r) => ({ text: r.picked as string, rowIds: [r.id] }));

  const felles: TekstPreparat = {
    text: gruppe.find((r) => r.gruppenavn)?.gruppenavn ?? INKONTINENSUTSTYR,
    rowIds: gruppe.map((r) => r.id),
  };
  return picked.flatMap((r) => {
    if (r === gruppe[0]) return [felles];
    return r.inkontinensutstyr ? [] : [{ text: r.picked as string, rowIds: [r.id] }];
  });
}

const FORKORTELSE_FORAN_RE = /(^|\s)(f\.eks|bl\.a|ca|dvs|ekskl|evt|inkl|jf|nr)\.\s*$/i;

// «inkontinensutstyr» og andre navn skrevet med små bokstaver får stor forbokstav når de innleder
// en setning. Navn som «iD» røres ikke.
export function storForbokstavIStarten(navn: string, tekstForan: string): string {
  if (!/^[a-zæøå]{2}/.test(navn)) return navn;
  const foran = tekstForan.replace(/(\[\[|\{\{)\s*$/, "");
  const starter = /(^|[\n.!?])\s*$/.test(foran) && !FORKORTELSE_FORAN_RE.test(foran);
  return starter ? navn.charAt(0).toUpperCase() + navn.slice(1) : navn;
}
