// Rene hjelpefunksjoner for rutinene (ingen Firebase og ingen DOM-avhengighet, så de kan
// testes alene). Hver rutine er et eget dokument. Klienten holder en lokal liste («docs») og
// en «baseline» med det vi sist så på serveren. Forskjellen mellom de to er det som skal
// lagres: ny eller endret rutine → skriv, rutine i baseline som er borte fra listen → slett.

export type RoutineDocument = {
  id: string;
  title: string;
  content: string;
  updatedAtMs: number;
  updatedByUid?: string | null;
  updatedByName?: string | null;
  parentId?: string | null;
  emoji?: string | null;
  /** Rekkefølge blant søsken (lavest først). */
  order: number;
};

export type RoutineStore = {
  docs: RoutineDocument[];
  baseline: Map<string, RoutineDocument>;
};

export type Sanitizer = (html: string) => string;

export const EMPTY_ROUTINE_STORE: RoutineStore = { docs: [], baseline: new Map() };

/** Høyeste antall nivå rutiner kan ligge på (1 = bare toppnivå). */
export const MAX_ROUTINE_DEPTH = 4;

const ORDER_STEP = 1000;

/** Er innholdet i de to rutinene ulikt (etter rensing)? Oppdateringstid og forfatter teller ikke. */
export function routineDiffers(a: RoutineDocument, b: RoutineDocument, sanitize: Sanitizer): boolean {
  if (a.title !== b.title) return true;
  if ((a.parentId ?? null) !== (b.parentId ?? null)) return true;
  if ((a.emoji ?? null) !== (b.emoji ?? null)) return true;
  if (a.order !== b.order) return true;
  if (a.content === b.content) return false;
  return sanitize(a.content) !== sanitize(b.content);
}

/** Hva som må skrives til serveren for å få den til å stemme med den lokale listen. */
export function computeRoutineChanges(
  store: RoutineStore,
  sanitize: Sanitizer
): { upserts: RoutineDocument[]; deletes: string[] } {
  const upserts = store.docs.filter((docItem) => {
    const base = store.baseline.get(docItem.id);
    return !base || routineDiffers(docItem, base, sanitize);
  });
  const localIds = new Set(store.docs.map((docItem) => docItem.id));
  const deletes = Array.from(store.baseline.keys()).filter((id) => !localIds.has(id));
  return { upserts, deletes };
}

/**
 * Slår sammen det serveren nå har med den lokale listen. Rutiner brukeren har endret, laget
 * eller slettet og som ikke er lagret ennå, beholdes slik de er lokalt. Alle andre rutiner
 * tas fra serveren. Da overskriver ikke en kollegas lagring det du holder på med, og du
 * overskriver ikke kollegaens rutiner du ikke har rørt.
 */
export function mergeRemoteRoutines(
  store: RoutineStore,
  remoteDocs: RoutineDocument[],
  sanitize: Sanitizer
): RoutineStore {
  const remoteById = new Map(remoteDocs.map((docItem) => [docItem.id, docItem]));
  const localIds = new Set(store.docs.map((docItem) => docItem.id));
  const docs: RoutineDocument[] = [];
  const baseline = new Map<string, RoutineDocument>();

  for (const local of store.docs) {
    const remote = remoteById.get(local.id);
    const base = store.baseline.get(local.id);
    const localDirty = !base || routineDiffers(local, base, sanitize);
    if (remote) {
      baseline.set(local.id, remote);
      docs.push(localDirty ? local : remote);
    } else if (!base || localDirty) {
      // Ny lokalt, eller endret lokalt mens en annen slettet den: endringen vinner.
      docs.push(local);
    }
    // Ellers er den slettet av en annen og uendret hos oss: ta den bort.
  }

  for (const remote of remoteDocs) {
    if (localIds.has(remote.id)) continue;
    if (store.baseline.has(remote.id)) {
      // Slettet lokalt og sletting er ikke bekreftet ennå: den skal fortsatt slettes.
      baseline.set(remote.id, remote);
      continue;
    }
    docs.push(remote);
    baseline.set(remote.id, remote);
  }

  return { docs, baseline };
}

/** Skriver rutinene til baseline etter vellykket lagring. */
export function markRoutinesSaved(
  store: RoutineStore,
  saved: RoutineDocument[],
  deletedIds: string[]
): RoutineStore {
  const baseline = new Map(store.baseline);
  saved.forEach((docItem) => baseline.set(docItem.id, docItem));
  deletedIds.forEach((id) => baseline.delete(id));
  return { docs: store.docs, baseline };
}

function byOrderThenTitle(a: RoutineDocument, b: RoutineDocument): number {
  if (a.order !== b.order) return a.order - b.order;
  return a.title.localeCompare(b.title, "nb-NO");
}

