// Kun dev: minnebasert innspillslager som erstatter Firestore når fake admin (VITE_DEV_ADMIN)
// er på og det ikke finnes noen Firebase-bruker. Alt lever bare i nettleserminnet og
// nullstilles ved reload. Ingenting skrives til Firestore eller Storage. Alt er oppdiktet.
import { DEV_MOCK_UID, DEV_MOCK_USERS } from "../../../app/auth/devMockData";
import type {
  Feedback,
  FeedbackAttachment,
  FeedbackComment,
  FeedbackStatus,
  NewFeedbackInput,
} from "../types";

type Author = { uid: string; name: string; email: string };
type Person = { uid: string; name: string };
type SeenDoc = "feedbackSeen" | "feedbackOwnerSeen";

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const STATUS_LABELS: Record<FeedbackStatus, string> = {
  ikke_behandlet: "Ikke behandlet",
  under_behandling: "Under behandling",
  planlagt: "Planlagt",
  ferdig_behandlet: "Løst",
  avvist: "Avvist",
};

function userByUid(uid: string) {
  const u = DEV_MOCK_USERS.find((x) => x.uid === uid);
  return { name: u?.firstName ?? "Ukjent", email: u?.email ?? "" };
}

function seedFeedback(
  id: string,
  uid: string,
  fields: Pick<Feedback, "message" | "category" | "pagePath" | "status"> &
    Partial<Pick<Feedback, "ownerReply" | "lastCommentAtMs" | "lastCommentByUid" | "voterUids" | "releaseId">> & {
      ageMs: number;
    }
): Feedback {
  const { name, email } = userByUid(uid);
  const createdAtMs = Date.now() - fields.ageMs;
  return {
    id,
    message: fields.message,
    category: fields.category,
    pagePath: fields.pagePath,
    status: fields.status,
    ownerReply: fields.ownerReply ?? "",
    createdByUid: uid,
    createdByName: name,
    createdByEmail: email,
    attachments: [],
    createdAtMs,
    updatedAtMs: Math.max(createdAtMs, fields.lastCommentAtMs ?? 0),
    editedAtMs: null,
    lastCommentAtMs: fields.lastCommentAtMs ?? 0,
    lastCommentByUid: fields.lastCommentByUid ?? "",
    voterUids: fields.voterUids ?? [],
    releaseId: fields.releaseId ?? "",
  };
}

function seedComment(
  id: string,
  uid: string,
  ageMs: number,
  message: string,
  extra: Partial<FeedbackComment> = {}
): FeedbackComment {
  return {
    id,
    kind: "message",
    status: null,
    message,
    createdByUid: uid,
    createdByName: uid === DEV_MOCK_UID ? "Dev" : userByUid(uid).name,
    isOwner: uid === DEV_MOCK_UID,
    createdAtMs: Date.now() - ageMs,
    ...extra,
  };
}

let feedbacks: Feedback[] = [
  seedFeedback("mock-fb-1", "mock-user-1", {
    message:
      "Kopier-knappen gir tom tekst når jeg har krysset av flere setninger i en standardtekst med nestede [[ ]]-valg.",
    category: "bug",
    pagePath: "/standardtekster",
    status: "ikke_behandlet",
    ageMs: 3 * HOUR,
    lastCommentAtMs: Date.now() - 40 * MIN,
    lastCommentByUid: "mock-user-1",
    voterUids: ["mock-user-2", "mock-user-3", "mock-rekspert-2"],
  }),
  seedFeedback("mock-fb-2", "mock-rekspert-1", {
    message: "Kunne interaksjonssøket foreslått alternative legemidler direkte i resultatet?",
    category: "feature",
    pagePath: "/interaksjoner",
    status: "under_behandling",
    ownerReply: "Vi ser på dette i neste runde.",
    ageMs: 2 * DAY,
    lastCommentAtMs: Date.now() - 1 * DAY,
    lastCommentByUid: DEV_MOCK_UID,
  }),
  seedFeedback("mock-fb-3", "mock-user-2", {
    message: "OMEQ-beregningen runder av til ett desimal i vedtaksoppsummeringen. Det bør være to.",
    category: "bug",
    pagePath: "/omeq",
    status: "ferdig_behandlet",
    ownerReply: "Rettet.",
    ageMs: 6 * DAY,
    releaseId: "2026-12-05",
    voterUids: ["mock-user-1"],
  }),
  seedFeedback("mock-fb-4", "mock-user-3", {
    message: "Kan lagerbeholdning la meg velge egendefinert periode, ikke bare faste uker?",
    category: "feature",
    pagePath: "/lagerbeholdning",
    status: "planlagt",
    ageMs: 9 * HOUR,
    voterUids: ["mock-user-4"],
  }),
  seedFeedback("mock-fb-7", "mock-user-4", {
    message: "Kan menyen få grønn farge i stedet for lilla?",
    category: "feature",
    pagePath: "__annet",
    status: "avvist",
    ageMs: 8 * DAY,
  }),
  seedFeedback("mock-fb-5", "mock-user-4", {
    message: "Menyen blir liggende åpen på mobil etter at jeg har valgt et verktøy.",
    category: "bug",
    pagePath: "__annet",
    status: "under_behandling",
    ageMs: 4 * DAY,
  }),
  seedFeedback("mock-fb-6", DEV_MOCK_UID, {
    message: "Mitt eget testinnspill: sjekk at «Mine»-filteret på /innspill viser denne.",
    category: "feature",
    pagePath: "/produkt-og-rad",
    status: "ikke_behandlet",
    ageMs: 20 * MIN,
  }),
];

