import {
  addDoc,
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";

import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";

import { auth, db, storage } from "../../../firebase/firebase";
import { DEV_ADMIN } from "../../../app/auth/useAuthUser";
import { devMockFeedback } from "./devMockFeedback";
import { compressImage, FEEDBACK_MAX_IMAGES } from "../utils/image";
import type {
  Feedback,
  FeedbackAttachment,
  FeedbackComment,
  FeedbackStatus,
  NewFeedbackInput,
} from "../types";
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from "../types";

/** Firestore tillater maks 500 skrivinger i én batch. Litt margin for innspillet selv. */
const BATCH_LIMIT = 450;

export const FEEDBACKS_COLLECTION = "feedbacks";

// Kun dev: fake admin uten Firebase-bruker bruker et minnelager i stedet for Firestore.
const isDevMock = () => DEV_ADMIN && !auth.currentUser;

/** Firestore-grensen ligger langt høyere, men lange innspill blir uleselige i lista. */
export const FEEDBACK_MAX_LENGTH = 2000;
export const FEEDBACK_REPLY_MAX_LENGTH = 2000;

type Author = {
  uid: string;
  name: string;
  email: string;
};

function toMillis(value: unknown): number {
  const candidate = value as { toMillis?: () => number; seconds?: number } | null;
  if (candidate && typeof candidate.toMillis === "function") return candidate.toMillis();
  if (candidate && typeof candidate.seconds === "number") return candidate.seconds * 1000;
  return 0;
}

function asCategory(value: unknown): Feedback["category"] {
  const match = FEEDBACK_CATEGORIES.find((c) => c.value === value);
  return match ? match.value : "feature";
}

function asStatus(value: unknown): FeedbackStatus {
  const match = FEEDBACK_STATUSES.find((s) => s.value === value);
  return match ? match.value : "ikke_behandlet";
}

function asAttachments(value: unknown): FeedbackAttachment[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const candidate = entry as { url?: unknown; path?: unknown } | null;
    return candidate && typeof candidate.url === "string" && typeof candidate.path === "string"
      ? [{ url: candidate.url, path: candidate.path }]
      : [];
  });
}

function mapFeedback(id: string, data: Record<string, unknown>): Feedback {
  // createdAt er null i det lokale snapshotet rett etter skriving (serverTimestamp
  // er ikke bekreftet ennå). Vi faller da tilbake til updatedAt, ellers 0.
  const createdAtMs = toMillis(data.createdAt) || toMillis(data.updatedAt);

  return {
    id,
    message: String(data.message ?? ""),
    category: asCategory(data.category),
    pagePath: String(data.pagePath ?? ""),
    status: asStatus(data.status),
    ownerReply: String(data.ownerReply ?? ""),
    createdByUid: String(data.createdByUid ?? ""),
    createdByName: String(data.createdByName ?? ""),
    createdByEmail: String(data.createdByEmail ?? ""),
    attachments: asAttachments(data.attachments),
    createdAtMs,
    updatedAtMs: toMillis(data.updatedAt) || createdAtMs,
    editedAtMs: toMillis(data.editedAt) || null,
    lastCommentAtMs: toMillis(data.lastCommentAt),
    lastCommentByUid: String(data.lastCommentByUid ?? ""),
    voterUids: Array.isArray(data.voterUids)
      ? data.voterUids.filter((uid): uid is string => typeof uid === "string")
      : [],
    releaseId: typeof data.releaseId === "string" ? data.releaseId : "",
  };
}

function mapComment(id: string, data: Record<string, unknown>): FeedbackComment {
  return {
    id,
    kind: data.kind === "status" ? "status" : "message",
    status: data.kind === "status" ? asStatus(data.status) : null,
    message: String(data.message ?? ""),
    createdByUid: String(data.createdByUid ?? ""),
    createdByName: String(data.createdByName ?? ""),
    isOwner: data.isOwner === true,
    createdAtMs: toMillis(data.createdAt),
  };
}

export const FEEDBACK_COMMENT_MAX_LENGTH = 1000;

type SeenDoc = "feedbackSeen" | "feedbackOwnerSeen";

const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  ikke_behandlet: "Ikke behandlet",
  under_behandling: "Under behandling",
  planlagt: "Planlagt",
  ferdig_behandlet: "Løst",
  avvist: "Avvist",
};

