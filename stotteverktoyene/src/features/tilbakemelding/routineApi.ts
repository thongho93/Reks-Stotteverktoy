// Firestore-laget for rutinene. Hver rutine er et eget dokument i «routineDocs», så to som
// redigerer hver sin rutine ikke overskriver hverandre. Den gamle løsningen (alle rutiner i
// ett dokument, sharedRoutines/global) leses bare én gang, ved engangsmigreringen under.

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from "firebase/firestore";
import { MAX_ROUTINE_VERSIONS, type RoutineDocument, type RoutineVersion, type Sanitizer } from "./routineStore";

export const ROUTINE_DOCS_COLLECTION = "routineDocs";
const ROUTINE_META_COLLECTION = "routineMeta";
const ROUTINE_MIGRATION_DOC_ID = "migration";
const LEGACY_COLLECTION = "sharedRoutines";
const LEGACY_DOC_ID = "global";
// Firestore tillater 500 skrivinger per batch/transaksjon. Hold god margin.
const MAX_WRITES = 400;
const VALID_DOC_ID = /^[A-Za-z0-9_-]{1,100}$/;

function toMillis(value: unknown): number {
  const v = value as { toMillis?: () => number; seconds?: number } | null | undefined;
  if (v && typeof v.toMillis === "function") return v.toMillis();
  if (v && typeof v.seconds === "number") return v.seconds * 1000;
  return 0;
}

const str = (value: unknown): string | null => (typeof value === "string" ? value : null);

/** Leser et rutinedokument fra Firestore. Ugyldige dokumenter hoppes over. */
export function routineFromFirestore(id: string, data: Record<string, unknown>): RoutineDocument | null {
  if (typeof data.title !== "string" || typeof data.content !== "string") return null;
  return {
    id,
    title: data.title,
    content: data.content,
    updatedAtMs: typeof data.updatedAtMs === "number" ? data.updatedAtMs : toMillis(data.updatedAt) || Date.now(),
    updatedByUid: str(data.updatedByUid),
    updatedByName: str(data.updatedByName),
    parentId: str(data.parentId),
    emoji: str(data.emoji),
    order: typeof data.order === "number" ? data.order : 0,
  };
}

/** Feltene som lagres. Må stemme med validRoutineDoc() i firestore.rules. */
function routineToFirestore(docItem: RoutineDocument, uid: string, sanitize: Sanitizer) {
  return {
    title: docItem.title,
    content: sanitize(docItem.content),
    parentId: docItem.parentId ?? null,
    emoji: docItem.emoji ?? null,
    order: docItem.order,
    updatedAtMs: docItem.updatedAtMs,
    updatedByUid: docItem.updatedByUid ?? null,
    updatedByName: docItem.updatedByName ?? null,
    updatedAt: serverTimestamp(),
    writtenByUid: uid,
  };
}

/** Lytter på alle rutiner. `fromCache` er true når svaret kommer fra lokal cache og ikke serveren. */
export function subscribeRoutines(
  db: Firestore,
  onDocs: (docs: RoutineDocument[], meta: { fromCache: boolean }) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    collection(db, ROUTINE_DOCS_COLLECTION),
    (snapshot) => {
      const docs: RoutineDocument[] = [];
      snapshot.docs.forEach((snap) => {
        const parsed = routineFromFirestore(snap.id, snap.data() as Record<string, unknown>);
        if (parsed) docs.push(parsed);
      });
      onDocs(docs, { fromCache: snapshot.metadata.fromCache });
    },
    onError
  );
}

