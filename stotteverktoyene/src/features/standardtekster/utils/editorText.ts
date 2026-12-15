// Rene hjelpefunksjoner for tekstfeltet når en standardtekst redigeres: spesialtegn,
// autoerstatning mens man skriver, rensing av innlimt tekst og sjekk av innsettingsfelt.
// Ingen DOM- eller React-avhengigheter, så de kan testes alene.

import { isReservedBraceToken } from "./preparat";

// ---------------------------------------------------------------------------------------
// Spesialtegn
// ---------------------------------------------------------------------------------------

export type SpecialChar = { char: string; name: string };
export type SpecialCharGroup = { title: string; chars: SpecialChar[] };

/** Hardt mellomrom: hindrer linjeskift mellom for eksempel «10» og «mg». */
export const NBSP = "\u00A0";

export const SPECIAL_CHAR_GROUPS: SpecialCharGroup[] = [
  {
    title: "Tegnsetting",
    chars: [
      { char: "«", name: "Venstre anførselstegn" },
      { char: "»", name: "Høyre anførselstegn" },
      { char: "–", name: "Tankestrek" },
      { char: "—", name: "Lang tankestrek" },
      { char: "…", name: "Tre prikker" },
      { char: "§", name: "Paragraf" },
      { char: "•", name: "Punkt" },
      { char: "·", name: "Midtstilt prikk" },
      { char: "[", name: "Venstre hakeparentes" },
      { char: "]", name: "Høyre hakeparentes" },
      { char: "{", name: "Venstre krøllparentes" },
      { char: "}", name: "Høyre krøllparentes" },
      { char: NBSP, name: "Hardt mellomrom (hindrer linjeskift, f.eks. mellom «10» og «mg»)" },
    ],
  },
  {
    title: "Tall og enheter",
    chars: [
      { char: "≥", name: "Større enn eller lik" },
      { char: "≤", name: "Mindre enn eller lik" },
      { char: "≈", name: "Omtrent lik" },
      { char: "±", name: "Pluss/minus" },
      { char: "×", name: "Multiplikasjon" },
      { char: "÷", name: "Divisjon" },
      { char: "½", name: "En halv" },
      { char: "¼", name: "En fjerdedel" },
      { char: "¾", name: "Tre fjerdedeler" },
      { char: "°", name: "Grad" },
      { char: "µ", name: "Mikro (µ)" },
      { char: "‰", name: "Promille" },
      { char: "²", name: "Hevet 2" },
      { char: "³", name: "Hevet 3" },
    ],
  },
  {
    title: "Annet",
    chars: [
      { char: "✓", name: "Hake" },
      { char: "→", name: "Pil høyre" },
      { char: "←", name: "Pil venstre" },
      { char: "😊", name: "Smilefjes" },
      { char: "à", name: "a med grav (f.eks. «à» i «3 pakker à 100 stk»)" },
      { char: "é", name: "e med akutt" },
      { char: "ü", name: "u med omlyd" },
      { char: "æ", name: "æ" },
      { char: "ø", name: "ø" },
      { char: "å", name: "å" },
      { char: "Æ", name: "Æ" },
      { char: "Ø", name: "Ø" },
      { char: "Å", name: "Å" },
    ],
  },
];

/** Gjør tegn som er vanskelige å se synlige i hjelpetekster. */
export function describeChar(char: string): string {
  return char === NBSP ? "hardt mellomrom" : char;
}

// ---------------------------------------------------------------------------------------
// Autoerstatning mens man skriver
// ---------------------------------------------------------------------------------------

export type AutoReplaceResult = {
  /** Hele den nye teksten. */
  value: string;
  /** Hvor markøren skal stå etterpå. */
  caret: number;
  /** Starten av området som ble erstattet. */
  start: number;
  /** Det som sto der (inkludert tegnet som ble skrevet). */
  original: string;
  /** Det som står der nå. */
  replacement: string;
};