/**
 * Rekkefølge i lista: ikke behandlet øverst, så under behandling, og ferdig
 * behandlet nederst. Innenfor hver gruppe kommer nyeste innspill først.
 */
const STATUS_RANK: Record<FeedbackStatus, number> = {
  ikke_behandlet: 0,
  under_behandling: 1,
  planlagt: 2,
  ferdig_behandlet: 3,
  avvist: 4,
};

export function sortFeedbacks(items: Feedback[]): Feedback[] {
  return [...items].sort(
    (a, b) => STATUS_RANK[a.status] - STATUS_RANK[b.status] || b.createdAtMs - a.createdAtMs
  );
}

type Actor = { uid: string; name: string };

/** Statushendelse i samtalen. Teksten er en reserve; visningen bruker statusfeltet. */
function statusEvent(status: FeedbackStatus, owner: Actor) {
  return {
    message: `Satte status til ${FEEDBACK_STATUS_LABELS[status]}`,
    createdByUid: owner.uid,
    createdByName: owner.name,
    isOwner: true,
    kind: "status" as const,
    status,
    createdAt: serverTimestamp(),
  };
}

function ownerMessage(text: string, owner: Actor) {
  return {
    message: text.trim().slice(0, FEEDBACK_COMMENT_MAX_LENGTH),
    createdByUid: owner.uid,
    createdByName: owner.name,
    isOwner: true,
    createdAt: serverTimestamp(),
  };
}

