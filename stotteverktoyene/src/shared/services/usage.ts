import { doc, setDoc, serverTimestamp, increment, getDoc } from "firebase/firestore";
import { auth, db } from "../../firebase/firebase";

export type UsagePage =
  | "home"
  | "omeq"
  | "lagerbeholdning"
  | "standardtekster"
  | "interaksjoner"
  | "produktograd"
  | "profil"
  | "statistikk"
  | "produktskjema"
  | "tilbakemelding"
  | "anbrudd"
  | "rekspert"
  | "other";

export type UsageEventType =
  | "app_open"
  | "page_view"
  | "menu_click"
  | "standardtekst_open"
  | "standardtekst_copy"
  | "search_standardtekster";

const SESSION_TIMEOUT_MS = 30 * 60 * 1000;
const SESSION_LAST_ACTIVITY_KEY = "usage:last-activity-ms";
const SESSION_ID_KEY = "usage:session-id";

function getTodayKey(): string {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function mapEventToField(event: UsageEventType): string {
  switch (event) {
    case "app_open":
      return "opens";
    case "page_view":
      return "pageViews";
    case "menu_click":
      return "menuClicks";
    case "standardtekst_open":
      return "standardtekstOpens";
    case "standardtekst_copy":
      // «copies» telles for hele appen av installCopyTracking(); dette er bare standardtekster.
      return "standardtekstCopies";
    case "search_standardtekster":
      return "searches";
    default:
      return "events";
  }
}

// Cache the firstName lookup per uid for the session. Without this, every logUsage
// event (page_view, menu_click, …) triggered a fresh Firestore getDoc — dozens of
// redundant reads per session. The name is effectively static within a session.
const firstNameCache = new Map<string, Promise<string | undefined>>();

async function getFirstName(uid: string): Promise<string | undefined> {
  const cached = firstNameCache.get(uid);
  if (cached) return cached;

  const promise = (async () => {
    try {
      const snap = await getDoc(doc(db, "users", uid));
      if (!snap.exists()) return undefined;
      const data = snap.data() as any;
      const name = typeof data.firstName === "string" ? data.firstName.trim() : "";
      return name || undefined;
    } catch {
      // Don't cache failures — allow a retry on the next event.
      firstNameCache.delete(uid);
      return undefined;
    }
  })();

  firstNameCache.set(uid, promise);
  return promise;
}

export type UsageEventMetadata = {
  page?: UsagePage;
  pagePath?: string;
  targetPage?: UsagePage;
  standardtekstId?: string;
  searchLen?: number;
};

export function normalizeUsagePath(rawPath: string): string {
  const base = (rawPath || "").trim().toLowerCase();
  if (!base) return "/";

  const [noQuery] = base.split("?");
  const [noHash] = (noQuery || "/").split("#");
  let path = noHash.startsWith("/") ? noHash : `/${noHash}`;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

export function usagePathToCounterKey(path: string): string {
  const normalized = normalizeUsagePath(path);
  if (normalized === "/") return "root";

  return normalized
    .replace(/^\//, "")
    .replace(/\//g, "__")
    .replace(/[^a-z0-9_-]/g, "_")
    .slice(0, 120);
}

function ensureSession(nowMs: number): { sessionId: string; isNewSession: boolean } {
  if (typeof window === "undefined") {
    return { sessionId: `server-${nowMs}`, isNewSession: false };
  }

  const lastActivity = Number(window.localStorage.getItem(SESSION_LAST_ACTIVITY_KEY) ?? "0");
  const existingSessionId = window.localStorage.getItem(SESSION_ID_KEY);
  const isExpired = !Number.isFinite(lastActivity) || nowMs - lastActivity > SESSION_TIMEOUT_MS;
  const isNewSession = !existingSessionId || isExpired;
  const sessionId = isNewSession
    ? `${nowMs}-${Math.random().toString(36).slice(2, 8)}`
    : existingSessionId ?? `${nowMs}-${Math.random().toString(36).slice(2, 8)}`;

  window.localStorage.setItem(SESSION_LAST_ACTIVITY_KEY, String(nowMs));
  window.localStorage.setItem(SESSION_ID_KEY, sessionId);

  return { sessionId, isNewSession };
}

export async function logUsage(event: UsageEventType, data?: UsageEventMetadata) {
  const user = auth.currentUser;
  if (!user) return;

  const nowMs = Date.now();
  const { sessionId, isNewSession } = ensureSession(nowMs);
  const dateKey = getTodayKey();
  const field = mapEventToField(event);

  const userRef = doc(db, "usage_daily", dateKey, "users", user.uid);

  const standardtekstId = data?.standardtekstId;

  const firstName = await getFirstName(user.uid);

  // NB: setDoc() tolker ikke punktum i feltnavn som stier (det gjør bare updateDoc()). Et felt
  // som "pageViewsByPath.omeq" ville blitt lagret som ett toppnivåfelt med punktum i navnet.
  // Tellere per side/sti skrives derfor som nøstede kart, som merges riktig med merge: true.
  const meta: Record<string, unknown> = {};
  const userCounters: Record<string, unknown> = {
    eventCounts: { [event]: increment(1) },
  };

  if (data?.page) {
    meta.lastPage = data.page;
  }
  meta.lastSessionId = sessionId;

  if (data?.targetPage) {
    meta.lastTargetPage = data.targetPage;
  }

  if (typeof data?.searchLen === "number" && Number.isFinite(data.searchLen)) {
    meta.lastSearchLen = Math.max(0, Math.floor(data.searchLen));
  }

  if (standardtekstId) {
    // Store as "last opened" id only (bounded field count)
    meta.lastStandardtekstId = standardtekstId;
  }

  if (event === "page_view" && data?.page) {
    userCounters.pageViewsByPage = { [data.page]: increment(1) };

    const normalizedPath = normalizeUsagePath(data.pagePath ?? "/");
    const pathKey = usagePathToCounterKey(normalizedPath);
    userCounters.pageViewsByPath = { [pathKey]: increment(1) };
    meta.pathLabels = { [pathKey]: normalizedPath };
  }

  if (isNewSession) {
    userCounters.sessions = increment(1);
  }

  if (event === "menu_click" && data?.targetPage) {
    userCounters.menuClicksByPage = { [data.targetPage]: increment(1) };
  }

  // Per-tekst-tellere. Åpninger og kopieringer holdes i separate felt slik at
  // rangeringen kan bruke kopi som "faktisk brukt"-signal, mens åpning bare
  // forteller at teksten ble sett på.
  const perTextId =
    standardtekstId && (event === "standardtekst_open" || event === "standardtekst_copy")
      ? standardtekstId
      : null;

  const perTextField = event === "standardtekst_copy" ? "copies" : "opens";

  const standardtekstRef = perTextId
    ? doc(db, "usage_daily", dateKey, "standardtekster", perTextId)
    : null;

  const standardtekstUserRef = perTextId
    ? doc(db, "usage_daily", dateKey, "users", user.uid, "standardtekster", perTextId)
    : null;

  try {
    await Promise.all([
      setDoc(
        userRef,
        {
          uid: user.uid,
          ...(firstName ? { firstName } : {}),
          [field]: increment(1),
          ...userCounters,
          ...meta,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      ),
      ...(standardtekstRef
        ? [
            setDoc(
              standardtekstRef,
              {
                [perTextField]: increment(1),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ),
          ]
        : []),
      ...(standardtekstUserRef
        ? [
            setDoc(
              standardtekstUserRef,
              {
                [perTextField]: increment(1),
                updatedAt: serverTimestamp(),
              },
              { merge: true }
            ),
          ]
        : []),
    ]);
  } catch (error) {
    // Usage logging should never break the user flow.
    // eslint-disable-next-line no-console
    console.warn("[usage] Kunne ikke logge bruk:", error);
  }
}


// ---------------------------------------------------------------------------------------
// Detaljert bruk: hva brukerne ser på og kopierer.
//
// Alt skrives som nøstede kart i samme dagsdokument som logUsage (usage_daily/{dato}/users/{uid}),
// så Firestore-reglene trenger ingen endring og statistikksiden får dataene uten ekstra lesinger.
//   actionCounts.<funksjon>.<handling>   teller handlinger per funksjon
//   items.<funksjon>__<id>               teller visninger/kopieringer av ett enkeltelement
//   copiesByPath.<sti>                   kopieringer per side
// Det logges aldri fritekst brukeren har skrevet (søketekster, notater, kundeopplysninger).
// Bare identifikatorer og navn på ting fra kataloger (produkter, tekster, legemidler) logges.
// ---------------------------------------------------------------------------------------

const MAX_LABEL_LENGTH = 80;

export function usagePageFromPath(pathname: string): UsagePage {
  const p = normalizeUsagePath(pathname);
  if (p === "/") return "home";
  if (p.startsWith("/omeq")) return "omeq";
  if (p.startsWith("/lagerbeholdning")) return "lagerbeholdning";
  if (p.startsWith("/standardtekster")) return "standardtekster";
  if (p.startsWith("/interaksjoner")) return "interaksjoner";
  if (p.startsWith("/produkt-og-rad")) return "produktograd";
  if (p.startsWith("/profil")) return "profil";
  if (p.startsWith("/statistikk")) return "statistikk";
  if (p.startsWith("/produktskjema")) return "produktskjema";
  if (p.startsWith("/tilbakemelding")) return "tilbakemelding";
  if (p.startsWith("/anbrudd")) return "anbrudd";
  if (p.startsWith("/rekspert")) return "rekspert";
  return "other";
}

function itemKeyFor(feature: UsagePage, itemId: string): string {
  const safe = itemId.trim().replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
  return `${feature}__${safe || "ukjent"}`;
}

async function writeDailyUserDoc(fields: Record<string, unknown>) {
  const user = auth.currentUser;
  if (!user) return;

  const firstName = await getFirstName(user.uid);

  try {
    await setDoc(
      doc(db, "usage_daily", getTodayKey(), "users", user.uid),
      {
        uid: user.uid,
        ...(firstName ? { firstName } : {}),
        ...fields,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    // Usage logging should never break the user flow.
    console.warn("[usage] Kunne ikke logge bruk:", error);
  }
}

/** Teller en handling i en funksjon, for eksempel logAction("omeq", "beregning"). */
export function logAction(feature: UsagePage, action: string) {
  return writeDailyUserDoc({ actionCounts: { [feature]: { [action]: increment(1) } } });
}

/**
 * Teller at et enkeltelement ble sett på ("view") eller kopiert ("copy"), med et navn som kan
 * vises i statistikken. Kopieringer telles ellers av installCopyTracking(), så "copy" her
 * oppdaterer bare elementet og teller ikke kopieringen en gang til.
 */
export function logItem(feature: UsagePage, action: "view" | "copy", itemId: string, label?: string) {
  if (!itemId) return Promise.resolve();

  const cleanLabel = (label ?? "").trim().slice(0, MAX_LABEL_LENGTH);
  const fields: Record<string, unknown> = {
    items: {
      [itemKeyFor(feature, itemId)]: {
        feature,
        ...(cleanLabel ? { label: cleanLabel } : {}),
        [action]: increment(1),
      },
    },
  };

  if (action !== "copy") {
    fields.actionCounts = { [feature]: { [action]: increment(1) } };
  }

  return writeDailyUserDoc(fields);
}

let copyTrackingInstalled = false;

function recordCopy() {
  if (typeof window === "undefined") return;
  const feature = usagePageFromPath(window.location.pathname);
  const path = normalizeUsagePath(window.location.pathname);
  const pathKey = usagePathToCounterKey(path);

  void writeDailyUserDoc({
    copies: increment(1),
    actionCounts: { [feature]: { copy: increment(1) } },
    copiesByPath: { [pathKey]: increment(1) },
    pathLabels: { [pathKey]: path },
  });
}

/**
 * Teller hver vellykkede kopiering til utklippstavlen i hele appen (navigator.clipboard), per side.
 * Innholdet som kopieres leses aldri. Kalles én gang når appen starter.
 */
export function installCopyTracking() {
  if (copyTrackingInstalled || typeof navigator === "undefined" || !navigator.clipboard) return;
  copyTrackingInstalled = true;

  const clipboard = navigator.clipboard;
  const wrap = (name: "writeText" | "write") => {
    const original = clipboard[name]?.bind(clipboard) as ((...args: unknown[]) => Promise<void>) | undefined;
    if (!original) return;
    (clipboard as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
      const result = original(...args);
      result.then(recordCopy, () => undefined);
      return result;
    };
  };

  wrap("writeText");
  wrap("write");
}