/** Lagrer endrede/nye rutiner og sletter fjernede. Gir tilbake rutinene slik de ble skrevet. */
export async function writeRoutineChanges(
  db: Firestore,
  uid: string,
  upserts: RoutineDocument[],
  deletes: string[],
  sanitize: Sanitizer
): Promise<RoutineDocument[]> {
  type Op = { kind: "set"; docItem: RoutineDocument } | { kind: "delete"; id: string };
  const ops: Op[] = [
    ...upserts.map((docItem): Op => ({ kind: "set", docItem })),
    ...deletes.map((id): Op => ({ kind: "delete", id })),
  ];
  const written: RoutineDocument[] = [];

  for (let i = 0; i < ops.length; i += MAX_WRITES) {
    const batch = writeBatch(db);
    const chunk = ops.slice(i, i + MAX_WRITES);
    for (const op of chunk) {
      if (op.kind === "set") {
        batch.set(doc(db, ROUTINE_DOCS_COLLECTION, op.docItem.id), routineToFirestore(op.docItem, uid, sanitize));
        written.push({ ...op.docItem, content: sanitize(op.docItem.content) });
      } else {
        batch.delete(doc(db, ROUTINE_DOCS_COLLECTION, op.id));
      }
    }
    await batch.commit();
  }
  return written;
}

export type MigrationResult = "migrated" | "already" | "none";

type LegacyRoutine = Omit<RoutineDocument, "order">;

function parseLegacy(raw: unknown, fallbackMs: number): LegacyRoutine[] {
  if (!Array.isArray(raw)) return [];
  const out: LegacyRoutine[] = [];
  for (const item of raw) {
    const r = item as Record<string, unknown> | null;
    if (!r || typeof r.id !== "string" || typeof r.title !== "string" || typeof r.content !== "string") continue;
    out.push({
      id: r.id,
      title: r.title,
      content: r.content,
      updatedAtMs: typeof r.updatedAtMs === "number" ? r.updatedAtMs : toMillis(r.updatedAt) || fallbackMs,
      updatedByUid: str(r.updatedByUid),
      updatedByName: str(r.updatedByName),
      parentId: str(r.parentId),
      emoji: str(r.emoji),
    });
  }
  return out;
}

/**
 * Engangsmigrering fra det gamle delte dokumentet til ett dokument per rutine. Kjøres i en
 * transaksjon som også oppretter en markør (routineMeta/migration), så to som åpner siden
 * samtidig ikke kan kopiere over hverandres endringer. Id-ene beholdes, så lenker til en
 * bestemt rutine fortsatt virker. Det gamle dokumentet røres ikke og fungerer som sikkerhetskopi.
 */
export async function migrateLegacyRoutines(
  db: Firestore,
  uid: string,
  sanitize: Sanitizer
): Promise<MigrationResult> {
  const markerRef = doc(db, ROUTINE_META_COLLECTION, ROUTINE_MIGRATION_DOC_ID);
  const legacyRef = doc(db, LEGACY_COLLECTION, LEGACY_DOC_ID);

  return runTransaction(db, async (tx) => {
    const marker = await tx.get(markerRef);
    if (marker.exists()) return "already";

    const legacySnap = await tx.get(legacyRef);
    const legacyData = legacySnap.exists() ? (legacySnap.data() as Record<string, unknown>) : null;
    const legacy = parseLegacy(legacyData?.documents, toMillis(legacyData?.updatedAt) || Date.now());
    if (legacy.length === 0) return "none";
    if (legacy.length > MAX_WRITES) {
      throw new Error(`For mange rutiner til engangsmigrering (${legacy.length}).`);
    }

    // Ugyldige id-er (for eksempel med «/») får ny id. Foreldrelenker følger med.
    const idMap = new Map<string, string>();
    legacy.forEach((item) => {
      idMap.set(item.id, VALID_DOC_ID.test(item.id) ? item.id : `routine-${crypto.randomUUID()}`);
    });

    legacy.forEach((item, index) => {
      const migrated: RoutineDocument = {
        ...item,
        id: idMap.get(item.id) as string,
        parentId: item.parentId ? idMap.get(item.parentId) ?? null : null,
        order: (index + 1) * 1000,
      };
      tx.set(doc(db, ROUTINE_DOCS_COLLECTION, migrated.id), routineToFirestore(migrated, uid, sanitize));
    });
    tx.set(markerRef, { migratedAt: serverTimestamp(), migratedBy: uid, sourceCount: legacy.length });
    return "migrated";
  });
}

// --- Versjonshistorikk -------------------------------------------------------------------
// Eldre versjoner ligger under routineDocs/{id}/versions. De er et sikkerhetsnett, ikke en
// redigeringsflate: de skrives av klienten rett før en tekstendring lagres.