export const feedbackApi = {
  async submit(input: NewFeedbackInput, author: Author): Promise<void> {
    if (isDevMock()) return devMockFeedback.submit(input, author);
    // Bildene lastes opp først (komprimert), og lenkene lagres sammen med innspillet.
    // Feiler lagringen av innspillet, ryddes de opplastede bildene bort igjen.
    const attachments: FeedbackAttachment[] = [];
    try {
      const images = (input.images ?? []).slice(0, FEEDBACK_MAX_IMAGES);
      for (const [index, file] of images.entries()) {
        const blob = await compressImage(file);
        const random = Math.random().toString(36).slice(2, 10);
        const path = `feedback/${author.uid}/${Date.now()}-${index}-${random}.jpg`;
        const fileRef = ref(storage, path);
        await uploadBytes(fileRef, blob, { contentType: "image/jpeg" });
        attachments.push({ url: await getDownloadURL(fileRef), path });
      }

      await addDoc(collection(db, FEEDBACKS_COLLECTION), {
        message: input.message.trim().slice(0, FEEDBACK_MAX_LENGTH),
        category: input.category,
        pagePath: input.pagePath,
        status: "ikke_behandlet",
        ownerReply: "",
        createdByUid: author.uid,
        createdByName: author.name,
        createdByEmail: author.email,
        attachments,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      await Promise.all(
        attachments.map((att) => deleteObject(ref(storage, att.path)).catch(() => undefined))
      );
      throw error;
    }
  },

  /** Alle innspill, nyeste først. Alle aktive medlemmer har leserett. */
  subscribeAll(
    onData: (items: Feedback[]) => void,
    onError: (error: unknown) => void
  ): () => void {
    if (isDevMock()) return devMockFeedback.subscribeAll((items) => onData(sortFeedbacks(items)));
    return onSnapshot(
      query(collection(db, FEEDBACKS_COLLECTION), orderBy("createdAt", "desc")),
      (snap) =>
        onData(
          sortFeedbacks(snap.docs.map((d) => mapFeedback(d.id, d.data() as Record<string, unknown>)))
        ),
      onError
    );
  },

  /** Brukerens egne innspill. Brukes til å varsle om svar og statusendringer fra eier. */
  subscribeMine(
    uid: string,
    onData: (items: Feedback[]) => void,
    onError: (error: unknown) => void
  ): () => void {
    if (isDevMock()) return devMockFeedback.subscribeMine(uid, onData);
    return onSnapshot(
      query(collection(db, FEEDBACKS_COLLECTION), where("createdByUid", "==", uid)),
      (snap) =>
        onData(snap.docs.map((d) => mapFeedback(d.id, d.data() as Record<string, unknown>))),
      onError
    );
  },

  /**
   * Tidspunktet brukeren sist så innspillsiden – lagres i brukerens egne innstillinger.
   * Eier har sitt eget tidspunkt («feedbackOwnerSeen») for innspill og kommentarer fra andre.
   */
  subscribeSeenAt(
    uid: string,
    onData: (seenAtMs: number) => void,
    onError: (error: unknown) => void,
    docId: SeenDoc = "feedbackSeen"
  ): () => void {
    if (isDevMock()) return devMockFeedback.subscribeSeenAt(onData, docId);
    return onSnapshot(
      doc(db, "users", uid, "preferences", docId),
      (snap) => onData(toMillis(snap.data()?.seenAt)),
      onError
    );
  },

  async markSeen(uid: string, docId: SeenDoc = "feedbackSeen"): Promise<void> {
    if (isDevMock()) return devMockFeedback.markSeen(docId);
    await setDoc(
      doc(db, "users", uid, "preferences", docId),
      { seenAt: serverTimestamp() },
      { merge: true }
    );
  },

  /**
   * Eier setter ny status. Endringen skrives også som en hendelse i samtalen, så
   * avsenderen ser fremdriften med dato («Eier satte status til Under behandling»).
   */
  async changeStatus(
    id: string,
    status: FeedbackStatus,
    owner: { uid: string; name: string }
  ): Promise<void> {
    if (isDevMock()) return devMockFeedback.changeStatus(id, status, owner);
    // Status og hendelse skrives i én batch: enten får saken både ny status og en hendelse i
    // samtalen, eller ingen av delene.
    const batch = writeBatch(db);
    batch.update(doc(db, FEEDBACKS_COLLECTION, id), { status, updatedAt: serverTimestamp() });
    batch.set(doc(collection(db, FEEDBACKS_COLLECTION, id, "comments")), statusEvent(status, owner));
    await batch.commit();
  },

  /** Eier svarer, og setter eventuelt ny status i samme handling. */
  async ownerReply(
    id: string,
    text: string,
    status: FeedbackStatus | null,
    owner: { uid: string; name: string }
  ): Promise<void> {
    if (isDevMock()) {
      if (text.trim()) await devMockFeedback.addComment(id, text.slice(0, FEEDBACK_COMMENT_MAX_LENGTH), owner, true);
      if (status) await devMockFeedback.changeStatus(id, status, owner);
      return;
    }
    // Svar og statusendring i én batch. Før ble de skrevet hver for seg, så en feil midtveis
    // kunne gi et svar uten statusendring, og et nytt forsøk la inn svaret to ganger.
    if (!text.trim() && !status) return;
    const batch = writeBatch(db);
    const comments = collection(db, FEEDBACKS_COLLECTION, id, "comments");
    if (text.trim()) batch.set(doc(comments), ownerMessage(text, owner));
    if (status) batch.set(doc(comments), statusEvent(status, owner));
    batch.update(doc(db, FEEDBACKS_COLLECTION, id), {
      ...(status ? { status } : {}),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  },

  /**
   * «Gjelder meg også»: legger til eller fjerner brukerens uid på innspillet. Berører ikke
   * updatedAt, så avsender og eier ikke varsles om stemmer.
   */
  async toggleVote(id: string, uid: string, vote: boolean): Promise<void> {
    if (isDevMock()) return devMockFeedback.toggleVote(id, uid, vote);
    await updateDoc(doc(db, FEEDBACKS_COLLECTION, id), {
      voterUids: vote ? arrayUnion(uid) : arrayRemove(uid),
    });
  },

  /** Eier knytter saken til endringen i «Hva er nytt» som løste den. Tom streng fjerner koblingen. */
  async setRelease(id: string, releaseId: string): Promise<void> {
    if (isDevMock()) return devMockFeedback.setRelease(id, releaseId);
    await updateDoc(doc(db, FEEDBACKS_COLLECTION, id), { releaseId, updatedAt: serverTimestamp() });
  },

  async setOwnerReply(id: string, ownerReply: string): Promise<void> {
    if (isDevMock()) return devMockFeedback.setOwnerReply(id, ownerReply.slice(0, FEEDBACK_REPLY_MAX_LENGTH));
    await updateDoc(doc(db, FEEDBACKS_COLLECTION, id), {
      ownerReply: ownerReply.slice(0, FEEDBACK_REPLY_MAX_LENGTH),
      updatedAt: serverTimestamp(),
    });
  },

  /** Avsenderen retter teksten i sitt eget innspill. */
  async updateMessage(id: string, message: string): Promise<void> {
    if (isDevMock()) return devMockFeedback.updateMessage(id, message.slice(0, FEEDBACK_MAX_LENGTH));
    await updateDoc(doc(db, FEEDBACKS_COLLECTION, id), {
      message: message.trim().slice(0, FEEDBACK_MAX_LENGTH),
      editedAt: serverTimestamp(),
    });
  },

  /** Kommentarene under et innspill, eldste først. */
  subscribeComments(
    feedbackId: string,
    onData: (items: FeedbackComment[]) => void,
    onError: (error: unknown) => void
  ): () => void {
    if (isDevMock()) return devMockFeedback.subscribeComments(feedbackId, onData);
    return onSnapshot(
      query(
        collection(db, FEEDBACKS_COLLECTION, feedbackId, "comments"),
        orderBy("createdAt", "asc")
      ),
      (snap) =>
        onData(snap.docs.map((d) => mapComment(d.id, d.data() as Record<string, unknown>))),
      onError
    );
  },

  /**
   * Legger til en kommentar. Når eier kommenterer, oppdateres innspillets updatedAt, så
   * avsenderen får varsel om at det har skjedd noe.
   */
  async addComment(
    feedbackId: string,
    message: string,
    author: { uid: string; name: string },
    asOwner: boolean,
    event?: { status: FeedbackStatus }
  ): Promise<void> {
    if (isDevMock()) {
      return devMockFeedback.addComment(
        feedbackId,
        message.slice(0, FEEDBACK_COMMENT_MAX_LENGTH),
        author,
        asOwner,
        event
      );
    }
    // Kommentaren og varselfeltet på innspillet skrives i én batch, så en kommentar aldri blir
    // liggende uten at eier eller avsender får beskjed.
    const batch = writeBatch(db);
    batch.set(doc(collection(db, FEEDBACKS_COLLECTION, feedbackId, "comments")), {
      message: message.trim().slice(0, FEEDBACK_COMMENT_MAX_LENGTH),
      createdByUid: author.uid,
      createdByName: author.name,
      isOwner: asOwner,
      ...(event ? { kind: "status", status: event.status } : {}),
      createdAt: serverTimestamp(),
    });
    batch.update(
      doc(db, FEEDBACKS_COLLECTION, feedbackId),
      asOwner
        ? { updatedAt: serverTimestamp() }
        : // Gir eier (og avsenderen) varsel om at noen har kommentert.
          { lastCommentAt: serverTimestamp(), lastCommentByUid: author.uid }
    );
    await batch.commit();
  },

  async removeComment(feedbackId: string, commentId: string): Promise<void> {
    if (isDevMock()) return devMockFeedback.removeComment(feedbackId, commentId);
    await deleteDoc(doc(db, FEEDBACKS_COLLECTION, feedbackId, "comments", commentId));
  },

  /** Sletter innspillet, kommentarene og de vedlagte bildene (bildene på beste forsøk). */
  async remove(id: string, attachments: FeedbackAttachment[] = []): Promise<void> {
    if (isDevMock()) return devMockFeedback.remove(id);
    const comments = await getDocs(collection(db, FEEDBACKS_COLLECTION, id, "comments"));
    // Kommentarene slettes først (i biter om nødvendig), og til slutt innspillet sammen med
    // resten, så innspillet aldri blir stående igjen uten sine kommentarer.
    const refs = comments.docs.map((c) => c.ref);
    while (refs.length > BATCH_LIMIT) {
      const chunk = writeBatch(db);
      refs.splice(0, BATCH_LIMIT).forEach((r) => chunk.delete(r));
      await chunk.commit();
    }
    const last = writeBatch(db);
    refs.forEach((r) => last.delete(r));
    last.delete(doc(db, FEEDBACKS_COLLECTION, id));
    await last.commit();
    await Promise.all(
      attachments.map((att) => deleteObject(ref(storage, att.path)).catch(() => undefined))
    );
  },
};
