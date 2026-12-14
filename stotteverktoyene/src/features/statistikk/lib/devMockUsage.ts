// Kun dev: oppdiktet bruksstatistikk som erstatter lesingen av usage_daily når fake admin
// (VITE_DEV_ADMIN) er på og det ikke finnes noen Firebase-bruker. Dataene har samme form som
// dokumentene i usage_daily/{dato}/users/{uid}, og tallene er stabile for en gitt dato.
import { DEV_MOCK_USERS } from "../../../app/auth/devMockData";

export type MockUsageDoc = { id: string; data: Record<string, unknown> };

// Nøklene følger pathFromCounterKey: "__" blir "/" og "_" blir "-".
const MOCK_PATHS: { key: string; label: string; weight: number }[] = [
  { key: "standardtekster", label: "/standardtekster", weight: 5 },
  { key: "interaksjoner", label: "/interaksjoner", weight: 4 },
  { key: "produkt-og-rad", label: "/produkt-og-rad", weight: 4 },
  { key: "omeq", label: "/omeq", weight: 2 },
  { key: "lagerbeholdning", label: "/lagerbeholdning", weight: 2 },
  { key: "anbrudd", label: "/anbrudd", weight: 1 },
  { key: "tilbakemelding", label: "/tilbakemelding", weight: 1 },
];

// Oppdiktede enkeltelementer, i samme form som logItem skriver dem (items.<funksjon>__<id>).
const MOCK_ITEMS: { feature: string; id: string; label: string; weight: number }[] = [
  { feature: "produktograd", id: "rad__ibuprofen", label: "Ibuprofen", weight: 6 },
  { feature: "produktograd", id: "rad__paracetamol", label: "Paracetamol", weight: 6 },
  { feature: "produktograd", id: "rad__cetirizin", label: "Cetirizin", weight: 4 },
  { feature: "produktograd", id: "rad__omeprazol", label: "Omeprazol", weight: 3 },
  { feature: "produktograd", id: "naering__calogen", label: "Calogen", weight: 3 },
  { feature: "produktograd", id: "naering__fresubin", label: "Fresubin 2 kcal", weight: 2 },
  { feature: "produktograd", id: "fane__nutrition", label: "Næringsmidler", weight: 4 },
  { feature: "produktograd", id: "fane__melk", label: "Melkeerstatning", weight: 3 },
  { feature: "interaksjoner", id: "warfarin+ibuprofen", label: "Warfarin + Ibuprofen", weight: 5 },
  { feature: "interaksjoner", id: "simvastatin+klaritromycin", label: "Simvastatin + Klaritromycin", weight: 3 },
  { feature: "interaksjoner", id: "metoprolol+fluoksetin", label: "Metoprolol + Fluoksetin", weight: 2 },
  { feature: "omeq", id: "produkt_oxycontin", label: "OxyContin", weight: 3 },
  { feature: "omeq", id: "produkt_morfin", label: "Morfin", weight: 3 },
  { feature: "omeq", id: "vedtak_auto", label: "Vedtaksoppsummering (auto)", weight: 2 },
  { feature: "lagerbeholdning", id: "standardtekst_mangel", label: "Standardtekst fra lager: Legemiddelmangel", weight: 3 },
  { feature: "anbrudd", id: "fane_anbruddOversikt", label: "Anbrudd-oversikt", weight: 2 },
  { feature: "anbrudd", id: "fane_produktskjema", label: "Produktskjema", weight: 2 },
];

