import { removeCompanyName } from "../../standardtekster/utils/content";
import { normalizeStandardtekstTitle, type StandardtekstDoc } from "./standardtekster";

export type StandardtekstHit = {
  doc: StandardtekstDoc;
  title: string;
  /** Utdrag av teksten rundt første treff (tom hvis treffet bare var i tittelen). */
  snippet: string;
  /** Ordene som ble funnet, brukes til å markere treff. */
  terms: string[];
  score: number;
};

const SNIPPET_BEFORE = 60;
const SNIPPET_LENGTH = 200;

export function getStandardtekstBody(s: StandardtekstDoc): string {
  const f = s as Record<string, unknown>;
  const raw = f.text ?? f.content ?? f.melding ?? f.body ?? f.template ?? "";
  // Fjern firmanavn og malvariabler som {{FORNAVN}}, slik at søk og utdrag viser ren tekst.
  return removeCompanyName(String(raw))
    .replace(/\{\{[^}]*\}\}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Deler søkestrengen i ord. Alle ord må finnes (i tittel eller tekst) for at en tekst skal treffe. */
export function splitSearchTerms(query: string): string[] {
  return Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  );
}

/** Fritekstsøk i lagrede standardtekster som er knyttet til minst én interaksjon. */
export function searchLinkedStandardtekster(
  docs: StandardtekstDoc[],
  query: string,
  limit = 50,
): StandardtekstHit[] {
  const terms = splitSearchTerms(query);
  if (terms.length === 0) return [];

  const hits: StandardtekstHit[] = [];
  for (const doc of docs) {
    if (!(doc.interactionIds ?? []).length) continue;

    const title = normalizeStandardtekstTitle(doc);
    const body = getStandardtekstBody(doc);
    const titleLower = title.toLowerCase();
    const bodyLower = body.toLowerCase();

    let score = 0;
    let ok = true;
    for (const t of terms) {
      const inTitle = titleLower.includes(t);
      const inBody = bodyLower.includes(t);
      if (!inTitle && !inBody) {
        ok = false;
        break;
      }
      if (inTitle) score += 10;
      if (inBody) score += 3;
    }
    if (!ok) continue;

    let snippet = "";
    const firstIdx = terms
      .map((t) => bodyLower.indexOf(t))
      .filter((i) => i >= 0)
      .sort((a, b) => a - b)[0];
    if (firstIdx !== undefined) {
      const start = Math.max(0, firstIdx - SNIPPET_BEFORE);
      const end = Math.min(body.length, start + SNIPPET_LENGTH);
      snippet = `${start > 0 ? "…" : ""}${body.slice(start, end).trim()}${end < body.length ? "…" : ""}`;
    }

    hits.push({ doc, title, snippet, terms, score });
  }

  hits.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, "nb"));
  return hits.slice(0, limit);
}