const versionsRef = (db: Firestore, routineId: string) =>
  collection(db, ROUTINE_DOCS_COLLECTION, routineId, "versions");

/** Legger tilstanden `prev` i historikken og rydder bort de eldste når det blir for mange. */
export async function archiveRoutineVersion(
  db: Firestore,
  uid: string,
  prev: RoutineDocument,
  sanitize: Sanitizer
): Promise<void> {
  const col = versionsRef(db, prev.id);
  await addDoc(col, {
    title: prev.title,
    content: sanitize(prev.content),
    updatedAtMs: prev.updatedAtMs,
    updatedByName: prev.updatedByName ?? null,
    savedAt: serverTimestamp(),
    savedAtMs: Date.now(),
    writtenByUid: uid,
  });
  const newest = await getDocs(query(col, orderBy("savedAtMs", "desc"), limit(MAX_ROUTINE_VERSIONS + 1)));
  if (newest.size > MAX_ROUTINE_VERSIONS) {
    await deleteDoc(newest.docs[newest.docs.length - 1].ref);
  }
}

/** De siste versjonene av en rutine, nyeste først. */
export async function listRoutineVersions(db: Firestore, routineId: string): Promise<RoutineVersion[]> {
  const snap = await getDocs(query(versionsRef(db, routineId), orderBy("savedAtMs", "desc"), limit(MAX_ROUTINE_VERSIONS)));
  const out: RoutineVersion[] = [];
  snap.docs.forEach((item) => {
    const data = item.data() as Record<string, unknown>;
    if (typeof data.title !== "string" || typeof data.content !== "string") return;
    out.push({
      id: item.id,
      title: data.title,
      content: data.content,
      updatedAtMs: typeof data.updatedAtMs === "number" ? data.updatedAtMs : 0,
      updatedByName: str(data.updatedByName),
      savedAtMs: typeof data.savedAtMs === "number" ? data.savedAtMs : toMillis(data.savedAt),
    });
  });
  return out;
}

// --- Hvem redigerer nå? ------------------------------------------------------------------
// Mens noen redigerer en rutine skriver nettleseren et lite «jeg er her»-dokument hvert halve
// minutt. Andre ser det som et varsel. Dokumentet slettes når redigeringen avsluttes, og
// gamle (utdaterte) ignoreres av leseren.

export const ROUTINE_PRESENCE_COLLECTION = "routinePresence";
/** Hvor lenge et «jeg redigerer»-signal regnes som ferskt. */
export const ROUTINE_PRESENCE_FRESH_MS = 70_000;
/** Hvor ofte signalet fornyes mens man redigerer. */
export const ROUTINE_PRESENCE_HEARTBEAT_MS = 25_000;

export type RoutinePresence = { uid: string; name: string; atMs: number };

const presenceDoc = (db: Firestore, routineId: string, uid: string) =>
  doc(db, ROUTINE_PRESENCE_COLLECTION, routineId + "__" + uid);

export function touchRoutinePresence(db: Firestore, routineId: string, uid: string, name: string): Promise<void> {
  return setDoc(presenceDoc(db, routineId, uid), { routineId, uid, name, at: serverTimestamp() });
}

export function clearRoutinePresence(db: Firestore, routineId: string, uid: string): Promise<void> {
  return deleteDoc(presenceDoc(db, routineId, uid));
}

export function subscribeRoutinePresence(
  db: Firestore,
  routineId: string,
  onChange: (entries: RoutinePresence[]) => void,
  onError: (error: unknown) => void
): Unsubscribe {
  return onSnapshot(
    query(collection(db, ROUTINE_PRESENCE_COLLECTION), where("routineId", "==", routineId)),
    (snapshot) => {
      const entries: RoutinePresence[] = [];
      snapshot.docs.forEach((item) => {
        const data = item.data({ serverTimestamps: "estimate" }) as Record<string, unknown>;
        if (typeof data.uid !== "string" || typeof data.name !== "string") return;
        entries.push({ uid: data.uid, name: data.name, atMs: toMillis(data.at) });
      });
      onChange(entries);
    },
    onError
  );
}