/** Rutinene i visningsrekkefølge: toppnivå etter rekkefølge, hver med undersidene rett etter. */
export function flattenRoutineTree(docs: RoutineDocument[]): { doc: RoutineDocument; depth: number }[] {
  const ids = new Set(docs.map((docItem) => docItem.id));
  const children = new Map<string | null, RoutineDocument[]>();
  for (const docItem of docs) {
    // Mangler forelderen (slettet eller ukjent), vises rutinen på toppnivå.
    const parent = docItem.parentId && ids.has(docItem.parentId) && docItem.parentId !== docItem.id ? docItem.parentId : null;
    const list = children.get(parent) ?? [];
    list.push(docItem);
    children.set(parent, list);
  }
  children.forEach((list) => list.sort(byOrderThenTitle));

  const out: { doc: RoutineDocument; depth: number }[] = [];
  const seen = new Set<string>();
  const visit = (parent: string | null, depth: number) => {
    for (const docItem of children.get(parent) ?? []) {
      if (seen.has(docItem.id)) continue; // vern mot sykler
      seen.add(docItem.id);
      out.push({ doc: docItem, depth });
      visit(docItem.id, depth + 1);
    }
  };
  visit(null, 0);
  // Rutiner i en sykel (A under B under A) nås ikke fra toppen: vis dem på toppnivå.
  for (const docItem of docs) {
    if (!seen.has(docItem.id)) {
      seen.add(docItem.id);
      out.push({ doc: docItem, depth: 0 });
      visit(docItem.id, 1);
    }
  }
  return out;
}

export function isRoutineDescendant(
  docItem: RoutineDocument,
  ancestorId: string,
  byId: Map<string, RoutineDocument>
): boolean {
  let current = docItem.parentId ?? null;
  let guard = 0;
  while (current && guard < 24) {
    if (current === ancestorId) return true;
    const parent = byId.get(current);
    if (!parent) break;
    current = parent.parentId ?? null;
    guard += 1;
  }
  return false;
}

export function getRoutineDepth(docItem: RoutineDocument, byId: Map<string, RoutineDocument>): number {
  let depth = 0;
  let current = docItem.parentId ?? null;
  let guard = 0;
  while (current && guard < 24) {
    const parent = byId.get(current);
    if (!parent) break;
    depth += 1;
    current = parent.parentId ?? null;
    guard += 1;
  }
  return depth;
}

/** Rekkefølgetall som setter en ny rutine sist blant søsknene. */
export function nextRoutineOrder(docs: RoutineDocument[], parentId: string | null): number {
  let max = 0;
  for (const docItem of docs) {
    if ((docItem.parentId ?? null) === parentId && docItem.order > max) max = docItem.order;
  }
  return max + ORDER_STEP;
}

/** Søsknene til en forelder i rekkefølge, uten rutinen med id `exceptId`. */
export function routineSiblings(docs: RoutineDocument[], parentId: string | null, exceptId?: string): RoutineDocument[] {
  return docs
    .filter((docItem) => (docItem.parentId ?? null) === parentId && docItem.id !== exceptId)
    .sort(byOrderThenTitle);
}

/** Antall nivå under en rutine (0 = ingen undersider). */
function subtreeHeight(id: string, docs: RoutineDocument[]): number {
  let height = 0;
  const walk = (parent: string, level: number) => {
    for (const docItem of docs) {
      if (docItem.parentId === parent && level < 24) {
        height = Math.max(height, level);
        walk(docItem.id, level + 1);
      }
    }
  };
  walk(id, 1);
  return height;
}

/** Kan rutinen flyttes under denne forelderen (null = toppnivå)? */
export function canMoveRoutine(docs: RoutineDocument[], id: string, newParentId: string | null): boolean {
  const byId = new Map(docs.map((docItem) => [docItem.id, docItem]));
  const moving = byId.get(id);
  if (!moving) return false;
  if (newParentId === null) return true;
  if (newParentId === id) return false;
  const parent = byId.get(newParentId);
  if (!parent) return false;
  if (isRoutineDescendant(parent, id, byId)) return false; // ikke inn i egne undersider
  const newDepth = getRoutineDepth(parent, byId) + 1; // 0 = toppnivå
  return newDepth + subtreeHeight(id, docs) + 1 <= MAX_ROUTINE_DEPTH;
}

/**
 * Flytter en rutine til en ny forelder og plasserer den foran søsknet `beforeId`
 * (null = sist). Søsknene nummereres på nytt, så bare rutiner hvis plass faktisk
 * endres blir lagret. Ugyldige flyttinger gir uendret liste.
 */
export function moveRoutine(
  docs: RoutineDocument[],
  id: string,
  newParentId: string | null,
  beforeId: string | null
): RoutineDocument[] {
  if (!canMoveRoutine(docs, id, newParentId)) return docs;
  const moving = docs.find((docItem) => docItem.id === id);
  if (!moving) return docs;

  const siblings = routineSiblings(docs, newParentId, id);
  const index = beforeId ? siblings.findIndex((docItem) => docItem.id === beforeId) : -1;
  const ordered = [...siblings];
  ordered.splice(index >= 0 ? index : ordered.length, 0, moving);

  const newOrder = new Map(ordered.map((docItem, i) => [docItem.id, (i + 1) * ORDER_STEP]));
  let changed = false;
  const next = docs.map((docItem) => {
    const order = newOrder.get(docItem.id);
    if (order === undefined) return docItem;
    const parentId = docItem.id === id ? newParentId : docItem.parentId ?? null;
    if (order === docItem.order && parentId === (docItem.parentId ?? null)) return docItem;
    changed = true;
    return { ...docItem, order, parentId };
  });
  return changed ? next : docs;
}