let comments: Record<string, FeedbackComment[]> = {
  "mock-fb-7": [
    seedComment("c5", DEV_MOCK_UID, 7 * DAY, "Fargene følger Farmasiets profil, så dette gjør vi ikke."),
    seedComment("c6", DEV_MOCK_UID, 7 * DAY, "Satte status til Avvist", { kind: "status", status: "avvist" }),
  ],
  "mock-fb-1": [
    seedComment("c1", "mock-user-1", 40 * MIN, "Skjer særlig i «Svar til kunde»-tekstene med flere nivåer."),
  ],
  "mock-fb-2": [
    seedComment("c2", DEV_MOCK_UID, 1 * DAY + 2 * HOUR, "Takk, godt forslag! Jeg tar det med videre."),
    seedComment("c3", DEV_MOCK_UID, 1 * DAY, "Satte status til Under behandling", {
      kind: "status",
      status: "under_behandling",
    }),
  ],
  "mock-fb-3": [
    seedComment("c4", DEV_MOCK_UID, 5 * DAY, "Satte status til Ferdig", { kind: "status", status: "ferdig_behandlet" }),
  ],
};

const seen: Record<SeenDoc, number> = { feedbackSeen: 0, feedbackOwnerSeen: 0 };

const listeners = new Set<() => void>();
function emit() {
  for (const l of [...listeners]) l();
}

function subscribe(read: () => void): () => void {
  listeners.add(read);
  // Første levering kommer asynkront, som med onSnapshot.
  queueMicrotask(() => {
    if (listeners.has(read)) read();
  });
  return () => {
    listeners.delete(read);
  };
}

function touch(id: string, patch: Partial<Feedback>) {
  feedbacks = feedbacks.map((f) => (f.id === id ? { ...f, ...patch } : f));
}

let counter = 0;
function nextId(prefix: string) {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter}`;
}

export const devMockFeedback = {
  subscribeAll(onData: (items: Feedback[]) => void): () => void {
    return subscribe(() => onData([...feedbacks].sort((a, b) => b.createdAtMs - a.createdAtMs)));
  },

  subscribeMine(uid: string, onData: (items: Feedback[]) => void): () => void {
    return subscribe(() => onData(feedbacks.filter((f) => f.createdByUid === uid)));
  },

  subscribeSeenAt(onData: (seenAtMs: number) => void, docId: SeenDoc): () => void {
    return subscribe(() => onData(seen[docId]));
  },

  markSeen(docId: SeenDoc) {
    seen[docId] = Date.now();
    emit();
  },

  subscribeComments(feedbackId: string, onData: (items: FeedbackComment[]) => void): () => void {
    return subscribe(() =>
      onData([...(comments[feedbackId] ?? [])].sort((a, b) => a.createdAtMs - b.createdAtMs))
    );
  },

  submit(input: NewFeedbackInput, author: Author) {
    const now = Date.now();
    const attachments: FeedbackAttachment[] = (input.images ?? []).map((file, i) => ({
      url: URL.createObjectURL(file),
      path: `mock/${now}-${i}`,
    }));
    feedbacks = [
      {
        id: nextId("mock-fb"),
        message: input.message.trim(),
        category: input.category,
        pagePath: input.pagePath,
        status: "ikke_behandlet",
        ownerReply: "",
        createdByUid: author.uid,
        createdByName: author.name,
        createdByEmail: author.email,
        attachments,
        createdAtMs: now,
        updatedAtMs: now,
        editedAtMs: null,
        lastCommentAtMs: 0,
        lastCommentByUid: "",
        voterUids: [],
        releaseId: "",
      },
      ...feedbacks,
    ];
    emit();
  },

  changeStatus(id: string, status: FeedbackStatus, owner: Person) {
    touch(id, { status, updatedAtMs: Date.now() });
    devMockFeedback.addCommentRaw(id, {
      kind: "status",
      status,
      message: `Satte status til ${STATUS_LABELS[status]}`,
      createdByUid: owner.uid,
      createdByName: owner.name,
      isOwner: true,
    });
  },

  addComment(id: string, message: string, author: Person, asOwner: boolean, event?: { status: FeedbackStatus }) {
    devMockFeedback.addCommentRaw(id, {
      kind: event ? "status" : "message",
      status: event ? event.status : null,
      message: message.trim(),
      createdByUid: author.uid,
      createdByName: author.name,
      isOwner: asOwner,
    });
    const now = Date.now();
    touch(id, asOwner ? { updatedAtMs: now } : { lastCommentAtMs: now, lastCommentByUid: author.uid });
    emit();
  },

  addCommentRaw(id: string, data: Omit<FeedbackComment, "id" | "createdAtMs">) {
    comments = {
      ...comments,
      [id]: [...(comments[id] ?? []), { ...data, id: nextId("c"), createdAtMs: Date.now() }],
    };
    emit();
  },

  removeComment(feedbackId: string, commentId: string) {
    comments = { ...comments, [feedbackId]: (comments[feedbackId] ?? []).filter((c) => c.id !== commentId) };
    emit();
  },

  toggleVote(id: string, uid: string, vote: boolean) {
    const item = feedbacks.find((f) => f.id === id);
    if (!item) return;
    const others = item.voterUids.filter((u) => u !== uid);
    touch(id, { voterUids: vote ? [...others, uid] : others });
    emit();
  },

  setRelease(id: string, releaseId: string) {
    touch(id, { releaseId, updatedAtMs: Date.now() });
    emit();
  },

  setOwnerReply(id: string, ownerReply: string) {
    touch(id, { ownerReply, updatedAtMs: Date.now() });
    emit();
  },

  updateMessage(id: string, message: string) {
    touch(id, { message: message.trim(), editedAtMs: Date.now() });
    emit();
  },

  remove(id: string) {
    feedbacks = feedbacks.filter((f) => f.id !== id);
    comments = Object.fromEntries(Object.entries(comments).filter(([key]) => key !== id));
    emit();
  },
};
