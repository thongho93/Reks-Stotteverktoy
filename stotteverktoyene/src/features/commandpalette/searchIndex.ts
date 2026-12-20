// Rangering, «sist brukt» og hurtigbuffer for det globale søket (Ctrl + K / Ctrl + Space).
// Ingen React her, så det er enkelt å teste og å bruke fra flere steder.

import { collection, getDocs, orderBy, query as fsQuery } from "firebase/firestore";
import { db } from "../../firebase/firebase";

/** Små og store bokstaver, æ/ø/å og skilletegn spiller ingen rolle når vi sammenligner. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/æ/g, "a")
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/[\s\-_]/g, "");
}

export type Searchable = {
  label: string;
  keywords?: string[];
  description?: string;
  path?: string;
};

/** Hvor godt ett ord i søket passer. 0 = ikke et treff. Høyere er bedre. */
function scoreToken(token: string, label: string, fields: Searchable): number {
  const nLabel = normalize(label);
  let best = 0;

  if (nLabel === token) best = 100;
  else if (nLabel.startsWith(token)) best = 90;
  else if (label.toLowerCase().split(/[\s\-_/(),.]+/).some((w) => normalize(w).startsWith(token))) best = 70;
  // En enkelt bokstav skal bare treffe starten på ord, ellers treffer den nesten alt.
  else if (token.length >= 2 && nLabel.includes(token)) best = 45;

  if (best >= 90) return best;

  for (const k of fields.keywords ?? []) {
    const nk = normalize(k);
    if (nk === token) best = Math.max(best, 65);
    else if (nk.startsWith(token)) best = Math.max(best, 55);
    else if (token.length >= 2 && nk.includes(token)) best = Math.max(best, 30);
  }

  if (token.length >= 3 && fields.description && normalize(fields.description).includes(token)) {
    best = Math.max(best, 12);
  }
  if (token.length >= 2 && fields.path && normalize(fields.path).includes(token)) {
    best = Math.max(best, 20);
  }
  return best;
}

/**
 * Hvor godt en oppføring passer til det brukeren skrev. 0 = ikke et treff.
 * Alle ordene i søket må passe et sted (tittel, nøkkelord, beskrivelse eller adresse).
 */
export function scoreEntry(fields: Searchable, rawQuery: string): number {
  const tokens = rawQuery
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);
  if (tokens.length === 0) return 1;

  let total = 0;
  for (const token of tokens) {
    const s = scoreToken(token, fields.label, fields);
    if (s === 0) return 0;
    total += s;
  }
  // Hele søket er starten på tittelen («hva er» → «Hva er nytt»): løft den over løsere treff.
  if (tokens.length > 1 && normalize(fields.label).startsWith(tokens.join(""))) total += 40;
  return total;
}

// ─── Sist brukt ─────────────────────────────────────────────────────────────

const RECENT_KEY = "globalSearch.recent.v1";
const RECENT_MAX = 4;

/** Ider på siste sider brukeren åpnet fra søket (nyeste først). Bare side-id-er lagres. */
export function readRecentIds(): string[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === "string").slice(0, RECENT_MAX) : [];
  } catch {
    return [];
  }
}

export function rememberRecentId(id: string): void {
  try {
    const next = [id, ...readRecentIds().filter((x) => x !== id)].slice(0, RECENT_MAX);
    localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Lagring er ikke kritisk.
  }
}

// ─── Dokumentfaner (Firestore) ───────────────────────────────────────────────

export type FagligDocTab = { id: string; title: string; emoji?: string };

const DOC_TABS_TTL_MS = 5 * 60 * 1000;
let docTabsCache: { at: number; tabs: FagligDocTab[] } | null = null;
let docTabsInFlight: Promise<FagligDocTab[]> | null = null;

/**
 * Egne dokumentfaner i Produkt og råd. Firestore kan ikke hente bare noen felter, så hele
 * dokumentene kommer over nettet; derfor huskes svaret i fem minutter og deles mellom søkets
 * lister, slik at vi ikke leser alle dokumentene på nytt hver gang søket åpnes.
 */
export async function loadFagligDocTabs(force = false): Promise<FagligDocTab[]> {
  if (!force && docTabsCache && Date.now() - docTabsCache.at < DOC_TABS_TTL_MS) return docTabsCache.tabs;
  if (docTabsInFlight) return docTabsInFlight;

  docTabsInFlight = (async () => {
    try {
      const snapshot = await getDocs(fsQuery(collection(db, "fagligDocuments"), orderBy("updatedAtMs", "desc")));
      const tabs = snapshot.docs.map((snap) => {
        const data = snap.data() as Record<string, unknown>;
        return {
          id: snap.id,
          title: String(data.title ?? "Nytt dokument").trim() || "Nytt dokument",
          emoji: typeof data.emoji === "string" ? data.emoji : undefined,
        };
      });
      docTabsCache = { at: Date.now(), tabs };
      return tabs;
    } catch {
      // Feil huskes ikke, så neste åpning prøver på nytt.
      return docTabsCache?.tabs ?? [];
    } finally {
      docTabsInFlight = null;
    }
  })();
  return docTabsInFlight;
}

/** Det som er hentet så langt (for å vise treff uten å vente). */
export function peekFagligDocTabs(): FagligDocTab[] | null {
  return docTabsCache?.tabs ?? null;
}
