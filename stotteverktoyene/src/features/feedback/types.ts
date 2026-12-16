export const FEEDBACK_CATEGORIES = [
  { value: "bug", label: "Feil / bug" },
  { value: "feature", label: "Ny funksjon" },
  // Meldt fra preparatsøket når et preparat mangler i katalogen. Sendes ikke fra innspillskjemaet.
  { value: "preparat", label: "Mangler preparat" },
] as const;

/**
 * Statusløpet brukeren ser på sitt eget innspill. Eier styrer verdien fra
 * eiersiden; brukeren ser den samme etiketten på /innspill.
 */
export const FEEDBACK_STATUSES = [
  { value: "ikke_behandlet", label: "Ikke behandlet" },
  { value: "under_behandling", label: "Under behandling" },
  { value: "planlagt", label: "Planlagt" },
  // «ferdig_behandlet» ble opprinnelig vist som «Ferdig behandlet». Verdien beholdes i databasen.
  { value: "ferdig_behandlet", label: "Løst" },
  { value: "avvist", label: "Avvist" },
] as const;

/** Sidene brukeren kan knytte et innspill til. Verdien er ruten, slik at eier kan gå rett dit. */
export const FEEDBACK_PAGES = [
  { value: "/omeq", label: "OMEQ-beregning" },
  { value: "/lagerbeholdning", label: "Lagerbeholdning" },
  { value: "/standardtekster", label: "Standardtekster" },
  { value: "/interaksjoner", label: "Interaksjonssøk" },
  { value: "/produkt-og-rad", label: "Produkt og råd" },
  { value: "/anbrudd", label: "Innkjøp og anbrudd" },
  { value: "/tilbakemelding", label: "Notater" },
  { value: "/rekspert", label: "Rekspert" },
  { value: "__annet", label: "Annet / hele appen" },
] as const;

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number]["value"];
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number]["value"];
export type FeedbackPage = (typeof FEEDBACK_PAGES)[number]["value"];

/** Skjermbilde lagt ved et innspill. `path` brukes til sletting i Storage. */
export type FeedbackAttachment = {
  url: string;
  path: string;
};

export type Feedback = {
  id: string;
  message: string;
  category: FeedbackCategory;
  /** Ruten innspillet gjelder, eller "__annet". */
  pagePath: string;
  status: FeedbackStatus;
  /** Eiers svar – synlig for den som meldte inn. */
  ownerReply: string;
  createdByUid: string;
  createdByName: string;
  createdByEmail: string;
  attachments: FeedbackAttachment[];
  createdAtMs: number;
  updatedAtMs: number;
  /** Når avsenderen sist rettet teksten, eller null hvis den aldri er rettet. */
  editedAtMs: number | null;
  /** Siste kommentar fra en annen enn eier (0 = ingen), og hvem som skrev den. */
  lastCommentAtMs: number;
  lastCommentByUid: string;
  /** Brukere som har trykket «Gjelder meg også». Avsenderen står ikke her. */
  voterUids: string[];
  /** Id til endringen i «Hva er nytt» som løste saken, eller "" om ingen er knyttet til. */
  releaseId: string;
};

export type FeedbackComment = {
  id: string;
  /** «message» er en vanlig melding; «status» er en hendelse når eier endrer fremdriften. */
  kind: "message" | "status";
  /** Ny status når kind er «status». */
  status: FeedbackStatus | null;
  message: string;
  createdByUid: string;
  createdByName: string;
  /** Skrevet av eier – vises med eget merke. */
  isOwner: boolean;
  createdAtMs: number;
};

export type NewFeedbackInput = {
  message: string;
  category: FeedbackCategory;
  pagePath: string;
  /** Skjermbilder som lastes opp når innspillet sendes. */
  images?: File[];
};

export function feedbackCategoryLabel(value: string): string {
  return FEEDBACK_CATEGORIES.find((c) => c.value === value)?.label ?? "Innspill";
}

export function feedbackStatusLabel(value: string): string {
  return FEEDBACK_STATUSES.find((s) => s.value === value)?.label ?? "Ikke behandlet";
}

export function feedbackPageLabel(value: string): string {
  return FEEDBACK_PAGES.find((p) => p.value === value)?.label ?? value;
}

/** Kort forklaring av hva hver status betyr, vist som tooltip og i sidekolonnen. */
export const FEEDBACK_STATUS_HELP: Record<FeedbackStatus, string> = {
  ikke_behandlet: "Mottatt, men ikke sett på ennå.",
  under_behandling: "Eier jobber med saken og kan stille spørsmål i samtalen.",
  planlagt: "Besluttet gjort, men ikke påbegynt. Står i køen.",
  ferdig_behandlet: "Løst. Står det en endring ved saken, er den med i «Hva er nytt».",
  avvist: "Besluttet at det ikke gjøres. Begrunnelsen står i samtalen.",
};

/** Åpen = saken er ikke avgjort ennå. Løst og avvist regnes som lukket. */
export function isOpenStatus(status: FeedbackStatus): boolean {
  return status !== "ferdig_behandlet" && status !== "avvist";
}

/** Antall som har bekreftet at de har samme sak. Unike uid-er, uten avsenderen selv. */
export function voteCount(item: Pick<Feedback, "voterUids" | "createdByUid">): number {
  return new Set(item.voterUids.filter((uid) => uid !== item.createdByUid)).size;
}

/**
 * Siden i appen en rute tilhører («/standardtekster/…» → «/standardtekster»), eller null
 * når den ikke hører til en av sidene brukeren kan knytte et innspill til.
 */
export function feedbackPageFromPath(pathname: string): string | null {
  const match = FEEDBACK_PAGES.find(
    (p) => p.value !== "__annet" && (pathname === p.value || pathname.startsWith(`${p.value}/`))
  );
  return match ? match.value : null;
}

export const FEEDBACK_STATUS_COLOR: Record<FeedbackStatus, string> = {
  ikke_behandlet: "#8A8F98",
  under_behandling: "#FFA726",
  planlagt: "#4F8EF7",
  ferdig_behandlet: "#0E9F8E",
  avvist: "#C2575A",
};