const OPENING_CONTEXT = /[\s([{\n"«]/;
const FRACTIONS: Record<string, string> = { "1/2": "½", "1/4": "¼", "3/4": "¾" };
const WORD_BOUNDARY_TRIGGER = /^[\s.,;:!?)\]]$/;

function build(value: string, start: number, original: string, replacement: string): AutoReplaceResult {
  const end = start + original.length;
  return {
    value: value.slice(0, start) + replacement + value.slice(end),
    caret: start + replacement.length,
    start,
    original,
    replacement,
  };
}

/**
 * Kalles rett etter at ÉTT tegn (`typed`) er skrevet og markøren står rett etter det
 * (`caret`). Gir en erstatning hvis tegnet fullførte et kjent mønster, ellers null.
 *
 *  ...  → …      --  → –      >=  → ≥      <=  → ≤
 *  "    → « eller »
 *  1/2, 1/4, 3/4 → ½ ¼ ¾ og mikrog → mcg, begge når ordet avsluttes med mellomrom eller tegnsetting
 *  (så «1/20» og «mikrogram» ikke rammes)
 */
export function autoReplaceAtCaret(value: string, caret: number, typed: string): AutoReplaceResult | null {
  if (typed.length !== 1 || caret < 1 || value[caret - 1] !== typed) return null;
  const before = value.slice(0, caret);

  if (typed === "." && before.endsWith("...") && before[caret - 4] !== ".") {
    return build(value, caret - 3, "...", "…");
  }

  if (typed === "-" && before.endsWith("--") && before[caret - 3] !== "-") {
    return build(value, caret - 2, "--", "–");
  }

  if (typed === "=" && before.endsWith(">=")) return build(value, caret - 2, ">=", "≥");
  if (typed === "=" && before.endsWith("<=")) return build(value, caret - 2, "<=", "≤");

  if (typed === '"') {
    const prev = caret >= 2 ? value[caret - 2] : "";
    const opening = caret === 1 || OPENING_CONTEXT.test(prev);
    return build(value, caret - 1, '"', opening ? "«" : "»");
  }

  if (WORD_BOUNDARY_TRIGGER.test(typed)) {
    const word = before.slice(0, -1);
    const frac = word.slice(-3);
    const replacement = FRACTIONS[frac];
    if (replacement) {
      const charBefore = word.length >= 4 ? word[word.length - 4] : "";
      // Ikke midt i datoer, tall eller sammensatte brøker som 11/2 og 1.1/2.
      if (!/[\d/.,]/.test(charBefore)) {
        return build(value, caret - 1 - 3, frac + typed, replacement + typed);
      }
    }
    const m = /(^|[^A-Za-zÆØÅæøåÉéÜü])mikrog$/.exec(word);
    if (m) {
      const start = caret - 1 - "mikrog".length;
      return build(value, start, "mikrog" + typed, "mcg" + typed);
    }
  }

  return null;
}

/** Angrer en autoerstatning når Backspace trykkes rett etter den. Gir null hvis den ikke gjelder. */
export function undoAutoReplace(
  value: string,
  caret: number,
  last: Pick<AutoReplaceResult, "start" | "original" | "replacement"> | null
): { value: string; caret: number } | null {
  if (!last) return null;
  if (caret !== last.start + last.replacement.length) return null;
  if (value.slice(last.start, caret) !== last.replacement) return null;
  return {
    value: value.slice(0, last.start) + last.original + value.slice(caret),
    caret: last.start + last.original.length,
  };
}

// ---------------------------------------------------------------------------------------
// Innlimt tekst
// ---------------------------------------------------------------------------------------

/**
 * Renser tekst som limes inn fra Word, Outlook og nettsider: krøllete anførselstegn blir
 * «», punkttegn blir «- », usynlige tegn og hardt mellomrom forsvinner, og linjeskift
 * samles til \n. Gir samme tekst tilbake hvis ingenting må rettes.
 */
export function cleanPastedText(input: string): string {
  let text = input;
  text = text.replace(/\r\n?/g, "\n");
  text = text.replace(/\u200B|\u200C|\u200D|\u2060|\uFEFF/g, "");
  text = text.replace(/[\u00A0\u202F\u2007]/g, " ");
  text = text.replace(/\t/g, " ");
  text = text.replace(/[\u201C\u201E\u201F]/g, "\u00AB").replace(/\u201D/g, "\u00BB");
  text = text.replace(/^ *[\u2022\u25AA\u25E6\u25CF\u2023\u2043] */gm, "- ");
  text = text.replace(/ +$/gm, "");
  return text;
}

// ---------------------------------------------------------------------------------------
// Sjekk av innsettingsfelt
// ---------------------------------------------------------------------------------------

const KNOWN_TOKEN_BASES = [
  "PREPARAT",
  "VIRKESTOFF",
  "DOSERING",
  "FRITEKST",
  "FORMULERING",
  "KLOKKESLETT_DAG",
  "DATO_MND",
  "DATO",
  "TALL",
  "PAKKE",
  "DEN_DE",
];
const TOKENS_WITH_DIGITS = new Set(["PREPARAT", "DOSERING", "FRITEKST", "FORMULERING", "TALL"]);

function editDistance(a: string, b: string): number {
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

export type TemplateWarning = { id: string; message: string };

function bracketWarning(text: string, open: string, close: string, label: string): TemplateWarning | null {
  let depth = 0;
  let opens = 0;
  let closes = 0;
  let unmatchedClose = false;
  for (let i = 0; i < text.length - 1; i += 1) {
    const pair = text.slice(i, i + 2);
    if (pair === open) {
      depth += 1;
      opens += 1;
      i += 1;
    } else if (pair === close) {
      closes += 1;
      if (depth === 0) unmatchedClose = true;
      else depth -= 1;
      i += 1;
    }
  }
  if (opens === closes && !unmatchedClose) return null;
  return {
    id: `balance-${label}`,
    message: `Ubalansert ${label}: ${opens} «${open}» og ${closes} «${close}». Sjekk at hver parentes har en avslutning.`,
  };
}

/** Finner trolig feilskrevne innsettingsfelt og ubalanserte parenteser. Tom liste = ingenting å melde. */
export function validateTemplate(text: string): TemplateWarning[] {
  const out: TemplateWarning[] = [];
  const seen = new Set<string>();
  const add = (id: string, message: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    out.push({ id, message });
  };

  const braces = bracketWarning(text, "{{", "}}", "{{ }}");
  if (braces) add(braces.id, braces.message);
  const brackets = bracketWarning(text, "[[", "]]", "[[ ]]");
  if (brackets) add(brackets.id, brackets.message);

  if (/\{\{\s*\}\}/.test(text)) add("empty-braces", "Det finnes en tom {{ }}.");
  if (/\[\[\s*\]\]/.test(text)) add("empty-brackets", "Det finnes en tom [[ ]].");

  for (const m of text.matchAll(/\bPREPARAT\s+(\d)\b/g)) {
    add(`space-${m[0]}`, `«${m[0]}» bør skrives «PREPARAT${m[1]}» uten mellomrom.`);
  }

  for (const m of text.matchAll(/\b(preparat|tall|formulering|dosering|fritekst)(\d)\b/gi)) {
    const word = m[0];
    if (word === word.toUpperCase()) continue;
    add(`case-${word}`, `«${word}» fungerer ikke som felt. Skriv det med store bokstaver: ${word.toUpperCase()}.`);
  }

  // Brukes bare på ord som står alene utenfor {{ }}; felt inne i klammer sjekkes under.
  const words = new Set<string>();
  for (const m of text.matchAll(/(?<![A-Za-zÆØÅæøå0-9_])[A-ZÆØÅ][A-ZÆØÅ_]{3,}\d*(?![A-Za-zÆØÅæøå0-9_])/g)) {
    words.add(m[0]);
  }
  for (const word of words) {
    if (isReservedBraceToken(word)) continue;
    const base = word.replace(/\d+$/, "");
    const hasDigits = base !== word;
    if (hasDigits && KNOWN_TOKEN_BASES.includes(base) && !TOKENS_WITH_DIGITS.has(base)) {
      add(`digits-${word}`, `«${word}» finnes ikke. Bruk «${base}» uten tall.`);
      continue;
    }
    if (base.length < 5 || KNOWN_TOKEN_BASES.includes(base)) continue;
    let best: string | null = null;
    let bestDistance = 3;
    for (const known of KNOWN_TOKEN_BASES) {
      const d = editDistance(base, known);
      if (d < bestDistance) {
        bestDistance = d;
        best = known;
      }
    }
    if (best && bestDistance <= 2) {
      add(`typo-${word}`, `«${word}» er ikke et kjent felt. Mente du «${best}${hasDigits ? word.slice(base.length) : ""}»?`);
    }
  }

  return out.slice(0, 8);
}