/** Flytter en rutine ett steg opp eller ned blant søsknene. */
export function moveRoutineStep(docs: RoutineDocument[], id: string, direction: "up" | "down"): RoutineDocument[] {
  const moving = docs.find((docItem) => docItem.id === id);
  if (!moving) return docs;
  const parentId = moving.parentId ?? null;
  const siblings = routineSiblings(docs, parentId);
  const index = siblings.findIndex((docItem) => docItem.id === id);
  if (index < 0) return docs;
  if (direction === "up") {
    if (index === 0) return docs;
    return moveRoutine(docs, id, parentId, siblings[index - 1].id);
  }
  if (index >= siblings.length - 1) return docs;
  const after = siblings[index + 2];
  return moveRoutine(docs, id, parentId, after ? after.id : null);
}

export type RoutineHeading = { index: number; level: 1 | 2; text: string };

/** Overskriftene (H1/H2) i et rutinedokument, til innholdsfortegnelse. */
export function extractRoutineHeadings(html: string): RoutineHeading[] {
  const out: RoutineHeading[] = [];
  const re = /<h([12])\b[^>]*>([\s\S]*?)<\/h\1>/gi;
  let match: RegExpExecArray | null;
  let index = 0;
  while ((match = re.exec(html)) !== null) {
    const text = match[2]
      .replace(/<[^>]*>/g, "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, " ")
      .trim();
    // Tomme overskrifter telles med i indeksen (de finnes i dokumentet), men vises ikke.
    if (text) out.push({ index, level: match[1] === "1" ? 1 : 2, text });
    index += 1;
  }
  return out;
}

// --- Versjonshistorikk -------------------------------------------------------------------

/** En eldre versjon av en rutine. */
export type RoutineVersion = {
  id: string;
  title: string;
  content: string;
  /** Når denne versjonen av teksten ble skrevet. */
  updatedAtMs: number;
  updatedByName: string | null;
  /** Når versjonen ble lagt i historikken. */
  savedAtMs: number;
};

/** Høyst én ny versjon per rutine hvert 10. minutt (per nettleser), så historikken ikke flommer over. */
export const ROUTINE_VERSION_INTERVAL_MS = 10 * 60 * 1000;
/** Eldste versjoner slettes når en rutine har flere enn dette. */
export const MAX_ROUTINE_VERSIONS = 30;

const EMPTY_HTML = /^(\s|&nbsp;|<br\s*\/?>|<\/?(p|div)>)*$/i;

/**
 * Skal tilstanden slik den var på serveren (`prev`) legges i historikken nå som `next` skal
 * lagres? Bare når teksten faktisk endres, forrige tekst ikke er tom, og det er gått nok tid
 * siden sist (med mindre `force`, for eksempel rett før en gjenoppretting).
 */
export function shouldArchiveRoutineVersion(
  prev: RoutineDocument | undefined,
  next: RoutineDocument,
  lastArchivedMs: number | undefined,
  nowMs: number,
  sanitize: Sanitizer,
  force: boolean
): boolean {
  if (!prev) return false;
  const before = sanitize(prev.content);
  if (EMPTY_HTML.test(before)) return false;
  if (before === sanitize(next.content)) return false;
  if (force) return true;
  return lastArchivedMs === undefined || nowMs - lastArchivedMs >= ROUTINE_VERSION_INTERVAL_MS;
}

// --- Sammenleggbare undersider -----------------------------------------------------------

/** Antall direkte undersider per rutine. */
export function routineChildCounts(docs: RoutineDocument[]): Map<string, number> {
  const counts = new Map<string, number>();
  const ids = new Set(docs.map((docItem) => docItem.id));
  for (const docItem of docs) {
    if (docItem.parentId && ids.has(docItem.parentId)) {
      counts.set(docItem.parentId, (counts.get(docItem.parentId) ?? 0) + 1);
    }
  }
  return counts;
}

/** Id-ene til alle foreldre oppover (nærmeste først). */
export function routineAncestorIds(docItem: RoutineDocument, byId: Map<string, RoutineDocument>): string[] {
  const out: string[] = [];
  let current = docItem.parentId ?? null;
  let guard = 0;
  while (current && guard < 24) {
    const parent = byId.get(current);
    if (!parent) break;
    out.push(parent.id);
    current = parent.parentId ?? null;
    guard += 1;
  }
  return out;
}

/** Fjerner rader som ligger under en sammenfoldet forelder. */
export function visibleRoutineRows<T extends { doc: RoutineDocument }>(
  rows: T[],
  collapsed: ReadonlySet<string>,
  byId: Map<string, RoutineDocument>
): T[] {
  if (collapsed.size === 0) return rows;
  return rows.filter((row) => !routineAncestorIds(row.doc, byId).some((id) => collapsed.has(id)));
}
