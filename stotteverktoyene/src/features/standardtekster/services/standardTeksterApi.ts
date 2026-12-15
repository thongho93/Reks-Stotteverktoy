import {
  addDoc,
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  deleteDoc,
  setDoc,
  increment,
} from "firebase/firestore";
import { db } from "../../../firebase/firebase";
import type {
  CreateStandardTekstDto,
  StandardTekst,
  StandardTekstFollowUp,
  StandardTekstProductLink,
  StandardTekstVersion,
  UpdateStandardTekstDto,
} from "../types";
import { mapDocToStandardTekst } from "../mappers/standardTekstMapper";

const COL_NAME = "Standardtekster";

/** Hvor mange eldre versjoner som beholdes per standardtekst. */
export const MAX_STANDARDTEKST_VERSIONS = 30;

const versionsRef = (id: string) => collection(db, COL_NAME, id, "versions");

const toMillis = (value: unknown): number => {
  if (value && typeof (value as { toMillis?: unknown }).toMillis === "function") {
    return (value as { toMillis: () => number }).toMillis();
  }
  return 0;
};

type StandardTekstActor = {
  uid?: string | null;
  name?: string | null;
};

export const standardTeksterApi = {
  async fetchAll(): Promise<StandardTekst[]> {
    const q = query(collection(db, COL_NAME));
    const snap = await getDocs(q);

    return snap.docs
      .map((d) => mapDocToStandardTekst(d.id, d.data()))
      .sort((a, b) => a.title.localeCompare(b.title, "nb"));
  },

  // Realtime-abonnement: kaller onData hver gang en standardtekst opprettes,
  // endres eller slettes, slik at alle brukere ser oppdateringen uten å måtte
  // laste siden på nytt. Returnerer en unsubscribe-funksjon.
  subscribeAll(
    onData: (items: StandardTekst[]) => void,
    onError?: (error: Error) => void,
  ): () => void {
    const q = query(collection(db, COL_NAME));

    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => mapDocToStandardTekst(d.id, d.data()))
          .sort((a, b) => a.title.localeCompare(b.title, "nb"));
        onData(items);
      },
      (error) => onError?.(error),
    );
  },

  async update(id: string, patch: UpdateStandardTekstDto, actor?: StandardTekstActor): Promise<void> {
    const ref = doc(db, COL_NAME, id);

    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (actor?.uid) payload.updatedByUid = actor.uid;
    if (actor?.name) payload.updatedByName = actor.name;

    if (typeof patch.title === "string") payload.title = patch.title;
    if (typeof patch.category === "string") payload.category = patch.category;
    if (typeof patch.content === "string") payload.content = patch.content;
    if (patch.followUps !== undefined) payload.followUps = patch.followUps;
    if (typeof patch.isActive === "boolean") payload.isActive = patch.isActive;

    await updateDoc(ref, payload);
  },

  // Egen skriving for koblinger: endrer ikke «sist oppdatert», siden teksten ikke er endret.
  async setProductLinks(id: string, productLinks: StandardTekstProductLink[]): Promise<void> {
    await updateDoc(doc(db, COL_NAME, id), { productLinks });
  },

  // Oppretter en ny standardtekst med ferdig innhold. «Ny standardtekst» lever lokalt i
  // nettleseren til den lagres, så det blir aldri liggende tomme dokumenter i databasen.
  async create(
    dto: CreateStandardTekstDto & { productLinks?: StandardTekstProductLink[] },
    actor?: StandardTekstActor,
  ): Promise<StandardTekst> {
    const now = serverTimestamp();

    const newDoc: Record<string, unknown> = {
      title: dto.title,
      category: dto.category ?? "",
      content: dto.content,
      followUps: dto.followUps ?? [],
      isActive: true,
      updatedAt: now,
      createdAt: now,
      createdByUid: actor?.uid ?? null,
      createdByName: actor?.name ?? null,
      updatedByUid: actor?.uid ?? null,
      updatedByName: actor?.name ?? null,
    };
    if (dto.productLinks?.length) newDoc.productLinks = dto.productLinks;

    const docRef = await addDoc(collection(db, COL_NAME), newDoc);

    return {
      id: docRef.id,
      title: dto.title,
      category: dto.category || undefined,
      content: dto.content,
      followUps: dto.followUps ?? [],
      productLinks: dto.productLinks?.length ? dto.productLinks : undefined,
      isActive: true,
      createdByName: actor?.name ?? undefined,
      updatedByName: actor?.name ?? undefined,
      updatedAt: new Date(),
    };
  },

  // --- Versjonshistorikk ---------------------------------------------------------------
  // Eldre versjoner ligger under Standardtekster/{id}/versions. De er et sikkerhetsnett:
  // klienten skriver dem rett før en endring lagres, og de eldste ryddes bort etter hvert.

  /** Legger tilstanden `prev` i historikken. Feiler stille for kalleren: lagring skal ikke stoppe av dette. */
  async archiveVersion(prev: StandardTekst, uid: string): Promise<void> {
    const col = versionsRef(prev.id);
    await addDoc(col, {
      title: prev.title,
      category: prev.category ?? "",
      content: prev.content,
      followUps: (prev.followUps ?? []).map((f) => ({ id: f.id, label: f.label })),
      updatedAtMs: prev.updatedAt instanceof Date ? prev.updatedAt.getTime() : 0,
      updatedByName: prev.updatedByName ?? null,
      savedAt: serverTimestamp(),
      savedAtMs: Date.now(),
      writtenByUid: uid,
    });
    const newest = await getDocs(query(col, orderBy("savedAtMs", "desc"), limit(MAX_STANDARDTEKST_VERSIONS + 1)));
    if (newest.size > MAX_STANDARDTEKST_VERSIONS) {
      await deleteDoc(newest.docs[newest.docs.length - 1].ref);
    }
  },

  /** De siste versjonene av en standardtekst, nyeste først. */
  async listVersions(id: string): Promise<StandardTekstVersion[]> {
    const snap = await getDocs(
      query(versionsRef(id), orderBy("savedAtMs", "desc"), limit(MAX_STANDARDTEKST_VERSIONS)),
    );
    const out: StandardTekstVersion[] = [];
    snap.docs.forEach((item) => {
      const data = item.data() as Record<string, unknown>;
      if (typeof data.title !== "string" || typeof data.content !== "string") return;
      const followUps: StandardTekstFollowUp[] = Array.isArray(data.followUps)
        ? (data.followUps as unknown[]).flatMap((f) => {
            const row = f as { id?: unknown; label?: unknown };
            return typeof row?.id === "string" && typeof row?.label === "string"
              ? [{ id: row.id, label: row.label }]
              : [];
          })
        : [];
      out.push({
        id: item.id,
        title: data.title,
        category: typeof data.category === "string" ? data.category : "",
        content: data.content,
        followUps,
        updatedAtMs: typeof data.updatedAtMs === "number" ? data.updatedAtMs : 0,
        updatedByName: typeof data.updatedByName === "string" ? data.updatedByName : undefined,
        savedAtMs: typeof data.savedAtMs === "number" ? data.savedAtMs : toMillis(data.savedAt),
      });
    });
    return out;
  },

  async remove(id: string): Promise<void> {
    const ref = doc(db, COL_NAME, id);
    await deleteDoc(ref);
  },

  async trackUsage(params: {
    uid: string;
    standardtekstId: string;
  }): Promise<void> {
    const { uid, standardtekstId } = params;

    const ref = doc(
      db,
      "users",
      uid,
      "standardtekstUsage",
      standardtekstId
    );

    await setDoc(
      ref,
      {
        clicks: increment(1),
        lastUsedAt: serverTimestamp(),
      },
      { merge: true }
    );
  },
};

export async function createStandardtekstForInteraction(params: {
  title: string;
  category?: string;
  content: string;
  interactionId: string;
  followUps: any[];
  actor?: StandardTekstActor;
}) {
  const colRef = collection(db, "Standardtekster");

  const newDoc: any = {
    title: params.title,
    category: params.category || undefined,
    content: params.content,
    followUps: params.followUps as any,
    isActive: true,
    interactionIds: [params.interactionId],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    createdByUid: params.actor?.uid ?? null,
    createdByName: params.actor?.name ?? null,
    updatedByUid: params.actor?.uid ?? null,
    updatedByName: params.actor?.name ?? null,
  };

  const docRef = await addDoc(colRef, newDoc);
  return docRef.id;
}

export async function updateStandardtekst(params: {
  standardtekstId: string;
  title: string;
  category?: string;
  content: string;
  followUps: any[];
  actor?: StandardTekstActor;
}) {
  await standardTeksterApi.update(params.standardtekstId, {
    title: params.title,
    category: params.category,
    content: params.content,
    followUps: params.followUps,
  }, params.actor);
}