function pickWeighted<T extends { weight: number }>(list: T[], rand: () => number): T {
  const total = list.reduce((sum, p) => sum + p.weight, 0);
  let r = rand() * total;
  for (const p of list) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return list[0];
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickWeightedPath(rand: () => number) {
  const total = MOCK_PATHS.reduce((sum, p) => sum + p.weight, 0);
  let r = rand() * total;
  for (const p of MOCK_PATHS) {
    r -= p.weight;
    if (r <= 0) return p;
  }
  return MOCK_PATHS[0];
}

const MOCK_USERS = DEV_MOCK_USERS.filter((u) => u.role !== "Eier" && u.approved);

export type MockTextUsage = { copies: number; opens: number };

/**
 * Oppdiktet bruk per standardtekst over en periode, i samme form som fetchUsageByText
 * returnerer fra usage_daily/{dato}/standardtekster. Populariteten følger tekst-id-en, så
 * tallene er stabile mellom henting og perioder. Hver femte tekst er helt ubrukt, og én
 * id finnes bare i loggen, slik at «Slettet standardtekst» også vises.
 */
export function buildMockTextUsage(textIds: string[], dateKeys: string[]): Map<string, MockTextUsage> {
  const totals = new Map<string, MockTextUsage>();
  const ids = [...textIds, "mock-slettet-tekst"];

  for (const id of ids) {
    const h = hashString(id);
    if (id !== "mock-slettet-tekst" && h % 5 === 0) continue;
    const popularity = 1 + (h % 12);
    // Noen tekster åpnes ofte uten å bli kopiert, så kopigrad-sorteringen har noe å finne.
    const copyShare = h % 3 === 0 ? 0.15 : 0.7;

    let copies = 0;
    let opens = 0;
    for (const dateKey of dateKeys) {
      const rand = mulberry32(hashString(`${dateKey}:${id}`));
      const dayOpens = Math.floor(rand() * popularity * 1.5);
      opens += dayOpens;
      copies += Math.floor(dayOpens * copyShare * (0.5 + rand()));
    }
    if (copies || opens) totals.set(id, { copies, opens });
  }

  return totals;
}

export function buildMockUsageDay(dateKey: string): MockUsageDoc[] {
  const [y, m, d] = dateKey.split("-").map(Number);
  const weekday = new Date(y, (m ?? 1) - 1, d ?? 1).getDay();
  const isWeekend = weekday === 0 || weekday === 6;
  const docs: MockUsageDoc[] = [];

  for (const user of MOCK_USERS) {
    const rand = mulberry32(hashString(`${dateKey}:${user.uid}`));
    // Færre aktive brukere i helgene.
    if (rand() > (isWeekend ? 0.15 : 0.75)) continue;

    const sessions = 1 + Math.floor(rand() * 3);
    const visits = sessions * (2 + Math.floor(rand() * 5));
    const pageViewsByPath: Record<string, number> = {};
    const pathLabels: Record<string, string> = {};

    for (let i = 0; i < visits; i++) {
      const p = pickWeightedPath(rand);
      pageViewsByPath[p.key] = (pageViewsByPath[p.key] ?? 0) + 1;
      pathLabels[p.key] = p.label;
    }

    const base = {
      firstName: user.firstName,
      email: user.email,
      sessions,
      pageViews: visits,
      copies: Math.floor(rand() * (visits / 2 + 1)),
      lastPage: Object.keys(pageViewsByPath)[0],
    };

    // Halvparten av brukerne får eldre format ("pageViewsByPath.omeq" som ett felt med
    // punktum i navnet), slik det ligger i dokumenter skrevet før logUsage ble rettet.
    // Da testes begge formene mot lesekoden.
    const legacy = hashString(user.uid) % 2 === 0;
    const pathFields: Record<string, unknown> = legacy
      ? {
          ...Object.fromEntries(Object.entries(pageViewsByPath).map(([k, v]) => [`pageViewsByPath.${k}`, v])),
          ...Object.fromEntries(Object.entries(pathLabels).map(([k, v]) => [`pathLabels.${k}`, v])),
        }
      : { pageViewsByPath, pathLabels };

    // Enkeltelementer og handlinger. «copies» er nå alle kopieringer i appen.
    const items: Record<string, { feature: string; label: string; view?: number; copy?: number }> = {};
    const actionCounts: Record<string, Record<string, number>> = {};
    const bump = (feature: string, action: string) => {
      actionCounts[feature] = { ...actionCounts[feature], [action]: (actionCounts[feature]?.[action] ?? 0) + 1 };
    };

    const itemViews = Math.max(1, Math.round(visits * 0.6));
    for (let i = 0; i < itemViews; i++) {
      const it = pickWeighted(MOCK_ITEMS, rand);
      const entry = items[it.id] ?? { feature: it.feature, label: it.label };
      entry.view = (entry.view ?? 0) + 1;
      items[it.id] = entry;
      bump(it.feature, "view");
    }

    const copyCount = base.copies;
    const copiesByPath: Record<string, number> = {};
    for (let i = 0; i < copyCount; i++) {
      const it = pickWeighted(MOCK_ITEMS.filter((m) => m.id.startsWith("rad__") || m.id.startsWith("vedtak_") || m.feature === "interaksjoner"), rand);
      const entry = items[it.id] ?? { feature: it.feature, label: it.label };
      entry.copy = (entry.copy ?? 0) + 1;
      items[it.id] = entry;
      bump(it.feature, "copy");
      const pathKey =
        it.feature === "interaksjoner" ? "interaksjoner" : it.feature === "omeq" ? "omeq" : "produkt-og-rad";
      copiesByPath[pathKey] = (copiesByPath[pathKey] ?? 0) + 1;
      pathLabels[pathKey] = "/" + pathKey;
    }

    const detailFields: Record<string, unknown> = { items, actionCounts, copiesByPath };
    if (legacy) {
      // pathLabels fra kopiering må med i det eldre formatet også.
      for (const [k, v] of Object.entries(pathLabels)) pathFields[`pathLabels.${k}`] = v;
    }

    docs.push({ id: user.uid, data: { ...base, ...pathFields, ...detailFields } });
  }

  return docs;
}
