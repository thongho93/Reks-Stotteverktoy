import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import StandardTekstSidebar from "../components/StandardTekstSidebar";
import StandardTekstContent from "../components/StandardTekstContent";
import { standardTeksterApi } from "../services/standardTeksterApi";
import { useAuthUser } from "../../../app/auth/Auth";
import { useAutoVnrPreference } from "../../../shared/hooks/useAutoVnrPreference";
import AddIcon from "@mui/icons-material/Add";
import CheckIcon from "@mui/icons-material/Check";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ErrorOutlineIcon from "@mui/icons-material/ErrorOutline";
import {
  formatPreparatList,
  formatPreparatRowText,
  getAltGroupCount,
  getDoseringTokenIndices,
  getFritekstTokenIndices,
  getOptionalGroupCount,
  getOptionalGroupIndicesWithDosering,
  getTallTokenIndices,
  migrateLegacyClockTallTokens,
  replaceAltGroups,
  replaceDoseringTokenByIndex,
  replaceFritekstTokenByIndex,
  replaceOptionalGroups,
  replaceNextPreparatToken,
  replaceKlokkeslettDagTokens,
  stripKlokkenPrefixBeforeToken,
  replacePakkeTokens,
  replaceTallTokenByIndex,
  templateHasAltToken,
  replaceDatoMndTokens,
  replaceDatoTokens,
  templateHasDatoMndToken,
  templateHasDatoToken,
  templateHasDoseringToken,
  templateHasFritekstToken,
  templateHasKlokkeslettDagToken,
  templateHasTallToken,
  tokenRegex,
  tokenRegexSource,
  usePreparatRows,
} from "../utils/preparat";
import {
  CLOCK_TALL_OPTIONS,
  DURING_DAY_VALUE,
  formatClockTallValue,
  getAutomaticClockTallDay,
  getAutomaticClockTallTime,
} from "../utils/clock";
import { buildPreviewContent, removeCompanyName, templateHasPreparatToken, templateUsesPreparat1 } from "../utils/content";
import {
  INKONTINENSUTSTYR,
  samleInkontinensutstyr,
  storForbokstavIStarten,
} from "../utils/inkontinensutstyr";
import { renderContentWithPreparatHighlight } from "../utils/render";
import styles from "../../../styles/standardTekstPage.module.css";
import { useStandardTekster } from "../hooks/useStandardTekster";
import { useStandardTekstHotkeys } from "../hooks/useStandardTekstHotkeys";
import { useStandardTekstFavorites } from "../hooks/useStandardTekstFavorites";
import FollowUpPanel from "../components/FollowUpPanel";
import KombinerListe from "../components/KombinerListe";
import { nummerPerTekst, useKombinerteTekster, type KombinertTekst } from "../utils/kombinerte";
import { isReplyText } from "../utils/replies";
import PreparatPanel from "../components/PreparatPanel";
import ProductLinksPanel from "../components/ProductLinksPanel";
import { textHasLinkedProduct, type PickedProduct } from "../utils/productLinks";
import type { ClockDay } from "../components/ClockTokenInput";
import PinkSwitch from "../components/PinkSwitch";
import { deleteStandardTekst } from "../utils/deleteStandardTekst";
import StandardTekstHistoryDialog from "../components/StandardTekstHistoryDialog";
import { LOCAL_NEW_STANDARDTEKST_ID, isLocalNewStandardtekstId } from "../utils/newDraft";
import type {
  StandardTekst,
  StandardTekstFollowUp,
  StandardTekstProductLink,
  StandardTekstVersion,
} from "../types";
import { logUsage } from "../../../shared/services/usage";
import { useNavigationGuard } from "../../../shared/hooks/useNavigationGuard";
import { PAGE_MAX_WIDTH, pageFrameSx } from "../../../app/pageLayout";

type OMEQStandardtekstPrefill = {
  requestId: number;
  templateTitle: string;
  preparats: string[];
  totalOmeq: string;
  vedtakOmeq?: string;
};
const OMEQ_STANDARDTEKST_PREFILL_STORAGE_KEY = "standardtekster:omeqPrefill";

// Overføring fra Lagerbeholdning ("Har fått nok til.."): matcher malen på tittel
// (som OMEQ) og fyller ett preparat + DATO-tokenet med måned/år.
type LagerStandardtekstPrefill = {
  requestId: number;
  templateTitle: string;
  preparat: string;
  preparatKey: string;
  // Ytterligere preparater når flere er valgt i en sammenslått gruppe.
  ekstraPreparater: Array<{ preparat: string; preparatKey: string; formulering: string }>;
  datoInput: string;
  // Dagsforbruk fra lagerbeholdning (ANT = DOSERING-tokenet) og formulering (tablett, kapsel, ml …).
  antall: string;
  formulering: string;
};
const LAGER_STANDARDTEKST_PREFILL_STORAGE_KEY = "standardtekster:lagerPrefill";

function parseLagerPrefill(value: unknown): LagerStandardtekstPrefill | null {
  if (!value || typeof value !== "object") return null;
  const c = value as Partial<LagerStandardtekstPrefill>;
  if (typeof c.templateTitle !== "string" || !c.templateTitle.trim()) return null;
  if (typeof c.preparat !== "string" || !c.preparat.trim()) return null;
  return {
    requestId: typeof c.requestId === "number" ? c.requestId : 0,
    templateTitle: c.templateTitle.trim(),
    preparat: c.preparat.trim(),
    preparatKey: (typeof c.preparatKey === "string" && c.preparatKey.trim()) || c.preparat.trim(),
    ekstraPreparater: Array.isArray(c.ekstraPreparater)
      ? c.ekstraPreparater.flatMap((e) =>
          e && typeof e.preparat === "string" && e.preparat.trim()
            ? [
                {
                  preparat: e.preparat.trim(),
                  preparatKey:
                    (typeof e.preparatKey === "string" && e.preparatKey.trim()) || e.preparat.trim(),
                  formulering: typeof e.formulering === "string" ? e.formulering.trim() : "",
                },
              ]
            : [],
        )
      : [],
    datoInput: typeof c.datoInput === "string" ? c.datoInput.trim() : "",
    antall: typeof c.antall === "string" ? c.antall.trim() : "",
    formulering: typeof c.formulering === "string" ? c.formulering.trim() : "",
  };
}

type PalettePrefill = {
  templateId: string;
  preparatList?: Array<{ text: string; key: string }>;
  tallValues?: Record<number, string>;
  formuleringValues?: Record<number, string>;
  clockTime?: string;
  clockDay?: "today" | "tomorrow" | "sunday";
  datoInput?: string;
};

function parsePalettePrefill(value: unknown): PalettePrefill | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as Partial<PalettePrefill>;
  if (typeof candidate.templateId !== "string" || !candidate.templateId.trim()) return null;

  const result: PalettePrefill = { templateId: candidate.templateId.trim() };
  if (Array.isArray(candidate.preparatList) && candidate.preparatList.length > 0)
    result.preparatList = (candidate.preparatList as Array<{ text: string; key: string }>)
      .filter((p) => p && typeof p.text === "string" && p.text.trim())
      .map((p) => ({ text: p.text.trim(), key: (p.key ?? p.text).trim() }));
  if (candidate.tallValues && typeof candidate.tallValues === "object")
    result.tallValues = candidate.tallValues as Record<number, string>;
  if (candidate.formuleringValues && typeof candidate.formuleringValues === "object")
    result.formuleringValues = candidate.formuleringValues as Record<number, string>;
  if (typeof candidate.clockTime === "string" && candidate.clockTime.trim())
    result.clockTime = candidate.clockTime.trim();
  if (candidate.clockDay === "today" || candidate.clockDay === "tomorrow" || candidate.clockDay === "sunday")
    result.clockDay = candidate.clockDay;
  if (typeof candidate.datoInput === "string" && candidate.datoInput.trim())
    result.datoInput = candidate.datoInput.trim();

  return result;
}

type ClockTallDay = ClockDay;
const DEFAULT_CLOCK_TALL_TIME = "11:00";

function sanitizeFarmasoytSignature(text: string): string {
  if (!text) return text;

  // Normalize pharmacist signature line so no personal name leaks into shared texts.
  return text.replace(
    /(^|\n)\s*[^\n]{0,80}?\s*,?\s*farmas[øo]yt\s*(?=\n|$)/gi,
    (_m, prefix: string) => `${prefix}XX, farmasøyt`,
  );
}

function normalizeTemplateContent(text: string): string {
  return migrateLegacyClockTallTokens(sanitizeFarmasoytSignature(text));
}

type StandardTekstDraftFields = {
  title: string;
  category: string;
  content: string;
  followUps: StandardTekstFollowUp[];
};

// Er utkastet forskjellig fra det som er lagret? Brukes både til å advare før endringer går
// tapt og til å avgjøre om et mellomlagret utkast er verdt å gjenopprette.
function standardtekstDraftDiffers(
  saved: { title?: string; category?: string; content?: string; followUps?: StandardTekstFollowUp[] },
  draft: StandardTekstDraftFields,
): boolean {
  if (draft.title !== (saved.title ?? "")) return true;
  if (draft.category.trim() !== (saved.category ?? "").trim()) return true;
  if (normalizeTemplateContent(draft.content) !== normalizeTemplateContent(saved.content ?? "")) return true;
  const key = (list: StandardTekstFollowUp[] | undefined) => JSON.stringify((list ?? []).map((f) => [f.id, f.label]));
  return key(draft.followUps) !== key(saved.followUps);
}

// Mellomlagrer utkast i nettleseren mens en tekst redigeres, så en krasj eller en lukket fane
// ikke koster det du har skrevet. Utkastet hører til én versjon av teksten (baseMs) og
// kastes hvis noen har lagret en nyere versjon siden.
const DRAFT_STORAGE_PREFIX = "standardtekst-utkast:";
type StoredStandardTekstDraft = StandardTekstDraftFields & { baseMs: number; savedAtMs: number };

function readStoredDraft(id: string): StoredStandardTekstDraft | null {
  try {
    const raw = window.localStorage.getItem(DRAFT_STORAGE_PREFIX + id);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredStandardTekstDraft>;
    if (
      typeof parsed.title !== "string" ||
      typeof parsed.category !== "string" ||
      typeof parsed.content !== "string" ||
      !Array.isArray(parsed.followUps) ||
      typeof parsed.baseMs !== "number" ||
      typeof parsed.savedAtMs !== "number"
    ) {
      return null;
    }
    return parsed as StoredStandardTekstDraft;
  } catch {
    return null;
  }
}

function writeStoredDraft(id: string, draft: StoredStandardTekstDraft): void {
  try {
    window.localStorage.setItem(DRAFT_STORAGE_PREFIX + id, JSON.stringify(draft));
  } catch {
    // Lokal lagring kan være full eller blokkert; utkastet er da bare ikke mellomlagret.
  }
}

function clearStoredDraft(id: string): void {
  try {
    window.localStorage.removeItem(DRAFT_STORAGE_PREFIX + id);
  } catch {
    // Ingenting å rydde hvis lokal lagring er blokkert.
  }
}

function formatDraftTime(ms: number): string {
  return new Date(ms).toLocaleString("nb-NO", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function buildInitialTallValues(template: string): Record<number, string> {
  const indices = getTallTokenIndices(template);
  if (!indices.length) return { 0: "" };

  const next: Record<number, string> = {};
  for (const index of indices) {
    next[index] = "";
  }

  return next;
}

// Entall → flertall for formuleringene der «+r/+er» gir feil, eller som må kunne bøyes tilbake.
const FORMULERING_PLURALS: Record<string, string> = {
  tablett: "tabletter",
  tyggetablett: "tyggetabletter",
  depottablett: "depottabletter",
  smeltetablett: "smeltetabletter",
  enterotablett: "enterotabletter",
  sublingvaltablett: "sublingvaltabletter",
  brusetablett: "brusetabletter",
  bukkaltablett: "bukkaltabletter",
  sugetablett: "sugetabletter",
  vaginaltablett: "vaginaltabletter",
  kapsel: "kapsler",
  depotkapsel: "depotkapsler",
  enterokapsel: "enterokapsler",
  vaginalkapsel: "vaginalkapsler",
  // Inhalasjon, nesespray, injeksjon, krem og liniment doseres i «doser».
  dose: "doser",
  nesespray: "nesesprayer",
  øyedråpe: "øyedråper",
  øredråpe: "øredråper",
  nesedråpe: "nesedråper",
  dråpe: "dråper",
  stikkpille: "stikkpiller",
  vagitorie: "vagitorier",
  injeksjon: "injeksjoner",
  infusjon: "infusjoner",
  inhalasjonspulver: "inhalasjonspulvere",
  mikstur: "miksturer",
  // Måleenhet for flytende preparater (dosert i ml) er uforanderlig.
  ml: "ml",
  granulat: "granulater",
  plaster: "plastre",
  depotplaster: "depotplastre",
  salve: "salver",
  krem: "kremer",
  gel: "geler",
  spray: "sprayer",
  sirup: "siruper",
  sprøyte: "sprøyter",
  vaginalkrem: "vaginalkremer",
  vaginalring: "vaginalringer",
  munnspray: "munnsprayer",
  teststrimmel: "teststrimler",
};

// Oppslag uten æ/ø/å, så «oyedrape» treffer «øyedråpe». Verdiene beholder norske bokstaver.
const normalizeFormKey = (value: string) =>
  (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/ø/g, "o")
    .replace(/å/g, "a")
    .replace(/æ/g, "ae");

const SINGULAR_TO_PLURAL_FORMULERING: Record<string, string> = Object.fromEntries(
  Object.entries(FORMULERING_PLURALS).map(([one, many]) => [normalizeFormKey(one), many]),
);

const PLURAL_TO_SINGULAR_FORMULERING: Record<string, string> = Object.fromEntries(
  Object.entries(FORMULERING_PLURALS).map(([one, many]) => [normalizeFormKey(many), one]),
);

function toPluralFormulering(value: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  const key = normalizeFormKey(trimmed);
  const mapped = SINGULAR_TO_PLURAL_FORMULERING[key];
  if (mapped) return mapped;
  // Allerede flertall (depotplastre) eller en vanlig «-er»-form.
  if (PLURAL_TO_SINGULAR_FORMULERING[key] || trimmed.endsWith("er")) return trimmed;
  // «væske» → «væsker», ikke «væskeer».
  if (trimmed.endsWith("e")) return `${trimmed}r`;
  return `${trimmed}er`;
}

// DOSERING er fritekst, så antallet må plukkes ut av strengen for å kunne bøye
// FORMULERING. Ved flere tall (typisk intervaller som «1-2» eller «2-3») brukes
// det høyeste – «1-2 tabletter» er riktig, «1-2 tablett» er det ikke. Strenger
// uten tall («ved behov») gir null, og da bøyes ingenting.
function parseDoseringCount(value: string): number | null {
  const matches = (value ?? "").match(/\d+(?:[.,]\d+)?/g);
  if (!matches?.length) return null;

  const numbers = matches
    .map((m) => Number(m.replace(",", ".")))
    .filter((n) => Number.isFinite(n));
  if (!numbers.length) return null;

  return Math.max(...numbers);
}

function toSingularFormulering(value: string): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "";
  const key = normalizeFormKey(trimmed);
  const mapped = PLURAL_TO_SINGULAR_FORMULERING[key];
  if (mapped) return mapped;
  // Allerede entall (depotplaster, inhalasjonspulver) – ikke kutt «er».
  if (SINGULAR_TO_PLURAL_FORMULERING[key]) return trimmed;
  if (trimmed.endsWith("er") && trimmed.length > 2) return trimmed.slice(0, -2);
  return trimmed;
}

function parseOmeqStandardtekstPrefill(value: unknown): OMEQStandardtekstPrefill | null {
  if (!value || typeof value !== "object") return null;

  const candidate = value as Partial<OMEQStandardtekstPrefill>;
  const preparats = Array.isArray(candidate.preparats)
    ? candidate.preparats.filter(
        (entry): entry is string => typeof entry === "string" && entry.trim().length > 0,
      )
    : [];

  if (
    typeof candidate.requestId !== "number" ||
    typeof candidate.templateTitle !== "string" ||
    typeof candidate.totalOmeq !== "string" ||
    !candidate.templateTitle.trim() ||
    preparats.length === 0
  ) {
    return null;
  }

  return {
    requestId: candidate.requestId,
    templateTitle: candidate.templateTitle.trim(),
    preparats,
    totalOmeq: candidate.totalOmeq.trim(),
    vedtakOmeq: typeof candidate.vedtakOmeq === "string" ? candidate.vedtakOmeq.trim() : undefined,
  };
}

const NO_IDS: string[] = [];

export default function StandardTekstPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setGuard } = useNavigationGuard();
  const {
    items,
    setItems,
    selectedId,
    setSelectedId,
    search,
    setSearch,
    loading,
    error,
    filtered,
    selected,
    productLinksById,
    setProductLinksById,
  } = useStandardTekster();
  const { favorites, toggleFavorite, moveFavoriteTo } = useStandardTekstFavorites();

  // Pre-fill preparat search when navigated from the global command palette
  useEffect(() => {
    const searchQuery = (location.state as { searchQuery?: string } | null)?.searchQuery;
    if (searchQuery) setSearch(searchQuery);
  }, [location.state, setSearch]);

  const omeqPrefill = useMemo<OMEQStandardtekstPrefill | null>(() => {
    const fromLocation = parseOmeqStandardtekstPrefill(
      (location.state as { omeqPrefill?: unknown } | null)?.omeqPrefill,
    );
    if (fromLocation) return fromLocation;

    try {
      const raw = sessionStorage.getItem(OMEQ_STANDARDTEKST_PREFILL_STORAGE_KEY);
      if (!raw) return null;
      return parseOmeqStandardtekstPrefill(JSON.parse(raw));
    } catch {
      return null;
    }
  }, [location.state]);

  const lagerPrefill = useMemo<LagerStandardtekstPrefill | null>(() => {
    const fromLocation = parseLagerPrefill(
      (location.state as { lagerPrefill?: unknown } | null)?.lagerPrefill,
    );
    if (fromLocation) return fromLocation;

    try {
      const raw = sessionStorage.getItem(LAGER_STANDARDTEKST_PREFILL_STORAGE_KEY);
      if (!raw) return null;
      return parseLagerPrefill(JSON.parse(raw));
    } catch {
      return null;
    }
  }, [location.state]);

  const clearedInitialSelectionRef = useRef(false);
  const appliedOmeqPrefillRequestIdRef = useRef<number | null>(null);
  const [pendingOmeqPrefill, setPendingOmeqPrefill] = useState<OMEQStandardtekstPrefill | null>(null);
  const protectedOmeqSelectedIdRef = useRef<string | null>(null);

  const appliedPalettePrefillIdRef = useRef<string | null>(null);
  const [pendingPalettePrefill, setPendingPalettePrefill] = useState<PalettePrefill | null>(null);
  const protectedPaletteSelectedIdRef = useRef<string | null>(null);

  const appliedLagerPrefillRequestIdRef = useRef<number | null>(null);
  const [pendingLagerPrefill, setPendingLagerPrefill] = useState<LagerStandardtekstPrefill | null>(null);
  const protectedLagerSelectedIdRef = useRef<string | null>(null);

  // Start with no selected template after initial load (so the user actively selects one)
  useEffect(() => {
    if (loading) return;
    if (clearedInitialSelectionRef.current) return;

    clearedInitialSelectionRef.current = true;
    setSelectedId(null);
  }, [loading, setSelectedId]);

  const [errorLocal, setErrorLocal] = useState<string | null>(null);
  const errorToShow = errorLocal ?? error;

  const { user, isAdmin, firstName } = useAuthUser();
  const [adminViewEnabled, setAdminViewEnabled] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("standardtekster.adminViewEnabled");
      return raw !== "false";
    } catch {
      return true;
    }
  });
  const canManageStandardTekster = isAdmin && adminViewEnabled;

  useEffect(() => {
    try {
      localStorage.setItem("standardtekster.adminViewEnabled", String(adminViewEnabled));
    } catch {
      // ignore
    }
  }, [adminViewEnabled]);
  const actorName = (firstName ?? "").trim() || user?.displayName?.trim() || user?.email?.trim() || "";
  const actor = user
    ? {
        uid: user.uid,
        name: actorName || null,
      }
    : undefined;

  const [isEditing, setIsEditing] = useState<boolean>(false);
  const [draftTitle, setDraftTitle] = useState<string>("");
  const [draftCategory, setDraftCategory] = useState<string>("");
  const [draftContent, setDraftContent] = useState<string>("");
  const [saving, setSaving] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const lockBeforeEdit = Boolean(
    canManageStandardTekster && selected && !isEditing && selected.title === "Ny standardtekst",
  );

  // Gjenkjenner en "Ny standardtekst" som ble opprettet (createEmpty gjør en ekte
  // Firestore-skriving med det samme, se createNewStandardTekst) men aldri lagret
  // med reelt innhold – basert på PERSISTERT form, ikke en sesjon-lokal variabel.
  // Dette fanger også opp allerede eksisterende foreldreløse utkast (fra før denne
  // sperren fantes), og overlever sideoppdatering siden det ikke er sesjon-avhengig.
  const isEmptyNewDraftItem = useCallback(
    (item: { title: string; content?: string | null; category?: string | null } | null | undefined): boolean =>
      Boolean(item && item.title === "Ny standardtekst" && !(item.content ?? "").trim() && !(item.category ?? "").trim()),
    [],
  );
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [leaveActionBusy, setLeaveActionBusy] = useState(false);
  // Dialog for ulagrede endringer i en eksisterende tekst (egen fra «Ny standardtekst»-vakten).
  const [unsavedOpen, setUnsavedOpen] = useState(false);
  // Når et mellomlagret utkast ble satt inn ved start av redigering (tidspunktet det ble lagret).
  const [restoredDraftAt, setRestoredDraftAt] = useState<number | null>(null);
  // Noen andre lagret denne teksten mens du redigerte.
  const [remoteChangedWhileEditing, setRemoteChangedWhileEditing] = useState(false);
  // Historikk (eldre versjoner) og en gjenopprettet versjon som ligger i redigeringsfeltene.
  const [historyOpen, setHistoryOpen] = useState(false);
  // Teksten et nytt utkast startet med, for å se om noe er skrevet siden.
  const newDraftStartContentRef = useRef("");
  const [restoredVersionAt, setRestoredVersionAt] = useState<number | null>(null);

  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [followUpsOpen, setFollowUpsOpen] = useState(false);

  const {
    preparatRows,
    resetPreparatRows,
    clearPreparats,
    addPickedPreparat,
    removePreparatById,
    reformatPickedPreparats,
    setPickedForRow,
    addFreeTextPreparat,
    setGruppenavn,
    restorePreparatRows,
  } = usePreparatRows();

  // Preparatene som er valgt nå, brukt til å anbefale tekster som er knyttet til dem.
  const pickedProducts = useMemo<PickedProduct[]>(
    () =>
      preparatRows
        .filter((r) => r.picked && !r.freeText)
        .map((r) => ({
          key: String(r.pickedKey ?? r.picked),
          label: r.baseText?.trim() || null,
        })),
    [preparatRows],
  );
  const recommendedIds = useMemo(() => {
    if (pickedProducts.length === 0) return NO_IDS;
    const ids = items
      .filter(
        (it) =>
          it.isActive !== false && textHasLinkedProduct(productLinksById[it.id], pickedProducts),
      )
      .map((it) => it.id);
    return ids.length ? ids : NO_IDS;
  }, [items, productLinksById, pickedProducts]);
  // Valg fra «Anbefalt» skal beholde preparatene som utløste anbefalingen.
  const keepPreparatsOnNextSelectRef = useRef(false);

  const saveProductLinks = useCallback(
    async (textId: string, next: StandardTekstProductLink[]) => {
      const previous = productLinksById[textId] ?? [];
      setProductLinksById((map) => ({ ...map, [textId]: next }));
      // Ny, ulagret tekst: koblingene tas med når teksten opprettes.
      if (isLocalNewStandardtekstId(textId)) return;
      try {
        await standardTeksterApi.setProductLinks(textId, next);
      } catch (e) {
        setProductLinksById((map) => ({ ...map, [textId]: previous }));
        setErrorLocal(e instanceof Error ? e.message : "Kunne ikke lagre koblingen");
      }
    },
    [productLinksById, setProductLinksById],
  );
  const preparatSectionRef = useRef<HTMLDivElement | null>(null);
  const preparatSearchInputRef = useRef<HTMLInputElement | null>(null);
  // Settes når første preparat er lagt inn: fokus flyttes da til doseringsfeltet (ANT).
  const focusDoseringPendingRef = useRef(false);
  const standardTekstSearchInputRef = useRef<HTMLInputElement | null>(null);
  const preserveInputsOnNextSelectRef = useRef(false);

  const gridRef = useRef<HTMLDivElement | null>(null);

  const SIDEBAR_WIDTH_STORAGE_KEY = "standardtekster.sidebarWidth";
  const SIDEBAR_MIN = 240;
  const SIDEBAR_MAX = 640;
  const SIDEBAR_DEFAULT = 320;

  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));

  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(SIDEBAR_WIDTH_STORAGE_KEY);
      const v = raw ? Number(raw) : NaN;
      if (!Number.isFinite(v)) return SIDEBAR_DEFAULT;
      return clamp(v, SIDEBAR_MIN, SIDEBAR_MAX);
    } catch {
      return SIDEBAR_DEFAULT;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_WIDTH_STORAGE_KEY, String(sidebarWidth));
    } catch {
      // ignore
    }
  }, [sidebarWidth]);

  const isResizingSidebarRef = useRef(false);

  const beginResizeSidebar = useCallback((e: React.MouseEvent) => {
    if ((e as any).button !== 0) return; // kun venstreklikk
    e.preventDefault();
    e.stopPropagation();

    isResizingSidebarRef.current = true;
    document.body.classList.add("sidebar-resizing");

    const move = (ev: MouseEvent) => {
      if (!isResizingSidebarRef.current) return;
      const rect = gridRef.current?.getBoundingClientRect();
      if (!rect) return;

      const next = clamp(ev.clientX - rect.left, SIDEBAR_MIN, SIDEBAR_MAX);
      setSidebarWidth(next);
    };

    const up = () => {
      isResizingSidebarRef.current = false;
      document.body.classList.remove("sidebar-resizing");
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };

    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  }, []);

  const resetSidebarWidth = useCallback(() => {
    setSidebarWidth(SIDEBAR_DEFAULT);
  }, []);

  const DEFAULT_NEW_STANDARDTEKST_CONTENT =
    "Hei, og takk for bestillingen din.\n\n" +
    "\n" +
    "Vennlig hilsen\n" +
    "XX, farmasøyt";

  const clearInputFields = () => {
    setRedigererId(null);
    // Reset tall fields based on the currently selected template
    setTallByIndex(buildInitialTallValues(activeTemplateContent));
    setDoseringByIndex({ 0: "" });
    setFritekstByIndex({ 0: "" });
    resetClockToAutomatic();

    // Reset date input
    setDatoInput("");
    // Reset formulering fields based on the currently selected template
    const fIndices = getFormuleringTokenIndices(activeTemplateContent);
    if (fIndices.length) {
      const nextF: Record<number, string> = {};
      for (const i of fIndices) nextF[i] = "";
      setFormuleringByIndex(nextF);
    } else {
      setFormuleringByIndex({ 0: "" });
    }
  };

  // Hotkeys for preparat search focus/clearing and standardtekster search focus
  useStandardTekstHotkeys({
    preparatRows,
    clearPreparats,
    preparatSearchInputRef,
    standardTekstSearchInputRef,
    isEditing,
    clearNumbersAndDate: () => clearInputFields(),
  });

  // Det som vises og kopieres. Redigering jobber på teksten slik den er lagret.
  const activeTemplateContent = useMemo(
    () => removeCompanyName(normalizeTemplateContent(selected?.content ?? "")),
    [selected?.content],
  );
  const [tallByIndex, setTallByIndex] = useState<Record<number, string>>({ 0: "" });
  const [doseringByIndex, setDoseringByIndex] = useState<Record<number, string>>({ 0: "" });
  // FRITEKST: fritt felt uten validering. Verdien lagres og settes inn ordrett.
  const [fritekstByIndex, setFritekstByIndex] = useState<Record<number, string>>({ 0: "" });
  // Valgt segment-indeks per alternativ-gruppe-forekomst (null/manglende = ikke valgt).
  const [altByIndex, setAltByIndex] = useState<Record<number, number | null>>({});
  // true per avkryssbar-setning-forekomst ([[...]] eller {{...}}) som er valgt
  // bort før kopiering. Begge variantene deler samme forekomst-teller.
  // Brukerens egne valg. Mangler en indeks her, gjelder den automatiske regelen under.
  const [optionalRemovedByIndex, setOptionalRemovedByIndex] = useState<Record<number, boolean>>({});
  // Er det lagt inn 2 eller flere preparater, velges setninger med DOSERING bort automatisk
  // (f.eks. «(DOSERING FORMULERING daglig)»), siden én dosering ikke gjelder alle.
  const autoRemovedOptional = useMemo<number[]>(
    () =>
      preparatRows.filter((r) => r.picked).length >= 2
        ? getOptionalGroupIndicesWithDosering(activeTemplateContent)
        : [],
    [preparatRows, activeTemplateContent],
  );
  // Det som faktisk gjelder: automatikken, overstyrt av det brukeren selv har klikket på.
  const effectiveOptionalRemoved = useMemo(() => {
    const out: Record<number, boolean> = {};
    for (const idx of autoRemovedOptional) out[idx] = true;
    return { ...out, ...optionalRemovedByIndex };
  }, [autoRemovedOptional, optionalRemovedByIndex]);

  // Malen slik den faktisk blir seende ut ved kopiering: valgte alternativer satt
  // inn, bortvalgte setninger ([[...]] / {{...}}) fjernet. Validering og forekomsttelling må se
  // denne og ikke rå-malen. Tokens inne i en bortvalgt setning eller i et
  // alternativ brukeren ikke valgte forsvinner ved kopiering, og skal derfor
  // heller ikke kreves utfylt – ellers blir kopiering blokkert av et felt som
  // ikke lenger finnes i skjemaet.
  //
  // Merk: uvalgte alternativ-grupper står igjen som {{a / b}}, og brukes til å
  // avgjøre om kopiering skal blokkeres.
  const effectiveTemplateContent = useMemo(() => {
    // Fjern bortvalgte avkryssbare setninger FØRST: en bortvalgt [[...]] kan selv
    // inneholde alternativ-grupper og tokens som da verken skal telles eller
    // kreves utfylt. Deretter løses de gjenværende alternativ-gruppene opp.
    const afterOptional = replaceOptionalGroups(activeTemplateContent, (idx) =>
      Boolean(effectiveOptionalRemoved[idx]),
    );
    return replaceAltGroups(afterOptional, (idx) => altByIndex[idx] ?? null);
  }, [activeTemplateContent, altByIndex, effectiveOptionalRemoved]);
  const [clockTime, setClockTime] = useState<string>(() => getAutomaticClockTallTime());
  const [clockDay, setClockDay] = useState<ClockTallDay>(() =>
    getAutomaticClockTallDay(getAutomaticClockTallTime()),
  );
  // true så lenge klokkeslettet fortsatt følger det tidsavhengige auto-forslaget.
  // Settes false så snart brukeren selv velger et klokkeslett/dag, slik at et bevisst
  // valg aldri overstyres av den løpende oppdateringen under.
  const [clockAutoManaged, setClockAutoManaged] = useState<boolean>(true);
  const [datoInput, setDatoInput] = useState<string>("");
  const [formuleringByIndex, setFormuleringByIndex] = useState<Record<number, string>>({ 0: "" });
  const [formuleringByPreparatKey, setFormuleringByPreparatKey] = useState<Record<string, string>>({});
  // Verdier som ble satt inn automatisk da et preparat ble lagt inn (indeks → verdi). Brukes når et
  // preparat fjernes: det som fortsatt står som automatisk verdi byttes ut med formuleringen til
  // preparatet som er igjen, i stedet for å bli stående med formuleringen til det som ble fjernet.
  const autoFormuleringRef = useRef<Record<number, string>>({});

  // Setter klokkeslettet til det tidsavhengige auto-forslaget og re-aktiverer
  // auto-styring. Brukes ved nullstilling, malbytte og etter kopiering.
  const resetClockToAutomatic = useCallback(() => {
    const auto = getAutomaticClockTallTime();
    setClockTime(auto);
    setClockDay(getAutomaticClockTallDay(auto));
    setClockAutoManaged(true);
  }, []);

  // Løpende oppdatering: så lenge brukeren ikke har valgt klokkeslett selv, følger
  // defaulten klokka. F.eks. bytter et vindu som ble åpnet før kl. 13 automatisk til
  // "i løpet av dagen" når klokka passerer 13, uten at siden må lastes på nytt.
  useEffect(() => {
    if (!clockAutoManaged) return;
    const sync = () => {
      const auto = getAutomaticClockTallTime();
      // Begge settere no-op-er hvis verdien er uendret (React bail-out), så dette
      // gir kun ny render når klokka faktisk har passert en terskel.
      setClockTime((prev) => (prev === auto ? prev : auto));
      setClockDay((prev) => {
        const next = getAutomaticClockTallDay(auto);
        return prev === next ? prev : next;
      });
    };
    const id = window.setInterval(sync, 60_000);
    return () => window.clearInterval(id);
  }, [clockAutoManaged]);

  const templateHasVirkestoffToken = (template: string) => /\bVIRKESTOFF\b/.test(template ?? "");
  const templateHasFormuleringTokens = (template: string) =>
    tokenRegex("FORMULERING", "\\d*").test(template ?? "");
  const isTallValueValid = (value: string) => {
    const trimmed = (value ?? "").trim();
    return !trimmed || /^\d+(?:[.,]\d+)?$/.test(trimmed);
  };

  const getFormuleringTokenIndices = (template: string): number[] => {
    const indices = new Set<number>();
    const re = tokenRegex("FORMULERING", "(\\d*)", "g");
    let m: RegExpExecArray | null;

    while ((m = re.exec(template ?? ""))) {
      const raw = (m[1] ?? m[2] ?? "").trim();
      if (!raw) indices.add(0);
      else {
        const n = Number(raw);
        if (Number.isFinite(n)) indices.add(n);
      }
    }

    return Array.from(indices).sort((a, b) => a - b);
  };

  const replaceFormuleringTokenByIndex = (text: string, index: number, value: string): string => {
    if (!text) return text;
    const safeValue = value ?? "";

    if (index === 0) {
      return text.replace(tokenRegex("FORMULERING", "", "g"), safeValue);
    }

    const re = tokenRegex("FORMULERING", String(index), "g");
    return text.replace(re, safeValue);
  };

  const getTallNumericValue = useCallback(
    (index: number): number | null => {
      const candidate =
        (tallByIndex[index] ?? "").trim() || (index !== 0 ? (tallByIndex[0] ?? "").trim() : "");
      if (!candidate) return null;

      const normalized = candidate.replace(",", ".");
      const parsed = Number(normalized);
      if (!Number.isFinite(parsed)) return null;
      return parsed;
    },
    [tallByIndex],
  );

  const getDoseringNumericValue = useCallback(
    (index: number): number | null => {
      const candidate =
        (doseringByIndex[index] ?? "").trim() ||
        (index !== 0 ? (doseringByIndex[0] ?? "").trim() : "");
      if (!candidate) return null;

      return parseDoseringCount(candidate);
    },
    [doseringByIndex],
  );

  // Bøyer FORMULERING etter antallet foran seg. TALL har forrang siden det er et
  // rent tallfelt; har malen bare DOSERING (fritekst), leses antallet ut av den.
  const getFormuleringCount = useCallback(
    (index: number, template: string): number | null => {
      if (templateHasTallToken(template)) {
        const numeric = getTallNumericValue(index);
        if (numeric !== null) return numeric;
      }

      if (templateHasDoseringToken(template)) {
        return getDoseringNumericValue(index);
      }

      return null;
    },
    [getDoseringNumericValue, getTallNumericValue],
  );

  const resolveFormuleringForPreviewAndCopy = useCallback(
    (index: number, value: string, template: string): string => {
      const raw = (value ?? "").trim();
      if (!raw) return raw;

      const numeric = getFormuleringCount(index, template);
      if (numeric === null) return raw;
      if (numeric === 1) return toSingularFormulering(raw);
      if (numeric > 1) return toPluralFormulering(raw);
      return raw;
    },
    [getFormuleringCount],
  );

  const getTallTokenOccurrences = useCallback((template: string): number[] => {
    const occurrences: number[] = [];
    const re = tokenRegex("TALL", "(\\d*)", "g");
    let m: RegExpExecArray | null;

    while ((m = re.exec(template ?? ""))) {
      const raw = (m[1] ?? m[2] ?? "").trim();
      const idx = raw ? Number(raw) : 0;
      occurrences.push(Number.isFinite(idx) ? idx : 0);
    }

    return occurrences;
  }, []);

  const getDoseringTokenOccurrences = useCallback((template: string): number[] => {
    const occurrences: number[] = [];
    const re = tokenRegex("DOSERING", "(\\d*)", "g");
    let m: RegExpExecArray | null;

    while ((m = re.exec(template ?? ""))) {
      const raw = (m[1] ?? m[2] ?? "").trim();
      const idx = raw ? Number(raw) : 0;
      occurrences.push(Number.isFinite(idx) ? idx : 0);
    }

    return occurrences;
  }, []);

  const getUnnumberedFormuleringOccurrenceCount = useCallback((template: string): number => {
    const re = tokenRegex("FORMULERING", "", "g");
    let count = 0;
    while (re.exec(template ?? "")) count += 1;
    return count;
  }, []);

  const getUnnumberedFormuleringPreparatPositions = useCallback(
    (template: string): Array<number | null> => {
      const positions: Array<number | null> = [];
      let currentPreparatPosition: number | null = null;
      // Navnet ligger i en capture-gruppe her (m[1] = {{ }}-varianten, m[2] = den
      // bare), så mønsteret bygges av gruppa i stedet for ett enkelt token-navn.
      const re = new RegExp(tokenRegexSource("(PREPARAT\\d*|FORMULERING)"), "g");
      let m: RegExpExecArray | null;

      while ((m = re.exec(template ?? ""))) {
        const token = String(m[1] ?? m[2] ?? "").trim().toUpperCase();
        if (!token) continue;

        if (token.startsWith("PREPARAT")) {
          const rawIndex = token.slice("PREPARAT".length).trim();
          if (!rawIndex) {
            currentPreparatPosition = 0;
          } else {
            const n = Number(rawIndex);
            currentPreparatPosition = Number.isFinite(n) && n > 0 ? n - 1 : 0;
          }
          continue;
        }

        if (token === "FORMULERING") {
          positions.push(currentPreparatPosition);
        }
      }

      return positions;
    },
    [],
  );

  const buildUnnumberedFormuleringOccurrenceValues = useCallback(
    (template: string): string[] => {
      const manualRaw = (formuleringByIndex[0] ?? "").trim();
      const occurrenceCount = getUnnumberedFormuleringOccurrenceCount(template);
      if (!occurrenceCount) return [];
      const formuleringPreparatPositions = getUnnumberedFormuleringPreparatPositions(template);

      const hasTallTokens = templateHasTallToken(template);
      const tallOccurrences = hasTallTokens ? getTallTokenOccurrences(template) : [];
      const hasDoseringTokens = templateHasDoseringToken(template);
      const doseringOccurrences = hasDoseringTokens ? getDoseringTokenOccurrences(template) : [];

      const getRawFromPreparatPosition = (position: number | null | undefined): string => {
        if (position === null || position === undefined || position < 0) return "";
        const row = (preparatRows as any[])[position];
        const key = String(row?.pickedKey ?? row?.picked ?? "").trim();
        if (!key) return "";
        return (formuleringByPreparatKey[key] ?? "").trim();
      };

      return Array.from({ length: occurrenceCount }, (_, occurrenceIdx) => {
        const preparatPosition = formuleringPreparatPositions[occurrenceIdx] ?? null;
        const raw =
          manualRaw ||
          getRawFromPreparatPosition(preparatPosition) ||
          getRawFromPreparatPosition(occurrenceIdx);
        if (!raw) return "";

        if (hasTallTokens) {
          const tallIdx = tallOccurrences[occurrenceIdx];
          if (typeof tallIdx === "number") {
            const numeric = getTallNumericValue(tallIdx);
            if (numeric === 1) return toSingularFormulering(raw);
            if (numeric !== null && numeric > 1) return toPluralFormulering(raw);
          }
        }

        // Ingen TALL-verdi å bøye etter – prøv DOSERING på samme plassering.
        if (hasDoseringTokens) {
          const doseringIdx = doseringOccurrences[occurrenceIdx];
          if (typeof doseringIdx === "number") {
            const numeric = getDoseringNumericValue(doseringIdx);
            if (numeric === 1) return toSingularFormulering(raw);
            if (numeric !== null && numeric > 1) return toPluralFormulering(raw);
          }
        }

        return raw;
      });
    },
    [
      formuleringByIndex,
      formuleringByPreparatKey,
      getDoseringNumericValue,
      getDoseringTokenOccurrences,
      getTallNumericValue,
      getTallTokenOccurrences,
      getUnnumberedFormuleringOccurrenceCount,
      getUnnumberedFormuleringPreparatPositions,
      preparatRows,
    ],
  );

  const getFormuleringForPreparatPosition = useCallback(
    (position: number): string => {
      if (position < 0) return "";
      const row = (preparatRows as any[])[position];
      const key = String(row?.pickedKey ?? row?.picked ?? "").trim();
      if (!key) return "";
      return (formuleringByPreparatKey[key] ?? "").trim();
    },
    [formuleringByPreparatKey, preparatRows],
  );

  const resolveFormuleringTokenValue = useCallback(
    (index: number, template: string): string => {
      const manual = (formuleringByIndex[index] ?? "").trim();
      const pickedCount = (preparatRows as any[]).reduce((count, row) => {
        const key = String(row?.pickedKey ?? row?.picked ?? "").trim();
        return key ? count + 1 : count;
      }, 0);
      const hasUnnumberedToken = tokenRegex("FORMULERING").test(template ?? "");
      const preparatPosition = index === 0
        ? 0
        : hasUnnumberedToken
          ? index
          : index - 1;
      const byPreparat =
        index > 0 && pickedCount <= index
          ? ""
          : getFormuleringForPreparatPosition(preparatPosition);

      const raw = manual || byPreparat;
      if (!raw) return "";

      return resolveFormuleringForPreviewAndCopy(index, raw, template);
    },
    [
      formuleringByIndex,
      getFormuleringForPreparatPosition,
      preparatRows,
      resolveFormuleringForPreviewAndCopy,
    ],
  );

  const replaceUnnumberedFormuleringTokensByOccurrence = useCallback(
    (text: string, values: string[]): string => {
      if (!text) return text;
      if (!values.length) return text;

      let cursor = 0;
      return text.replace(tokenRegex("FORMULERING", "", "g"), () => {
        const value = values[cursor] ?? values[values.length - 1] ?? "";
        cursor += 1;
        return value;
      });
    },
    [],
  );

  const getTallFieldLabel = useCallback((_template: string, index: number) => {
    return index === 0 ? "Tall" : `Tall ${index}`;
  }, []);

  // Lagrer virkestoff knyttet til valgt preparat (mappes på stabil pickedKey)
  const [virkestoffByKey, setVirkestoffByKey] = useState<Record<string, string>>({});

  const resolvedVirkestoff = useMemo(() => {
    for (const r of preparatRows as any[]) {
      const key = String(r?.pickedKey ?? r?.picked ?? "").trim();
      if (!key) continue;
      const v = (virkestoffByKey[key] ?? "").trim();
      if (v) return v;
    }

    for (const v of Object.values(virkestoffByKey)) {
      const s = (v ?? "").trim();
      if (s) return s;
    }

    return "";
  }, [preparatRows, virkestoffByKey]);

  const [copied, setCopied] = useState(false);
  const [clearOnCopy, setClearOnCopy] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem("standardtekster.clearOnCopy");
      return raw === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("standardtekster.clearOnCopy", String(clearOnCopy));
    } catch {
      // ignore
    }
  }, [clearOnCopy]);
  const [showGuide, setShowGuide] = useState(false);

  // Ferdig utfylte tekster som skal flettes til én melding med en AI-prompt.
  const [kombinerte, setKombinerte] = useKombinerteTekster();
  // Teksten i listen som er åpnet for endring. «Kombiner» lagrer da endringene i den.
  const [redigererId, setRedigererId] = useState<number | null>(null);
  const kombinertNummer = useMemo(() => nummerPerTekst(kombinerte), [kombinerte]);
  useEffect(() => {
    if (redigererId === null) return;
    // Er en annen tekst valgt, eller er teksten tatt ut av listen, er man ferdig med å endre den.
    if (kombinerte.find((k) => k.id === redigererId)?.tekstId !== selectedId) setRedigererId(null);
  }, [kombinerte, redigererId, selectedId]);

  const [includeManufacturerInPreparatText, setIncludeManufacturerInPreparatText] =
    useState<boolean>(() => {
      try {
        const raw = localStorage.getItem("standardtekster.includeManufacturerInPreparatText");
        return raw === "true";
      } catch {
        return false;
      }
    });

  useEffect(() => {
    try {
      localStorage.setItem(
        "standardtekster.includeManufacturerInPreparatText",
        String(includeManufacturerInPreparatText),
      );
    } catch {
      // ignore
    }
  }, [includeManufacturerInPreparatText]);

  const [includePackSizeInPreparatText, setIncludePackSizeInPreparatText] = useState<boolean>(
    () => {
      try {
        const raw = localStorage.getItem("standardtekster.includePackSizeInPreparatText");
        return raw === "true";
      } catch {
        return false;
      }
    },
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        "standardtekster.includePackSizeInPreparatText",
        String(includePackSizeInPreparatText),
      );
    } catch {
      // ignore
    }
  }, [includePackSizeInPreparatText]);

  const [autoPasteNumericClipboard, setAutoPasteNumericClipboard] = useAutoVnrPreference("standardtekster");

  const reformatPickedRows = useCallback(
    (includeManufacturer: boolean, includePackSize: boolean) => {
      reformatPickedPreparats((row) =>
        formatPreparatRowText(
          {
            baseText: row.baseText,
            producerText: row.producerText,
            packSize: row.packSize,
          },
          { includeManufacturer, includePackSize },
        ),
      );
    },
    [reformatPickedPreparats],
  );

  const handleIncludeManufacturerInPreparatTextChange = useCallback(
    (value: boolean) => {
      setIncludeManufacturerInPreparatText(value);
      reformatPickedRows(value, includePackSizeInPreparatText);
    },
    [includePackSizeInPreparatText, reformatPickedRows],
  );

  const handleIncludePackSizeInPreparatTextChange = useCallback(
    (value: boolean) => {
      setIncludePackSizeInPreparatText(value);
      reformatPickedRows(includeManufacturerInPreparatText, value);
    },
    [includeManufacturerInPreparatText, reformatPickedRows],
  );

  const [draftFollowUps, setDraftFollowUps] = useState<StandardTekstFollowUp[]>([]);
  const [followUpPick, setFollowUpPick] = useState<{ id: string; title: string } | null>(null);
  const [followUpLabel, setFollowUpLabel] = useState<string>("");
  const [editingFollowUpId, setEditingFollowUpId] = useState<string | null>(null);
  const draggingFollowUpIdRef = useRef<string | null>(null);
  const [dragOverFollowUpId, setDragOverFollowUpId] = useState<string | null>(null);

  // Etter at første preparat er lagt inn flyttes fokus til doseringsfeltet, hvis teksten har et.
  // Skjer etter at teksten er tegnet på nytt, så feltet finnes.
  useEffect(() => {
    if (!focusDoseringPendingRef.current) return;
    focusDoseringPendingRef.current = false;
    const field = document.querySelector<HTMLInputElement>("input[data-std-dosering]");
    if (field && !field.value) field.focus();
  }, [preparatRows]);

  const pickedPreparats = useMemo(
    () => preparatRows.map((r) => r.picked).filter(Boolean) as string[],
    [preparatRows],
  );
  // Navnene slik de står i teksten. Tellinger (varen/varene, den/de) bruker `pickedPreparats`,
  // siden kunden fortsatt har bestilt flere varer.
  const tekstPreparater = useMemo(
    () =>
      samleInkontinensutstyr(preparatRows, { behold: templateUsesPreparat1(activeTemplateContent) }),
    [preparatRows, activeTemplateContent],
  );

  const normalizedDato = useMemo(() => {
    const digits = (datoInput ?? "").replace(/\D/g, "");
    return digits.length === 8 ? digits : "";
  }, [datoInput]);

  const formattedDato = useMemo(() => {
    if (!normalizedDato) return "";
    const dd = normalizedDato.slice(0, 2);
    const mm = normalizedDato.slice(2, 4);
    const yyyy = normalizedDato.slice(4, 8);
    return `${dd}.${mm}.${yyyy}`;
  }, [normalizedDato]);

  const normalizedDatoMnd = useMemo(() => {
    const digits = (datoInput ?? "").replace(/\D/g, "");
    // accept MMYYYY (6 digits)
    if (digits.length !== 6) return "";
    const mm = digits.slice(0, 2);
    const yyyy = digits.slice(2, 6);
    const m = Number(mm);
    if (!Number.isFinite(m) || m < 1 || m > 12) return "";
    return `${mm}${yyyy}`;
  }, [datoInput]);

  const formattedDatoMnd = useMemo(() => {
    if (!normalizedDatoMnd) return "";
    const mm = normalizedDatoMnd.slice(0, 2);
    const yyyy = normalizedDatoMnd.slice(2, 6);
    return `${mm}.${yyyy}`;
  }, [normalizedDatoMnd]);

  const formattedDatoMndName = useMemo(() => {
    if (!normalizedDatoMnd) return "";
    const mm = Number(normalizedDatoMnd.slice(0, 2));
    const yyyy = normalizedDatoMnd.slice(2, 6);
    const months = [
      "januar",
      "februar",
      "mars",
      "april",
      "mai",
      "juni",
      "juli",
      "august",
      "september",
      "oktober",
      "november",
      "desember",
    ];
    const name = months[mm - 1];
    if (!name) return "";
    return `${name} ${yyyy}`;
  }, [normalizedDatoMnd]);

  // DATO-token: prefer full dato (DD.MM.YYYY), fall back to month name (e.g. "juni 2025")
  const effectiveDato = formattedDato || formattedDatoMndName;

  const handleDatoPicker = (iso: string) => {
    if (!iso) {
      setDatoInput("");
      return;
    }
    const m = (iso ?? "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return;
    const [, yyyy, mm, dd] = m;
    setDatoInput(`${dd}.${mm}.${yyyy}`);

    if (errorLocal?.startsWith("Fyll inn dato") || errorLocal?.startsWith("Fyll inn måned/år")) {
      setErrorLocal(null);
    }
  };

  const clearClockError = () => {
    if (
      errorLocal?.startsWith("Fyll inn feltet før du kopierer teksten") ||
      errorLocal?.startsWith("Velg klokkeslett")
    ) {
      setErrorLocal(null);
    }
  };

  // Et bevisst valg slår av den løpende auto-oppdateringen. Dagen foreslås ut fra
  // klokkeslettet og kan overstyres etterpå.
  const handleClockTimePick = (time: string) => {
    setClockAutoManaged(false);
    setClockTime(time);
    if (time !== DURING_DAY_VALUE) setClockDay(getAutomaticClockTallDay(time));
    clearClockError();
  };

  const handleClockDayPick = (day: ClockTallDay) => {
    setClockAutoManaged(false);
    setClockDay(day);
    clearClockError();
  };

  const handleMonthPicker = (iso: string) => {
    if (!iso) {
      setDatoInput("");
      return;
    }
    const m = iso.match(/^(\d{4})-(\d{2})$/);
    if (!m) return;
    const [, yyyy, mm] = m;
    setDatoInput(`${mm}.${yyyy}`);

    if (errorLocal?.startsWith("Fyll inn dato") || errorLocal?.startsWith("Fyll inn måned/år")) {
      setErrorLocal(null);
    }
  };

  // Preview content with preparats and tall
  const previewContent = useMemo(() => {
    if (!selected) return "";
    const templateContent = activeTemplateContent;

    // IMPORTANT: Do NOT replace TALL tokens here.
    // We keep tokens (TALL/TALL1/…) intact so renderContentWithPreparatHighlight
    // can render them as blue chips using tallValues.
    let next = buildPreviewContent({
      template: templateContent,
      firstName,
      picked: pickedPreparats,
    });

    // Do NOT replace VIRKESTOFF in previewContent; leave the token for renderer.

    // I frasemodus ("i løpet av dagen") fjernes «(innen) klokken» foran tokenet
    // også i forhåndsvisningen, så den matcher den kopierte teksten. Selve tokenet
    // beholdes og vises som chip.
    if (clockTime === DURING_DAY_VALUE && templateHasKlokkeslettDagToken(templateContent)) {
      next = stripKlokkenPrefixBeforeToken(next);
    }

    return next;
  }, [selected, firstName, pickedPreparats, activeTemplateContent, clockTime]);

  // Er det ulagrede endringer i en eksisterende tekst som redigeres? «Ny standardtekst» har sin egen vakt.
  const hasUnsavedEdits = useMemo(() => {
    if (!isEditing || !selected || isEmptyNewDraftItem(selected)) return false;
    return standardtekstDraftDiffers(selected, {
      title: draftTitle,
      category: draftCategory,
      content: draftContent,
      followUps: draftFollowUps,
    });
  }, [draftCategory, draftContent, draftFollowUps, draftTitle, isEditing, isEmptyNewDraftItem, selected]);

  const isEditingRef = useRef(isEditing);
  const hasUnsavedEditsRef = useRef(hasUnsavedEdits);
  const lastSyncedSelectedIdRef = useRef<string | null>(null);
  useEffect(() => {
    isEditingRef.current = isEditing;
    hasUnsavedEditsRef.current = hasUnsavedEdits;
  }, [hasUnsavedEdits, isEditing]);

  // Mellomlagre utkastet mens du skriver. Fjernes igjen hvis du endrer tilbake til det lagrede.
  useEffect(() => {
    if (!isEditing || !selected || isEmptyNewDraftItem(selected)) return undefined;
    if (!hasUnsavedEdits) {
      clearStoredDraft(selected.id);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      writeStoredDraft(selected.id, {
        title: draftTitle,
        category: draftCategory,
        content: draftContent,
        followUps: draftFollowUps,
        baseMs: selected.updatedAt instanceof Date ? selected.updatedAt.getTime() : 0,
        savedAtMs: Date.now(),
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [draftCategory, draftContent, draftFollowUps, draftTitle, hasUnsavedEdits, isEditing, isEmptyNewDraftItem, selected]);

  // Når valgt tekst endres, sync draft og avslutt redigering
  useEffect(() => {
    // Samme tekst oppdatert utenfra (en kollega lagret) mens du har ulagrede endringer:
    // behold utkastet og redigeringen, og si fra, i stedet for å nullstille alt stille.
    const sameSelection = lastSyncedSelectedIdRef.current === selectedId;
    lastSyncedSelectedIdRef.current = selectedId;
    if (sameSelection && isEditingRef.current && hasUnsavedEditsRef.current) {
      setRemoteChangedWhileEditing(true);
      return;
    }
    setRestoredDraftAt(null);
    setRemoteChangedWhileEditing(false);

    const shouldAutoEditNew = Boolean(
      canManageStandardTekster && selected && selected.title === "Ny standardtekst",
    );
    const pending = pendingOmeqPrefill;
    const shouldApplyOmeqPrefill =
      Boolean(pending && selected) &&
      selected!.title.trim().toLowerCase() === pending!.templateTitle.trim().toLowerCase();
    const pendingPalette = pendingPalettePrefill;
    const shouldApplyPalettePrefill =
      Boolean(pendingPalette && selected) && selected!.id === pendingPalette!.templateId;
    const pendingLager = pendingLagerPrefill;
    const shouldApplyLagerPrefill =
      Boolean(pendingLager && selected) &&
      selected!.title.trim().toLowerCase() === pendingLager!.templateTitle.trim().toLowerCase();
    const shouldProtectCurrentSelection =
      (Boolean(protectedOmeqSelectedIdRef.current) && protectedOmeqSelectedIdRef.current === selectedId) ||
      (Boolean(protectedPaletteSelectedIdRef.current) && protectedPaletteSelectedIdRef.current === selectedId) ||
      (Boolean(protectedLagerSelectedIdRef.current) && protectedLagerSelectedIdRef.current === selectedId);

    setIsEditing(shouldAutoEditNew);
    setDraftTitle(selected?.title ?? "");
    setDraftCategory(selected?.category ?? "");
    if (shouldAutoEditNew) {
      const base = selected?.content ?? "";
      const normalized = normalizeTemplateContent(base);
      setDraftContent(
        normalized.trim().length
          ? normalized
          : sanitizeFarmasoytSignature(DEFAULT_NEW_STANDARDTEKST_CONTENT),
      );
    } else {
      setDraftContent(normalizeTemplateContent(selected?.content ?? ""));
    }
    setDraftFollowUps((selected?.followUps ?? []) as StandardTekstFollowUp[]);
    setFollowUpPick(null);
    setFollowUpLabel("");
    setEditingFollowUpId(null);

    if (shouldApplyOmeqPrefill && selected && pending) {
      resetPreparatRows();
      setVirkestoffByKey({});
      setFormuleringByPreparatKey({});

      for (const preparat of pending.preparats) {
        addPickedPreparat(preparat, preparat);
      }

      const nextTallValues = buildInitialTallValues(normalizeTemplateContent(selected.content));
      nextTallValues[1] = pending.totalOmeq;
      if (pending.vedtakOmeq) nextTallValues[0] = pending.vedtakOmeq;
      setTallByIndex(nextTallValues);
      setAltByIndex({});
      setOptionalRemovedByIndex({});
      setDoseringByIndex({ 0: "" });
      setFritekstByIndex({ 0: "" });
      resetClockToAutomatic();
      setDatoInput("");
      setErrorLocal(null);
      protectedOmeqSelectedIdRef.current = selected.id;
      setPendingOmeqPrefill(null);
      appliedOmeqPrefillRequestIdRef.current = pending.requestId;

      try {
        sessionStorage.removeItem(OMEQ_STANDARDTEKST_PREFILL_STORAGE_KEY);
      } catch {
        // ignore
      }
    } else if (shouldApplyLagerPrefill && selected && pendingLager) {
      resetPreparatRows();
      setVirkestoffByKey({});
      setFormuleringByPreparatKey({});

      addPickedPreparat(pendingLager.preparat, pendingLager.preparatKey);
      for (const e of pendingLager.ekstraPreparater) addPickedPreparat(e.preparat, e.preparatKey);

      const lagerContent = normalizeTemplateContent(selected.content);
      setTallByIndex(buildInitialTallValues(lagerContent));
      if (pendingLager.formulering) {
        setFormuleringByPreparatKey({
          [pendingLager.preparatKey]: pendingLager.formulering,
          ...Object.fromEntries(
            pendingLager.ekstraPreparater
              .filter((e) => e.formulering)
              .map((e) => [e.preparatKey, e.formulering]),
          ),
        });
        const fIndices = getFormuleringTokenIndices(lagerContent);
        if (fIndices.length) {
          const nextF: Record<number, string> = {};
          for (const i of fIndices) nextF[i] = i === 0 ? pendingLager.formulering : "";
          setFormuleringByIndex(nextF);
        }
      }
      setAltByIndex({});
      setOptionalRemovedByIndex({});
      // «ANT» i malene er DOSERING-tokenet: første DOSERING får dagsforbruket fra
      // lagerbeholdning (FORMULERING bøyes etter tallet).
      const lagerDoseringIdx = getDoseringTokenIndices(lagerContent)[0];
      setDoseringByIndex(
        pendingLager.antall && lagerDoseringIdx !== undefined
          ? { 0: "", [lagerDoseringIdx]: pendingLager.antall }
          : { 0: "" },
      );
      setFritekstByIndex({ 0: "" });
      resetClockToAutomatic();
      // Måned/år (MM.YYYY) fra "dekket til" → DATO-tokenet rendres som "desember 2026".
      setDatoInput(pendingLager.datoInput);
      setErrorLocal(null);
      protectedLagerSelectedIdRef.current = selected.id;
      setPendingLagerPrefill(null);
      appliedLagerPrefillRequestIdRef.current = pendingLager.requestId;

      try {
        sessionStorage.removeItem(LAGER_STANDARDTEKST_PREFILL_STORAGE_KEY);
      } catch {
        // ignore
      }
    } else if (shouldApplyPalettePrefill && selected && pendingPalette) {
      resetPreparatRows();
      setVirkestoffByKey({});
      setFormuleringByPreparatKey({});

      if (pendingPalette.preparatList?.length) {
        for (const p of pendingPalette.preparatList) {
          addPickedPreparat(p.text, p.key);
        }
      }

      const normalizedContent = normalizeTemplateContent(selected.content);
      const nextTall = buildInitialTallValues(normalizedContent);
      if (pendingPalette.tallValues) {
        for (const [k, v] of Object.entries(pendingPalette.tallValues)) {
          nextTall[Number(k)] = v;
        }
      }
      setTallByIndex(nextTall);
      setAltByIndex({});
      setOptionalRemovedByIndex({});
      setDoseringByIndex({ 0: "" });
      setFritekstByIndex({ 0: "" });

      if (pendingPalette.formuleringValues) {
        const nextF: Record<number, string> = { 0: "" };
        for (const [k, v] of Object.entries(pendingPalette.formuleringValues)) {
          nextF[Number(k)] = v;
        }
        setFormuleringByIndex(nextF);
      }

      const clockTimeToUse = pendingPalette.clockTime ?? DEFAULT_CLOCK_TALL_TIME;
      setClockTime(clockTimeToUse);
      setClockDay(pendingPalette.clockDay ?? getAutomaticClockTallDay(clockTimeToUse));
      // Gjenopprettet, lagret klokkeslett er et bevisst valg – ikke auto-styrt.
      setClockAutoManaged(false);
      setDatoInput(pendingPalette.datoInput ?? "");
      setErrorLocal(null);

      protectedPaletteSelectedIdRef.current = selected.id;
      setPendingPalettePrefill(null);
      appliedPalettePrefillIdRef.current = pendingPalette.templateId;
    } else if (!shouldProtectCurrentSelection && !preserveInputsOnNextSelectRef.current) {
      if (!keepPreparatsOnNextSelectRef.current) {
        resetPreparatRows();
        setVirkestoffByKey({});
        setFormuleringByPreparatKey({});
      }
      setTallByIndex(buildInitialTallValues(activeTemplateContent));
      setAltByIndex({});
      setOptionalRemovedByIndex({});
      setDoseringByIndex({ 0: "" });
      setFritekstByIndex({ 0: "" });
      resetClockToAutomatic();
      setDatoInput("");
      const fIndices = getFormuleringTokenIndices(activeTemplateContent);
      if (fIndices.length) {
        const nextF: Record<number, string> = {};
        for (const i of fIndices) nextF[i] = "";
        setFormuleringByIndex(nextF);
      } else {
        setFormuleringByIndex({ 0: "" });
      }
      // Når vi åpner en helt ny standardtekst i edit mode, skal fokus gå til overskrift-feltet
      // (StandardTekstContent håndterer dette via titleInputRef).
      if (selected && !shouldAutoEditNew) {
        requestAnimationFrame(() => {
          preparatSearchInputRef.current?.focus();
          preparatSearchInputRef.current?.select();
        });
      }
    }

    // Always clear the flag after handling a selection change
    preserveInputsOnNextSelectRef.current = false;
    keepPreparatsOnNextSelectRef.current = false;
  }, [
    addPickedPreparat,
    activeTemplateContent,
    canManageStandardTekster,
    pendingOmeqPrefill,
    pendingPalettePrefill,
    pendingLagerPrefill,
    resetPreparatRows,
    selected,
    selectedId,
  ]);

  useEffect(() => {
    if (canManageStandardTekster) return;
    if (!isEditing) return;
    setIsEditing(false);
    setFollowUpsOpen(false);
  }, [canManageStandardTekster, isEditing]);

  useEffect(() => {
    if (!protectedOmeqSelectedIdRef.current) return;
    if (protectedOmeqSelectedIdRef.current === selectedId) return;
    protectedOmeqSelectedIdRef.current = null;
  }, [selectedId]);

  useEffect(() => {
    if (!protectedPaletteSelectedIdRef.current) return;
    if (protectedPaletteSelectedIdRef.current === selectedId) return;
    protectedPaletteSelectedIdRef.current = null;
  }, [selectedId]);

  useEffect(() => {
    if (!protectedLagerSelectedIdRef.current) return;
    if (protectedLagerSelectedIdRef.current === selectedId) return;
    protectedLagerSelectedIdRef.current = null;
  }, [selectedId]);

  // Auto-focus standardtekst search on first load when no template is selected
  useEffect(() => {
    if (loading) return;
    if (selected) return;

    requestAnimationFrame(() => {
      standardTekstSearchInputRef.current?.focus();
      standardTekstSearchInputRef.current?.select();
    });
  }, [loading, selected]);

  useEffect(() => {
    if (!omeqPrefill) return;
    if (appliedOmeqPrefillRequestIdRef.current === omeqPrefill.requestId) return;
    if (items.length === 0) return;

    const normalizedTargetTitle = omeqPrefill.templateTitle.trim().toLowerCase();
    const target = items.find((item) => item.title.trim().toLowerCase() === normalizedTargetTitle);
    if (!target) return;

    setPendingOmeqPrefill(omeqPrefill);

    if (selectedId !== target.id) {
      preserveInputsOnNextSelectRef.current = true;
      setSelectedId(target.id);
    }
  }, [items, omeqPrefill, selected, selectedId, setSelectedId]);

  // Overføring fra Lagerbeholdning: match malen på tittel og velg den.
  useEffect(() => {
    if (!lagerPrefill) return;
    if (appliedLagerPrefillRequestIdRef.current === lagerPrefill.requestId) return;
    if (items.length === 0) return;

    const normalizedTargetTitle = lagerPrefill.templateTitle.trim().toLowerCase();
    const target = items.find((item) => item.title.trim().toLowerCase() === normalizedTargetTitle);
    if (!target) return;

    setPendingLagerPrefill(lagerPrefill);

    if (selectedId !== target.id) {
      preserveInputsOnNextSelectRef.current = true;
      setSelectedId(target.id);
    }
  }, [items, lagerPrefill, selected, selectedId, setSelectedId]);

  // Detect palette prefill from global search and queue it
  useEffect(() => {
    const raw = (location.state as { palettePrefill?: unknown } | null)?.palettePrefill;
    if (!raw || !items.length) return;
    const parsed = parsePalettePrefill(raw);
    if (!parsed) return;
    if (appliedPalettePrefillIdRef.current === parsed.templateId) return;

    const target = items.find((item) => item.id === parsed.templateId);
    if (!target) return;

    setPendingPalettePrefill(parsed);
    if (selectedId !== target.id) {
      preserveInputsOnNextSelectRef.current = true;
      setSelectedId(target.id);
    }
  }, [items, location.state, selectedId, setSelectedId]);

  const startEdit = () => {
    if (!canManageStandardTekster) return;
    if (!selected) return;
    setDraftTitle(selected.title ?? "");
    setDraftCategory(selected.category ?? "");
    if (selected.title === "Ny standardtekst") {
      const base = selected.content ?? "";
      const normalized = normalizeTemplateContent(base);
      setDraftContent(
        normalized.trim().length
          ? normalized
          : sanitizeFarmasoytSignature(DEFAULT_NEW_STANDARDTEKST_CONTENT),
      );
    } else {
      setDraftContent(normalizeTemplateContent(selected.content ?? ""));
    }
    setDraftFollowUps((selected.followUps ?? []) as StandardTekstFollowUp[]);
    setFollowUpPick(null);
    setFollowUpLabel("");
    setEditingFollowUpId(null);
    setRestoredDraftAt(null);
    setRestoredVersionAt(null);
    setRemoteChangedWhileEditing(false);

    // Et mellomlagret utkast fra en tidligere økt settes inn igjen hvis teksten ikke er endret siden.
    const stored = readStoredDraft(selected.id);
    if (stored) {
      const baseMs = selected.updatedAt instanceof Date ? selected.updatedAt.getTime() : 0;
      if (stored.baseMs === baseMs && standardtekstDraftDiffers(selected, stored)) {
        setDraftTitle(stored.title);
        setDraftCategory(stored.category);
        setDraftContent(stored.content);
        setDraftFollowUps(stored.followUps);
        setRestoredDraftAt(stored.savedAtMs);
      } else {
        clearStoredDraft(selected.id);
      }
    }
    setIsEditing(true);
  };

  // «Forkast utkastet» i varselet om gjenopprettet utkast: tilbake til den lagrede teksten, fortsatt i redigering.
  const discardRestoredDraft = () => {
    if (!selected) return;
    clearStoredDraft(selected.id);
    setDraftTitle(selected.title ?? "");
    setDraftCategory(selected.category ?? "");
    setDraftContent(normalizeTemplateContent(selected.content ?? ""));
    setDraftFollowUps((selected.followUps ?? []) as StandardTekstFollowUp[]);
    setRestoredDraftAt(null);
    setRestoredVersionAt(null);
  };

  // Åpner en eldre versjon i redigering. Ingenting lagres før du trykker Lagre, og da havner
  // dagens tekst i historikken, så en gjenoppretting kan angres på samme måte.
  const restoreVersion = (version: StandardTekstVersion) => {
    setHistoryOpen(false);
    startEdit();
    setDraftTitle(version.title);
    setDraftCategory(version.category);
    setDraftContent(normalizeTemplateContent(version.content));
    setDraftFollowUps(version.followUps);
    setRestoredDraftAt(null);
    setRestoredVersionAt(version.savedAtMs);
  };

  const cancelEdit = () => {
    if (selected) clearStoredDraft(selected.id);
    setRestoredDraftAt(null);
    setRestoredVersionAt(null);
    setRemoteChangedWhileEditing(false);
    setDraftTitle(selected?.title ?? "");
    setDraftCategory(selected?.category ?? "");
    setDraftContent(normalizeTemplateContent(selected?.content ?? ""));
    setDraftFollowUps((selected?.followUps ?? []) as StandardTekstFollowUp[]);
    setFollowUpPick(null);
    setFollowUpLabel("");
    setEditingFollowUpId(null);
    setIsEditing(false);
  };

  const saveEdit = async (): Promise<boolean> => {
    if (!canManageStandardTekster) return false;
    if (!selected) return false;
    if (!draftContent.trim()) {
      setErrorLocal("Standardteksten kan ikke lagres uten innhold.");
      return false;
    }
    setSaving(true);
    setErrorLocal(null);
    try {
      const sanitizedDraftContent = normalizeTemplateContent(draftContent);
      // If admin selected a follow-up but didn't press +, include it on save.
      const followUpsToSave: StandardTekstFollowUp[] = (() => {
        if (!followUpPick) return draftFollowUps;

        const label = followUpLabel.trim() || `Oppfølging: ${followUpPick.title}`;
        const index = draftFollowUps.findIndex((p) => p.id === followUpPick.id);
        if (index >= 0) {
          if (draftFollowUps[index]?.label === label) return draftFollowUps;
          const next = [...draftFollowUps];
          next[index] = { ...next[index], label };
          return next;
        }

        return [...draftFollowUps, { id: followUpPick.id, label }];
      })();

      if (isLocalNewStandardtekstId(selected.id)) {
        // Første lagring av en ny tekst: nå opprettes dokumentet, med innholdet ferdig skrevet.
        const created = await standardTeksterApi.create(
          {
            title: draftTitle,
            category: draftCategory.trim() || undefined,
            content: sanitizedDraftContent,
            followUps: followUpsToSave,
            productLinks: productLinksById[selected.id],
          },
          actor,
        );
        setItems((prev) =>
          [created, ...prev.filter((it) => it.id !== selected.id && it.id !== created.id)].sort((a, b) =>
            a.title.localeCompare(b.title, "nb"),
          ),
        );
        setProductLinksById((map) => {
          const { [selected.id]: links, ...rest } = map;
          return links?.length ? { ...rest, [created.id]: links } : rest;
        });
        setSelectedId(created.id);
      } else {
        // Dagens tekst legges i historikken før den overskrives. Feiler det, lagres teksten likevel.
        if (
          actor?.uid &&
          standardtekstDraftDiffers(selected, {
            title: draftTitle,
            category: draftCategory,
            content: sanitizedDraftContent,
            followUps: followUpsToSave,
          })
        ) {
          try {
            await standardTeksterApi.archiveVersion(selected, actor.uid);
          } catch (archiveError) {
            console.warn("Kunne ikke lagre forrige versjon i historikken", archiveError);
          }
        }

        await standardTeksterApi.update(
          selected.id,
          {
            title: draftTitle,
            category: draftCategory.trim() || undefined,
            content: sanitizedDraftContent,
            followUps: followUpsToSave,
          },
          actor,
        );

        // Oppdater lokalt state så UI viser ny tekst uten refresh
        setItems((prev) =>
          prev.map((it) =>
            it.id === selected.id
              ? {
                  ...it,
                  title: draftTitle,
                  category: draftCategory.trim() || undefined,
                  content: sanitizedDraftContent,
                  followUps: followUpsToSave,
                  updatedByName: actor?.name ?? it.updatedByName,
                  updatedAt: new Date(),
                }
              : it,
          ),
        );
      }

      // Sync local draft + clear add-form
      setDraftContent(sanitizedDraftContent);
      setDraftFollowUps(followUpsToSave);
      setFollowUpPick(null);
      setFollowUpLabel("");
      setEditingFollowUpId(null);

      clearStoredDraft(selected.id);
      setRestoredDraftAt(null);
      setRestoredVersionAt(null);
      setRemoteChangedWhileEditing(false);
      setIsEditing(false);
      return true;
    } catch (e) {
      const message = e instanceof Error ? e.message : "Ukjent feil ved lagring";
      setErrorLocal(message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createNewStandardTekst = async () => {
    if (!canManageStandardTekster) return;
    // Ikke la et nytt, ulagret utkast bli overskrevet/forlatt stille hvis brukeren
    // trykker "Ny standardtekst" igjen mens det forrige fortsatt ikke er lagret.
    if (isEmptyNewDraftItem(selected)) {
      pendingActionRef.current = () => {
        void createNewStandardTekstInner();
      };
      setLeaveConfirmOpen(true);
      return;
    }
    await createNewStandardTekstInner();
  };

  const createNewStandardTekstInner = async () => {
    setCreating(true);
    setErrorLocal(null);

    try {
      // Ingenting skrives til databasen før første Lagre; utkastet lever bare her i nettleseren.
      const localItem: StandardTekst = {
        id: LOCAL_NEW_STANDARDTEKST_ID,
        title: "Ny standardtekst",
        category: undefined,
        content: "",
        followUps: [],
        isActive: true,
        createdByName: actor?.name ?? undefined,
        updatedByName: actor?.name ?? undefined,
        updatedAt: null,
      };

      // Add to local list and select it immediately
      setItems((prev) => [localItem, ...prev.filter((it) => it.id !== LOCAL_NEW_STANDARDTEKST_ID)]);

      setSelectedId(localItem.id);

      // Start editing right away
      setDraftTitle(localItem.title);
      setDraftCategory(localItem.category ?? "");
      const base = localItem.content ?? "";
      const normalized = normalizeTemplateContent(base);
      setDraftContent(
        normalized.trim().length
          ? normalized
          : sanitizeFarmasoytSignature(DEFAULT_NEW_STANDARDTEKST_CONTENT),
      );
      newDraftStartContentRef.current = normalized.trim().length
        ? normalized
        : sanitizeFarmasoytSignature(DEFAULT_NEW_STANDARDTEKST_CONTENT);
      setIsEditing(true);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Ukjent feil ved opprettelse";
      setErrorLocal(message);
    } finally {
      setCreating(false);
    }
  };

  const followUpLabelPresets = useMemo(
    () => [
      "Kunden svarer ja",
      "Kunden svarer nei",
      "Kunden ønsker å bytte",
      "Kunden ønsker å slette",
      "Kunden har spørsmål",
      "Annet",
    ],
    [],
  );

  const formuleringSuggestions = useMemo(
    () => [
      "brusetablett",
      "bukkaltablett",
      "depotgranulat",
      "depotkapsel",
      "depotplaster",
      "depottablett",
      "dose",
      "doser",
      "dråper",
      "enterogranulat",
      "enterokapsel",
      "enterotablett",
      "film",
      "gel",
      "granulat",
      "granulat til mikstur",
      "infusjonsvæske",
      "inhalasjonsaerosol",
      "inhalasjonspulver",
      "inhalasjonsspray",
      "inhalasjonsvæske",
      "inhalator",
      "injeksjon",
      "injeksjons-/infusjonsvæske",
      "kapsel",
      "kapsler",
      "konsentrat til infusjonsvæske",
      "konsentrat til oppløsning",
      "krem",
      "liniment",
      "liniment, oppløsning",
      "mikstur",
      "ml",
      "mikstur, dråper",
      "munnskyllevæske",
      "munnspray",
      "nesedråpe",
      "nesedråper",
      "nesespray",
      "oral oppløsning",
      "oral suspensjon",
      "pastill",
      "plaster",
      "pulver",
      "pulver til infusjonsvæske",
      "pulver til injeksjonsvæske",
      "pulver til mikstur",
      "pulver til oral oppløsning",
      "rektalsalve",
      "rektalsuspensjon",
      "rektalvæske",
      "salve",
      "sirup",
      "smeltetablett",
      "spray",
      "sprøyte",
      "sprøyter",
      "stikkpille",
      "sublingvaltablett",
      "sugetablett",
      "tablett",
      "tabletter",
      "tyggegummi",
      "tyggetablett",
      "tyggetabletter",
      "vaginalgel",
      "vaginalkapsel",
      "vaginalkrem",
      "vaginalring",
      "vaginalstikkpille",
      "vaginaltablett",
      "vagitorie",
      "øredråpe",
      "øredråper",
      "øredråper, oppløsning",
      "øyedråpe",
      "øyedråper",
      "øyedråper, oppløsning",
      "øyedråper, suspensjon",
      "øyegel",
      "øyesalve",
    ],
    [],
  );

  const followUpOptions = useMemo(() => {
    return (items ?? [])
      .filter((t) => t.id !== selected?.id)
      .map((t) => ({ id: t.id, title: t.title }));
  }, [items, selected?.id]);

  const followUpOptionsById = useMemo(() => {
    return new Map(followUpOptions.map((option) => [option.id, option] as const));
  }, [followUpOptions]);

  const categoryOptions = useMemo(() => {
    const categories = new Set<string>();

    for (const t of items ?? []) {
      const c = (t.category ?? "").trim();
      if (c) categories.add(c);
    }

    // Ensure selected category is included even if it isn't in the filtered list
    if (selected?.category?.trim()) {
      categories.add(selected.category.trim());
    }

    return Array.from(categories).sort((a, b) => a.localeCompare(b, "nb"));
  }, [items, selected?.category]);

  const addFollowUp = () => {
    if (!followUpPick) return;
    const label = followUpLabel.trim() || `Oppfølging: ${followUpPick.title}`;

    setDraftFollowUps((prev) => {
      const index = prev.findIndex((p) => p.id === followUpPick.id);
      if (index >= 0) {
        if (prev[index]?.label === label) return prev;
        const next = [...prev];
        next[index] = { ...next[index], label };
        return next;
      }
      return [...prev, { id: followUpPick.id, label }];
    });

    setFollowUpPick(null);
    setFollowUpLabel("");
    setEditingFollowUpId(null);
  };

  const removeFollowUp = (id: string) => {
    setDraftFollowUps((prev) => prev.filter((p) => p.id !== id));
    if (editingFollowUpId === id) {
      setFollowUpPick(null);
      setFollowUpLabel("");
      setEditingFollowUpId(null);
    }
  };

  const startRenameFollowUp = (followUp: StandardTekstFollowUp) => {
    const option = followUpOptionsById.get(followUp.id);
    setFollowUpPick(option ?? { id: followUp.id, title: followUp.label });
    setFollowUpLabel(followUp.label ?? "");
    setEditingFollowUpId(followUp.id);
  };

  const moveFollowUp = (fromId: string, toId: string) => {
    if (!fromId || !toId || fromId === toId) return;
    setDraftFollowUps((prev) => {
      const fromIndex = prev.findIndex((item) => item.id === fromId);
      const toIndex = prev.findIndex((item) => item.id === toId);
      if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) return prev;

      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
  };

  const handleFollowUpDragStart = (id: string) => {
    if (!isEditing) return;
    draggingFollowUpIdRef.current = id;
    setDragOverFollowUpId(id);
  };

  const handleFollowUpDragEnd = () => {
    draggingFollowUpIdRef.current = null;
    setDragOverFollowUpId(null);
  };

  const handleFollowUpDragOver = (event: React.DragEvent, overId: string) => {
    if (!isEditing) return;
    const draggingId = draggingFollowUpIdRef.current;
    if (!draggingId || draggingId === overId) return;
    event.preventDefault();
    if (dragOverFollowUpId !== overId) {
      setDragOverFollowUpId(overId);
    }
  };

  const handleFollowUpDrop = (event: React.DragEvent, dropId: string) => {
    if (!isEditing) return;
    event.preventDefault();
    const draggingId = draggingFollowUpIdRef.current;
    if (draggingId && draggingId !== dropId) {
      moveFollowUp(draggingId, dropId);
    }
    draggingFollowUpIdRef.current = null;
    setDragOverFollowUpId(null);
  };

  // Utgangsteksten huskes mens man går mellom oppfølgingstekster, så valgene og
  // veien tilbake blir stående.
  const [followUpTrail, setFollowUpTrail] = useState<{ originId: string; currentId: string } | null>(
    null,
  );
  const activeTrail =
    followUpTrail && followUpTrail.currentId === selectedId ? followUpTrail : null;
  const followUpOrigin = activeTrail
    ? (items.find((item) => item.id === activeTrail.originId) ?? null)
    : null;

  // Velger man en tekst på annet vis (listen, søket), starter man på nytt.
  useEffect(() => {
    if (followUpTrail && followUpTrail.currentId !== selectedId) setFollowUpTrail(null);
  }, [followUpTrail, selectedId]);

  // Svarene som alltid står i oppfølgingspanelet.
  const replyTexts = useMemo(
    () =>
      items.filter((item) => item.isActive !== false && isReplyText(item)),
    [items],
  );

  const openFollowUp = (id: string) => {
    if (guardSelect(id)) return;
    const originId = activeTrail?.originId ?? selectedId;
    setFollowUpTrail(originId && originId !== id ? { originId, currentId: id } : null);
    preserveInputsOnNextSelectRef.current = true;
    setSelectedId(id);
  };

  // Editor for follow-up texts
  const followUpsEditor = (
    <Box sx={{ mt: 0.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Legg til oppfølgingstekster som knapper for denne standardteksten.
      </Typography>
      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mb: 1 }}>
        Klikk på en chip for å endre navn. Dra og slipp for å endre rekkefølge.
      </Typography>

      {draftFollowUps.length > 0 ? (
        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" sx={{ mb: 1.25 }}>
          {draftFollowUps.map((fu) => (
            <Chip
              key={fu.id}
              label={fu.label}
              onClick={() => {
                if (canManageStandardTekster && isEditing) {
                  startRenameFollowUp(fu);
                  return;
                }
                openFollowUp(fu.id);
              }}
              onDelete={canManageStandardTekster && isEditing ? () => removeFollowUp(fu.id) : undefined}
              deleteIcon={canManageStandardTekster && isEditing ? <DeleteOutlineIcon /> : undefined}
              icon={<OpenInNewIcon />}
              variant={editingFollowUpId === fu.id ? "filled" : "outlined"}
              color={editingFollowUpId === fu.id ? "primary" : "default"}
              draggable={canManageStandardTekster && isEditing}
              onDragStart={() => handleFollowUpDragStart(fu.id)}
              onDragEnd={handleFollowUpDragEnd}
              onDragOver={(event) => handleFollowUpDragOver(event, fu.id)}
              onDrop={(event) => handleFollowUpDrop(event, fu.id)}
              sx={{
                cursor: canManageStandardTekster && isEditing ? "grab" : "pointer",
                opacity:
                  draggingFollowUpIdRef.current && draggingFollowUpIdRef.current === fu.id ? 0.8 : 1,
                borderStyle: dragOverFollowUpId === fu.id ? "dashed" : undefined,
              }}
            />
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>
          Ingen oppfølgingstekster lagt til enda.
        </Typography>
      )}

      <Stack
        direction={{ xs: "column", sm: "row" }}
        spacing={1}
        alignItems={{ xs: "stretch", sm: "center" }}
      >
        <Autocomplete
          size="small"
          disabled={!isEditing}
          value={followUpPick}
          onChange={(_, v) => {
            setFollowUpPick(v);
            if (!v) {
              setEditingFollowUpId(null);
              return;
            }
            const existing = draftFollowUps.find((p) => p.id === v.id);
            if (existing) {
              setFollowUpLabel(existing.label ?? "");
              setEditingFollowUpId(existing.id);
            } else {
              setFollowUpLabel("");
              setEditingFollowUpId(null);
            }
          }}
          options={followUpOptions}
          getOptionLabel={(o) => o.title}
          renderInput={(params) => <TextField {...params} label="Velg oppfølgingstekst" />}
          fullWidth
        />

        <Autocomplete
          freeSolo
          size="small"
          disabled={!isEditing}
          value={followUpLabel}
          onInputChange={(_, v) => setFollowUpLabel(v)}
          options={followUpLabelPresets}
          renderInput={(params) => (
            <TextField {...params} label="Etikett" placeholder="F.eks. Kunden svarer ja" />
          )}
          fullWidth
        />

        <IconButton
          aria-label={editingFollowUpId ? "Oppdater oppfølging" : "Legg til oppfølging"}
          disabled={!isEditing || !followUpPick}
          onClick={addFollowUp}
        >
          <AddIcon />
        </IconButton>
      </Stack>

      <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
        Tips: Trykk Rediger på standardteksten først, så kan du legge til/fjerne oppfølginger og
        lagre.
      </Typography>
    </Box>
  );

  // Hva som må fylles ut før teksten kan kopieres. null = klar til kopiering.
  // All validering kjører mot den effektive malen, ikke rå-malen.
  const getCopyValidationError = (): string | null => {
    const validationContent = effectiveTemplateContent;

    // Prevent copying if the template requires a number and it hasn't been filled in.
    if (templateHasTallToken(validationContent)) {
      const indices = getTallTokenIndices(validationContent);
      const missing = indices.filter((i) => !(tallByIndex[i] ?? "").trim());
      if (missing.length) {
        const label = missing.map((i) => getTallFieldLabel(validationContent, i)).join(", ");
        return `Fyll inn feltet før du kopierer teksten: ${label}.`;
      }

      const invalid = indices.filter((i) => !isTallValueValid(tallByIndex[i] ?? ""));
      if (invalid.length) {
        const label = invalid.map((i) => getTallFieldLabel(validationContent, i)).join(", ");
        return `Tallfelt må inneholde kun tall: ${label}.`;
      }
    }

    // DOSERING er fritekst, så det eneste kravet er at feltet ikke står tomt.
    if (templateHasDoseringToken(validationContent)) {
      const indices = getDoseringTokenIndices(validationContent);
      const missing = indices.filter((i) => !(doseringByIndex[i] ?? "").trim());
      if (missing.length) {
        const label = missing.map((i) => (i === 0 ? "DOSERING" : `DOSERING${i}`)).join(", ");
        return `Fyll inn dosering før du kopierer teksten: ${label}.`;
      }
    }

    // FRITEKST godtar alt innhold, men feltet må være utfylt – ellers ville
    // token-navnet blitt kopiert rått inn i en melding til kunden.
    if (templateHasFritekstToken(validationContent)) {
      const indices = getFritekstTokenIndices(validationContent);
      const missing = indices.filter((i) => !(fritekstByIndex[i] ?? "").trim());
      if (missing.length) {
        const label = missing.map((i) => (i === 0 ? "FRITEKST" : `FRITEKST${i}`)).join(", ");
        return `Fyll inn fritekstfeltet før du kopierer teksten: ${label}.`;
      }
    }

    // Uten dette havner råtokenet DATO / DATO_MND i meldingen til kunden.
    if (templateHasDatoToken(validationContent) && !effectiveDato) {
      return "Fyll inn dato før du kopierer teksten.";
    }
    if (templateHasDatoMndToken(validationContent) && !formattedDatoMnd) {
      return "Fyll inn måned/år før du kopierer teksten.";
    }

    if (templateHasKlokkeslettDagToken(validationContent)) {
      const clockLabel = formatClockTallValue(clockTime, clockDay).trim();
      if (!clockLabel) {
        return "Velg klokkeslett før du kopierer teksten.";
      }
    }

    // Krev utfylt preparat når malen har PREPARAT-token. Uten dette har det skjedd
    // at tekst med råtokenet "PREPARAT1" ble kopiert og sendt til kunde.
    if (templateHasPreparatToken(validationContent) && pickedPreparats.length === 0) {
      return "Velg preparat før du kopierer teksten.";
    }

    // Krev at hver alternativ-gruppe ({{seg1 / seg2}}) er valgt, ellers kan de
    // ubrukte alternativene ende opp i teksten som sendes til kunde. replaceAltGroups
    // bytter ut de valgte gruppene, så står det fortsatt en gruppe igjen i den
    // effektive malen er den uvalgt.
    if (templateHasAltToken(validationContent)) {
      return "Velg alternativ før du kopierer teksten.";
    }

    if (templateHasVirkestoffToken(validationContent) && !resolvedVirkestoff) {
      return "Velg et preparat med virkestoff før du kopierer teksten.";
    }
    if (templateHasFormuleringTokens(validationContent)) {
      const indices = getFormuleringTokenIndices(validationContent);
      const missingLabels = new Set<string>();

      for (const idx of indices.filter((i) => i > 0)) {
        if (!resolveFormuleringTokenValue(idx, validationContent)) {
          missingLabels.add(`FORMULERING${idx}`);
        }
      }

      const hasUnnumberedToken = tokenRegex("FORMULERING").test(validationContent);
      if (hasUnnumberedToken) {
        const occurrenceValues = buildUnnumberedFormuleringOccurrenceValues(validationContent);
        if (!occurrenceValues.length || occurrenceValues.some((value) => !value.trim())) {
          missingLabels.add("FORMULERING");
        }
      } else if (indices.includes(0) && !resolveFormuleringTokenValue(0, validationContent)) {
        missingLabels.add("FORMULERING");
      }

      if (missingLabels.size) {
        const label = Array.from(missingLabels).join(", ");
        return `Fyll inn formulering før du kopierer teksten: ${label}.`;
      }
    }

    return null;
  };

  const handleClearAll = () => {
    clearPreparats();
    setVirkestoffByKey({});
    setFormuleringByPreparatKey({});
    clearInputFields();
    setAltByIndex({});
    setOptionalRemovedByIndex({});
    setErrorLocal(null);
  };

  // Teksten med alle feltene fylt inn. `navn` settes inn for XX. Uten navn blir XX stående.
  const lagFerdigTekst = (navn: string | null | undefined): string => {
    const selectedContent = activeTemplateContent;
    // All validering under kjører mot den effektive malen, ikke rå-malen: det som
    // ikke havner i kopiert tekst skal ikke kreves utfylt. Garantien består – alt
    // som faktisk overlever inn i teksten blir fortsatt krevd, så råtokens kan
    // ikke nå kunden.
    const validationContent = effectiveTemplateContent;

    // Build base text
    let text = buildPreviewContent({
      template: selectedContent,
      firstName: navn,
      picked: pickedPreparats,
    });

    // Fjern bortvalgte avkryssbare setninger ([[...]] / {{...}}) FØRST, så indre
    // alternativ-grupper og tokens i en bortvalgt setning ikke resolves eller
    // forskyver forekomst-indeksene til det som faktisk blir med.
    text = replaceOptionalGroups(text, (idx) => Boolean(effectiveOptionalRemoved[idx]));

    // Løs opp alternativ-grupper FØR de andre tokenene erstattes – et valgt
    // segment kan selv inneholde f.eks. DATO/PREPARAT1/TALL som må resolves videre.
    text = replaceAltGroups(text, (idx) => altByIndex[idx] ?? null);

    // Ensure PREPARAT tokens are actually resolved in the copied text.
    // Preview replaces them in the renderer, but clipboard needs real text.
    if (tekstPreparater.length) {
      const navn = tekstPreparater.map((p) => p.text);
      const list = formatPreparatList(navn);
      const settInn = (token: RegExp, verdi: string) => {
        text = text.replace(token, (_token: string, offset: number, hele: string) =>
          storForbokstavIStarten(verdi, hele.slice(0, offset)),
        );
      };

      // Replace PREPARAT (list) always
      settInn(/\bPREPARAT\b/g, list);

      // Replace PREPARAT1.
      // If the template only uses PREPARAT1 but multiple preparater are chosen,
      // we insert the full list (same behaviour as preview).
      if (navn.length > 1 && !/\bPREPARAT2\b/.test(selectedContent)) {
        settInn(/\bPREPARAT1\b/g, list);
      } else {
        settInn(/\bPREPARAT1\b/g, navn[0]);
      }

      // Replace PREPARAT2 only if we actually have a second preparat
      if (navn[1]) {
        settInn(/\bPREPARAT2\b/g, navn[1]);
      }
    }

    // Apply date replacements afterwards
    if (effectiveDato) {
      text = replaceDatoTokens(text, effectiveDato);
    }
    if (formattedDatoMnd) {
      text = replaceDatoMndTokens(text, formattedDatoMnd);
    }

    if (templateHasKlokkeslettDagToken(selectedContent)) {
      text = replaceKlokkeslettDagTokens(text, formatClockTallValue(clockTime, clockDay));
    }

    // PAKKE → "pakke"/"pakker" ut fra nærmeste foranstående TALL.
    // Må skje FØR TALL-tokenene erstattes med selve tallene.
    text = replacePakkeTokens(text, (idx) => (tallByIndex[idx] ?? "").trim());

    // Replace each TALL token individually (TALL, TALL1, TALL2…)
    if (templateHasTallToken(selectedContent)) {
      for (const idx of getTallTokenIndices(selectedContent)) {
        const v = (tallByIndex[idx] ?? "").trim();
        if (!v) continue;
        text = replaceTallTokenByIndex(text, idx, v);
      }
    }

    // Replace VIRKESTOFF token (based on picked preparat)
    if (templateHasVirkestoffToken(selectedContent) && resolvedVirkestoff) {
      text = text.replace(/\bVIRKESTOFF\b/g, resolvedVirkestoff);
    }

    // Replace FORMULERING tokens (free text) by index (FORMULERING, FORMULERING1, ...)
    if (templateHasFormuleringTokens(validationContent)) {
      const indices = getFormuleringTokenIndices(validationContent);
      const hasNumbered = indices.some((idx) => idx > 0);

      if (hasNumbered) {
        for (const idx of indices.filter((i) => i > 0)) {
          const v = resolveFormuleringTokenValue(idx, validationContent);
          if (!v) continue;
          text = replaceFormuleringTokenByIndex(text, idx, v);
        }
      }

      const hasUnnumberedToken = tokenRegex("FORMULERING").test(validationContent);
      if (hasUnnumberedToken) {
        // Verdiene bygges fra den effektive malen, ikke rå-malen. Erstatningen går
        // gjennom tokenene i `text` i rekkefølge, så hadde vi tellet forekomster i
        // rå-malen ville en umerket FORMULERING inne i en bortvalgt setning ha
        // forskjøvet indeksene og satt inn verdien fra feil forekomst.
        const occurrenceValues = buildUnnumberedFormuleringOccurrenceValues(validationContent);
        if (occurrenceValues.length > 0) {
          text = replaceUnnumberedFormuleringTokensByOccurrence(text, occurrenceValues);
        } else {
          const v0 = resolveFormuleringTokenValue(0, validationContent);
          if (v0) {
            text = replaceFormuleringTokenByIndex(text, 0, v0);
          }
        }
      }
    }

    // DOSERING (fritekst) erstattes per indeks, som TALL.
    if (templateHasDoseringToken(validationContent)) {
      for (const idx of getDoseringTokenIndices(validationContent)) {
        const v = (doseringByIndex[idx] ?? "").trim();
        if (!v) continue;
        text = replaceDoseringTokenByIndex(text, idx, v);
      }
    }

    // FRITEKST erstattes per indeks. Bare mellomrom rundt verdien fjernes –
    // innholdet ellers settes inn ordrett, med tegnene og bokstavstørrelsen
    // brukeren skrev.
    if (templateHasFritekstToken(validationContent)) {
      for (const idx of getFritekstTokenIndices(validationContent)) {
        const v = (fritekstByIndex[idx] ?? "").trim();
        if (!v) continue;
        text = replaceFritekstTokenByIndex(text, idx, v);
      }
    }

    return (text ?? "").trim();
  };

  // «Tøm etter kopi»: gjør klart til neste tekst.
  const clearAfterCopy = () => {
    const selectedContent = activeTemplateContent;
    clearPreparats();
    // Produsent og størrelse gjelder bare for denne teksten. Auto vnr og «Tøm etter kopi» beholdes.
    setIncludeManufacturerInPreparatText(false);
    setIncludePackSizeInPreparatText(false);
    setVirkestoffByKey({});
    setFormuleringByPreparatKey({});

    if (templateHasTallToken(selectedContent)) {
      setTallByIndex(buildInitialTallValues(selectedContent));
    } else {
      setTallByIndex({ 0: "" });
    }
    setAltByIndex({});
    setOptionalRemovedByIndex({});
    setDoseringByIndex({ 0: "" });
    setFritekstByIndex({ 0: "" });
    resetClockToAutomatic();

    setSearch("");
    setDatoInput("");
    if (templateHasFormuleringTokens(selectedContent)) {
      const fIndices = getFormuleringTokenIndices(selectedContent);
      if (fIndices.length) {
        const nextF: Record<number, string> = {};
        for (const i of fIndices) nextF[i] = "";
        setFormuleringByIndex(nextF);
      } else {
        setFormuleringByIndex({ 0: "" });
      }
    } else {
      setFormuleringByIndex({ 0: "" });
    }
  };

  const copyBodyToClipboard = async (): Promise<boolean> => {
    if (!selected) return false;
    if (isEditing) return false;

    // If the user has marked (selected) text, do NOT auto-copy the full template.
    // This keeps normal text selection + Ctrl/Cmd+C working.
    const selectionText = window.getSelection?.()?.toString() ?? "";
    if (selectionText.trim().length > 0) {
      return false;
    }

    const validationError = getCopyValidationError();
    if (validationError) {
      setErrorLocal(validationError);
      return false;
    }

    const text = lagFerdigTekst(firstName);
    if (!text) return false;

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      logUsage("standardtekst_copy", { standardtekstId: selected.id });

      if (clearOnCopy) clearAfterCopy();

      return true;
    } catch {
      // Fallback for eldre nettlesere / usikre kontekster
      try {
        const el = document.createElement("textarea");
        el.value = text;
        el.setAttribute("readonly", "");
        el.style.position = "absolute";
        el.style.left = "-9999px";
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
        setCopied(true);
        logUsage("standardtekst_copy", { standardtekstId: selected.id });

        if (clearOnCopy) clearAfterCopy();

        return true;
      } catch {
        // ignore
        return false;
      }
    }
  };

  // Legger den utfylte teksten i listen over tekster som skal kombineres, eller lagrer endringene
  // når den ble åpnet derfra. Samme krav til utfylte felt som ved kopiering.
  const leggTilKombinert = () => {
    if (!selected || isEditing) return;
    const validationError = getCopyValidationError();
    if (validationError) {
      setErrorLocal(validationError);
      return;
    }
    // XX blir stående: navnet skal ikke inn i prompten, AI-chatten husker det selv.
    const tekst = lagFerdigTekst(null);
    if (!tekst) return;
    if (kombinerte.some((k) => k.id !== redigererId && k.tekstId === selected.id && k.tekst === tekst)) {
      setErrorLocal("Denne teksten ligger allerede i listen.");
      return;
    }

    const ny: KombinertTekst = {
      id: redigererId ?? Math.max(0, ...kombinerte.map((k) => k.id)) + 1,
      tekstId: selected.id,
      tittel: selected.title,
      preparater: formatPreparatList(tekstPreparater.map((p) => p.text)),
      tekst,
      mal: effectiveTemplateContent,
      utfylling: {
        preparatRows,
        virkestoffByKey,
        formuleringByPreparatKey,
        formuleringByIndex,
        autoFormulering: { ...autoFormuleringRef.current },
        tallByIndex,
        doseringByIndex,
        fritekstByIndex,
        altByIndex,
        optionalRemovedByIndex,
        clockTime,
        clockDay,
        datoInput,
      },
    };
    setKombinerte((prev) =>
      redigererId === null ? [...prev, ny] : prev.map((k) => (k.id === redigererId ? ny : k)),
    );
    setRedigererId(null);
    setErrorLocal(null);
    if (clearOnCopy) clearAfterCopy();
  };

  // Åpner en tekst fra listen med feltene slik de ble fylt ut.
  const aapneKombinert = (k: KombinertTekst) => {
    if (!items.some((it) => it.id === k.tekstId)) {
      setErrorLocal("Standardteksten finnes ikke lenger.");
      return;
    }
    if (guardSelect(k.tekstId)) return;
    const u = k.utfylling;
    restorePreparatRows(u.preparatRows);
    setVirkestoffByKey(u.virkestoffByKey);
    setFormuleringByPreparatKey(u.formuleringByPreparatKey);
    setFormuleringByIndex(u.formuleringByIndex);
    autoFormuleringRef.current = { ...u.autoFormulering };
    setTallByIndex(u.tallByIndex);
    setDoseringByIndex(u.doseringByIndex);
    setFritekstByIndex(u.fritekstByIndex);
    setAltByIndex(u.altByIndex);
    setOptionalRemovedByIndex(u.optionalRemovedByIndex);
    // Svarfristen som ligger i listen skal ikke endre seg av seg selv mens teksten er åpen.
    setClockAutoManaged(false);
    setClockTime(u.clockTime);
    setClockDay(u.clockDay);
    setDatoInput(u.datoInput);
    setErrorLocal(null);
    setRedigererId(k.id);
    if (k.tekstId !== selectedId) {
      preserveInputsOnNextSelectRef.current = true;
      setSelectedId(k.tekstId);
    }
  };

  const flyttKombinertOpp = (index: number) =>
    setKombinerte((prev) => {
      const next = [...prev];
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
      return next;
    });

  // Avbryt/Slett på en ny tekst som aldri er lagret: det finnes ingenting å slette i databasen,
  // så teksten forkastes. Har du skrevet noe, spør vi først.
  const requestDiscardLocalNew = () => {
    const title = draftTitle.trim();
    const untouched =
      (title === "" || title === "Ny standardtekst") &&
      !draftCategory.trim() &&
      (!draftContent.trim() ||
        normalizeTemplateContent(draftContent) === normalizeTemplateContent(newDraftStartContentRef.current));
    if (untouched) {
      const id = selected?.id;
      setItems((prev) => prev.filter((it) => it.id !== id));
      setSelectedId(null);
      setIsEditing(false);
      return;
    }
    pendingActionRef.current = null;
    setLeaveConfirmOpen(true);
  };

  const requestDelete = () => {
    if (!canManageStandardTekster) return;
    if (!selected) return;
    if (isLocalNewStandardtekstId(selected.id)) {
      requestDiscardLocalNew();
      return;
    }
    setDeleteOpen(true);
  };

  const closeDelete = () => {
    if (deleting) return;
    setDeleteOpen(false);
  };

  const confirmDelete = async () => {
    if (!canManageStandardTekster) return;
    if (!selected) return;
    setDeleting(true);
    setErrorLocal(null);

    try {
      if (isLocalNewStandardtekstId(selected.id)) {
        // Aldri lagret: det finnes ikke noe i databasen å slette.
        setItems((prev) => prev.filter((it) => it.id !== selected.id));
        setSelectedId(null);
      } else {
        await deleteStandardTekst({
          id: selected.id,
          setItems,
          setSelectedId,
          onError: (msg) => setErrorLocal(msg),
        });
      }

      setDeleteOpen(false);
      setIsEditing(false);
      setDraftTitle("");
      setDraftCategory("");
      setDraftContent("");
      resetPreparatRows();
    } catch {
      // errorLocal is set via onError
    } finally {
      setDeleting(false);
    }
  };

  const toggleStandardTekstActive = async (id: string, isActive: boolean) => {
    if (!canManageStandardTekster) return;
    if (isLocalNewStandardtekstId(id)) return;

    await standardTeksterApi.update(id, { isActive }, actor);

    setItems((prev) => {
      const next = prev.map((it) => (it.id === id ? { ...it, isActive } : it));
      if (!isActive && selectedId === id) {
        const nextActive = next.find((it) => it.id !== id && it.isActive !== false);
        setSelectedId(nextActive?.id ?? null);
        setIsEditing(false);
      }
      return next;
    });
  };

  // Hindrer at en "Ny standardtekst" som ble opprettet (createEmpty gjør en ekte
  // Firestore-skriving med det samme, se createNewStandardTekst) men aldri lagret,
  // blir liggende for alltid hvis brukeren forlater den uten å lagre eller slette –
  // enten ved å navigere til en annen side i appen, ELLER ved å bytte til en annen
  // standardtekst i listen (som ikke går via router, bare setSelectedId direkte).
  // `pendingActionRef` holder handlingen som skal utføres når dialogen er besvart.
  const pendingActionRef = useRef<(() => void) | null>(null);

  const guardLeave = useCallback(
    (targetPath: string): boolean => {
      if (isEmptyNewDraftItem(selected)) {
        pendingActionRef.current = () => navigate(targetPath);
        setLeaveConfirmOpen(true);
        return true;
      }
      if (hasUnsavedEdits) {
        pendingActionRef.current = () => navigate(targetPath);
        setUnsavedOpen(true);
        return true;
      }
      return false;
    },
    [selected, isEmptyNewDraftItem, hasUnsavedEdits, navigate],
  );

  // Kalles før vi bytter til en annen standardtekst i sidebar-listen/søket.
  // Returnerer true hvis byttet ble stanset (dialog vist i stedet).
  const guardSelect = useCallback(
    (targetId: string): boolean => {
      if (targetId === selected?.id) return false;
      if (isEmptyNewDraftItem(selected)) {
        pendingActionRef.current = () => setSelectedId(targetId);
        setLeaveConfirmOpen(true);
        return true;
      }
      if (hasUnsavedEdits) {
        pendingActionRef.current = () => setSelectedId(targetId);
        setUnsavedOpen(true);
        return true;
      }
      return false;
    },
    [selected, isEmptyNewDraftItem, hasUnsavedEdits, setSelectedId],
  );

  useEffect(() => {
    setGuard(guardLeave);
    return () => setGuard(null);
  }, [guardLeave, setGuard]);

  // Sikkerhetsnett for faner som lukkes/lastes på nytt e.l. – kan ikke vise egen
  // dialog her (nettlesere ignorerer egendefinert tekst), men gir en generisk
  // "vil du forlate siden?"-advarsel fra nettleseren.
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (!isEmptyNewDraftItem(selectedRef.current) && !hasUnsavedEditsRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
    // isEmptyNewDraftItem is a useCallback with stable ([]) deps; selected is read
    // via selectedRef above so this listener never needs to be re-attached.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleContinueWriting = () => {
    setLeaveConfirmOpen(false);
    pendingActionRef.current = null;
  };

  const handleDeleteAndLeave = async () => {
    const idToDelete = selected?.id;
    setLeaveActionBusy(true);
    try {
      if (idToDelete) {
        // En lokal, aldri lagret tekst finnes ikke i databasen.
        if (!isLocalNewStandardtekstId(idToDelete)) await standardTeksterApi.remove(idToDelete);
        setItems((prev) => prev.filter((it) => it.id !== idToDelete));
      }
      setLeaveConfirmOpen(false);
      setIsEditing(false);
      const runPendingAction = pendingActionRef.current;
      pendingActionRef.current = null;
      runPendingAction?.();
    } catch (e) {
      setErrorLocal(e instanceof Error ? e.message : "Kunne ikke slette standardteksten");
    } finally {
      setLeaveActionBusy(false);
    }
  };

  const handleSaveAndLeave = async () => {
    setLeaveActionBusy(true);
    try {
      const ok = await saveEdit();
      if (!ok) return;
      setLeaveConfirmOpen(false);
      const runPendingAction = pendingActionRef.current;
      pendingActionRef.current = null;
      runPendingAction?.();
    } finally {
      setLeaveActionBusy(false);
    }
  };

  // Avbryt-knappen: spør først hvis noe er endret.
  const requestCancelEdit = () => {
    if (selected && isLocalNewStandardtekstId(selected.id)) {
      requestDiscardLocalNew();
      return;
    }
    if (hasUnsavedEdits) {
      pendingActionRef.current = null;
      setUnsavedOpen(true);
      return;
    }
    cancelEdit();
  };

  const handleUnsavedContinue = () => {
    setUnsavedOpen(false);
    pendingActionRef.current = null;
  };

  const handleUnsavedDiscard = () => {
    setUnsavedOpen(false);
    cancelEdit();
    const runPendingAction = pendingActionRef.current;
    pendingActionRef.current = null;
    runPendingAction?.();
  };

  const handleUnsavedSave = async () => {
    setLeaveActionBusy(true);
    try {
      const ok = await saveEdit();
      if (!ok) return;
      setUnsavedOpen(false);
      const runPendingAction = pendingActionRef.current;
      pendingActionRef.current = null;
      runPendingAction?.();
    } finally {
      setLeaveActionBusy(false);
    }
  };

  const copyValidationError = selected && !isEditing ? getCopyValidationError() : null;

  return (
    <Box className={styles.page}>
      {/* Felles sideramme: samme bredde og marg som de andre sidene. Bakgrunnen går fortsatt kant til kant. */}
      <Box
        sx={{
          ...pageFrameSx,
          // Siden skaleres med --desktop-ui-scale (CSS zoom): kompenser, så rammen blir like bred som på de andre sidene.
          maxWidth: `calc(${PAGE_MAX_WIDTH}px / var(--desktop-ui-scale, 1))`,
          px: {
            xs: "calc(12px / var(--desktop-ui-scale, 1))",
            md: "calc(20px / var(--desktop-ui-scale, 1))",
          },
          py: 0,
          flex: 1,
          minWidth: 0,
          minHeight: 0,
          display: "flex",
          flexDirection: "column",
        }}
      >
      <Collapse in={showGuide} unmountOnExit>
        <Paper className={styles.guidePaper}>
          <Typography variant="h6" className={styles.guideTitle}>
            Slik bruker du Standardtekster
          </Typography>

          <Box component="ul" className={styles.guideList}>
            <li>Søk i listen til venstre og velg en standardtekst. Trykk Enter i søkefeltet for å åpne øverste treff.</li>
            <li>Bruk stjernen for å lagre standardtekster som favoritter.</li>
            <li>Bruk "Søk etter preparat" for å sette inn PREPARAT automatisk. Du kan søke på navn eller varenummer.</li>
            <li>Hvis teksten har egne felt, fyll inn tall, dato, formulering eller klokkeslett før du kopierer. Dato, klokkeslett og formulering velges rett i teksten.</li>
            <li>Klokkeslett velges ved å klikke på det i teksten. Appen foreslår tid og i dag eller i morgen ut fra klokka.</li>
            <li>Velg om produsent og pakningsstørrelse skal tas med i preparatteksten via bryterne under preparatsøket.</li>
            <li>Skal flere standardtekster bli til én melding? Fyll ut hver tekst og trykk «Kombiner». Kopier så AI-prompten og lim den inn i AI-chatten.</li>
            <li>Trykk «Kopier tekst» eller klikk i teksten for å kopiere. Hvis "Tøm etter kopiering" er på, nullstilles feltene automatisk etterpå.</li>
            {isAdmin && (
              <li>
                Som admin kan du opprette, redigere og slette standardtekster, og se hvem som
                opprettet og sist oppdaterte teksten.
              </li>
            )}
          </Box>
        </Paper>
      </Collapse>

      <Box
        ref={gridRef}
        className={styles.grid}
        style={{ ["--sidebar-width" as any]: `${sidebarWidth}px` }}
      >
        <Box className={styles.sidebar}>
          <StandardTekstSidebar
            disabled={lockBeforeEdit}
            isAdmin={canManageStandardTekster}
            creating={creating}
            onCreate={createNewStandardTekst}
            search={search}
            setSearch={setSearch}
            loading={loading}
            filtered={filtered}
            onToggleActive={toggleStandardTekstActive}
            selectedId={selectedId}
            setSelectedId={(id) => {
              if (guardSelect(id)) return;
              setSelectedId(id);
            }}
            searchInputRef={standardTekstSearchInputRef}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onMoveFavorite={moveFavoriteTo}
            recommendedIds={recommendedIds}
            kombinertNummer={kombinertNummer}
            onSelectRecommended={(id) => {
              if (guardSelect(id)) return;
              if (id !== selectedId) keepPreparatsOnNextSelectRef.current = true;
              setSelectedId(id);
            }}
          />
        </Box>
        <Box
          className={styles.sidebarResizeHandle}
          role="separator"
          aria-orientation="vertical"
          aria-label="Juster bredde på sidepanel"
          tabIndex={0}
          onMouseDown={beginResizeSidebar}
          onDoubleClick={resetSidebarWidth}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              setSidebarWidth((w) => clamp(w - 16, SIDEBAR_MIN, SIDEBAR_MAX));
            }
            if (e.key === "ArrowRight") {
              e.preventDefault();
              setSidebarWidth((w) => clamp(w + 16, SIDEBAR_MIN, SIDEBAR_MAX));
            }
            if (e.key === "Home") {
              e.preventDefault();
              setSidebarWidth(SIDEBAR_MIN);
            }
            if (e.key === "End") {
              e.preventDefault();
              setSidebarWidth(SIDEBAR_MAX);
            }
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              resetSidebarWidth();
            }
          }}
        />

        <Box className={styles.main}>
          <Box className={styles.mainSplit}>
            <Box className={styles.mainColumn}>
              <Box className={styles.mainTop}>
                {lockBeforeEdit && (
                  <Box
                    sx={{ position: "absolute", inset: 0, zIndex: 20 }}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                    }}
                  />
                )}

                <Box ref={preparatSectionRef}>
                  <PreparatPanel
                    key={selectedId ?? "none"}
                    preparatRows={preparatRows}
                    clearOnCopy={clearOnCopy}
                    includeManufacturerInText={includeManufacturerInPreparatText}
                    includePackSizeInText={includePackSizeInPreparatText}
                    autoPasteNumericClipboard={autoPasteNumericClipboard}
                    searchResetSignal={selectedId}
                    onClearOnCopyChange={setClearOnCopy}
                    onIncludeManufacturerInTextChange={handleIncludeManufacturerInPreparatTextChange}
                    onIncludePackSizeInTextChange={handleIncludePackSizeInPreparatTextChange}
                    onAutoPasteNumericClipboardChange={setAutoPasteNumericClipboard}
                    inputRef={preparatSearchInputRef}
                    onPickText={(pick) => {
                      const text = typeof pick === "string" ? pick : pick.text;
                      const key = typeof pick === "string" ? pick : pick.key;
                      const rowData = typeof pick === "string" ? undefined : pick.rowData;

                      // Første preparat: fokus går videre til dosering. Fra to preparater tas
                      // dosering-setningen bort, og fokus blir i søkefeltet for neste varenummer.
                      const pickedRealRows = preparatRows.filter((r) => r.picked && !r.freeText);
                      const alreadyHere = pickedRealRows.some(
                        (r) => String(r.pickedKey ?? r.picked) === String(key),
                      );
                      if (!isEditing && !alreadyHere && pickedRealRows.length === 0) {
                        focusDoseringPendingRef.current = true;
                      }

                      addPickedPreparat(text, key, rowData);

                      // PREPARAT-kravet er nå oppfylt – fjern «Velg preparat»-meldingen.
                      if (errorLocal?.startsWith("Velg preparat før")) {
                        setErrorLocal(null);
                      }

                      // Hvis pick har virkestoff (FEST har vanligvis dette), lagre det for VIRKESTOFF-tokenet
                      if (typeof pick !== "string") {
                        const vRaw =
                          (pick as any)?.virkestoff ??
                          (pick as any)?.original?.virkestoff ??
                          (pick as any)?.med?.virkestoff ??
                          (pick as any)?.data?.virkestoff;
                        const v = typeof vRaw === "string" ? vRaw.trim() : "";
                        if (text && v) {
                          setVirkestoffByKey((prev) => ({ ...prev, [String(key)]: v }));

                          if (errorLocal?.startsWith("Velg et preparat med virkestoff")) {
                            setErrorLocal(null);
                          }
                        }

                        const formulering = String((pick as any)?.formulering ?? "").trim();
                        if (formulering && key) {
                          setFormuleringByPreparatKey((prev) => ({
                            ...prev,
                            [String(key)]: formulering,
                          }));
                        }
                        if (formulering && selected && templateHasFormuleringTokens(activeTemplateContent)) {
                          const tokenIndices = getFormuleringTokenIndices(activeTemplateContent);
                          if (tokenIndices.length > 0) {
                            const normalizedKey = String(key ?? "").trim();
                            const pickedCountBefore = (preparatRows as any[]).reduce((count, row) => {
                              const rowKey = String(row?.pickedKey ?? row?.picked ?? "").trim();
                              return rowKey ? count + 1 : count;
                            }, 0);
                            const alreadyPicked = (preparatRows as any[]).some((row) => {
                              const rowKey = String(row?.pickedKey ?? row?.picked ?? "").trim();
                              return rowKey && rowKey === normalizedKey;
                            });
                            const nextPickedCount = alreadyPicked ? pickedCountBefore : pickedCountBefore + 1;
                            const autoEligibleIndices = tokenIndices.filter((idx) => idx === 0 || idx < nextPickedCount);

                            setFormuleringByIndex((prev) => {
                              const next = { ...prev };
                              const firstEmpty = autoEligibleIndices.find((idx) => !(next[idx] ?? "").trim());
                              if (firstEmpty !== undefined) {
                                next[firstEmpty] = formulering;
                                autoFormuleringRef.current[firstEmpty] = formulering;
                              }
                              return next;
                            });

                            if (errorLocal?.startsWith("Fyll inn formulering")) {
                              setErrorLocal(null);
                            }
                          }
                        }
                      }

                      if (isEditing) {
                        setDraftContent((prev) => replaceNextPreparatToken(prev, text));
                      }
                    }}
                    onRemove={(id) => {
                      const numericId = typeof id === "number" ? id : Number(id);

                      // Fjern evt lagret virkestoff knyttet til denne raden før vi fjerner raden
                      const row = (preparatRows as any[]).find((r) => Number(r?.id) === numericId);
                      const pickedKey = String(row?.pickedKey ?? row?.picked ?? "").trim();
                      if (pickedKey) {
                        setVirkestoffByKey((prev) => {
                          const next = { ...prev };
                          delete next[pickedKey];
                          return next;
                        });
                        setFormuleringByPreparatKey((prev) => {
                          const next = { ...prev };
                          delete next[pickedKey];
                          return next;
                        });
                      }

                      removePreparatById(numericId);

                      // Automatisk satt formulering som brukeren ikke har rørt, hører til preparatene
                      // slik de var. Tøm den, så gjenværende preparat bruker sin egen formulering.
                      const autoValues = autoFormuleringRef.current;
                      autoFormuleringRef.current = {};
                      setFormuleringByIndex((prev) => {
                        const next = { ...prev };
                        for (const [idx, value] of Object.entries(autoValues)) {
                          if ((next[Number(idx)] ?? "").trim() === value) next[Number(idx)] = "";
                        }
                        return next;
                      });
                    }}
                  />
                </Box>

              </Box>

              <Box className={styles.mainScroll}>
              {lockBeforeEdit && (
                <Alert severity="warning" sx={{ mb: 1.25, mt: 2 }}>
                  Ny standardtekst kan ikke stå tom. Rediger eller slett før du kan fortsette.
                </Alert>
              )}

              {isEditing && restoredDraftAt !== null && (
                <Alert
                  severity="info"
                  sx={{ mb: 1.25, mt: 2 }}
                  action={
                    <Button color="inherit" size="small" onClick={discardRestoredDraft}>
                      Forkast utkastet
                    </Button>
                  }
                >
                  Gjenopprettet et ulagret utkast fra {formatDraftTime(restoredDraftAt)}.
                </Alert>
              )}
              {isEditing && restoredVersionAt !== null && (
                <Alert severity="info" sx={{ mb: 1.25, mt: 2 }} onClose={() => setRestoredVersionAt(null)}>
                  Du redigerer versjonen fra {formatDraftTime(restoredVersionAt)}. Ingenting er lagret ennå: trykk
                  Lagre for å gjøre den gjeldende, eller Avbryt for å beholde dagens tekst.
                </Alert>
              )}
              {isEditing && remoteChangedWhileEditing && (
                <Alert severity="warning" sx={{ mb: 1.25, mt: 2 }} onClose={() => setRemoteChangedWhileEditing(false)}>
                  Noen andre har lagret denne teksten mens du redigerte. Lagrer du nå, overskrives deres endringer.
                </Alert>
              )}

              <StandardTekstContent
                selected={selected}
                loading={loading}
                isAdmin={canManageStandardTekster}
                isEditing={isEditing}
                draftTitle={draftTitle}
                draftCategory={draftCategory}
                draftContent={draftContent}
                saving={saving || deleting}
                onDraftTitleChange={setDraftTitle}
                onDraftCategoryChange={setDraftCategory}
                onDraftContentChange={setDraftContent}
                onCancel={requestCancelEdit}
                onSave={saveEdit}
                onStartEdit={startEdit}
                onOpenHistory={
                  canManageStandardTekster && selected && !isLocalNewStandardtekstId(selected.id)
                    ? () => setHistoryOpen(true)
                    : undefined
                }
                onDelete={requestDelete}
                deleting={deleting}
                onCopy={copyBodyToClipboard}
                previewNode={renderContentWithPreparatHighlight(
                  previewContent || "(Tom tekst)",
                  tekstPreparater.map((p) => p.text),
                  {
                    enableSecondaryHighlight: templateUsesPreparat1(activeTemplateContent),
                    tallValues: (() => {
                      const indices = getTallTokenIndices(activeTemplateContent);
                      const arr: string[] = [];
                      for (const i of indices) {
                        arr[i] = (tallByIndex[i] ?? "").trim();
                      }
                      return arr;
                    })(),
                    klokkeslettDagValue: templateHasKlokkeslettDagToken(activeTemplateContent)
                      ? formatClockTallValue(clockTime, clockDay)
                      : "",
                    clock: {
                      time: clockTime,
                      day: clockDay,
                      times: CLOCK_TALL_OPTIONS,
                      phraseValue: DURING_DAY_VALUE,
                      onPickTime: handleClockTimePick,
                      onPickDay: handleClockDayPick,
                    },
                    datoValue: effectiveDato,
                    datoMndValue: formattedDatoMnd,
                    datoIso: normalizedDato
                      ? `${normalizedDato.slice(4, 8)}-${normalizedDato.slice(2, 4)}-${normalizedDato.slice(0, 2)}`
                      : "",
                    datoMndIso: normalizedDatoMnd
                      ? `${normalizedDatoMnd.slice(2, 6)}-${normalizedDatoMnd.slice(0, 2)}`
                      : "",
                    onDatoPick: handleDatoPicker,
                    onDatoMndPick: handleMonthPicker,
                    virkestoffValue: resolvedVirkestoff,
                    formuleringValues: (() => {
                      const indices = getFormuleringTokenIndices(activeTemplateContent);
                      const arr: string[] = [];
                      for (const i of indices) {
                        arr[i] = resolveFormuleringTokenValue(i, activeTemplateContent);
                      }
                      return arr;
                    })(),
                    // Fra den effektive malen: renderen teller ikke forekomster inne i
                    // bortvalgte setninger, så verdiene må telles på samme grunnlag.
                    formuleringInputValues: formuleringByIndex,
                    formuleringOptions: formuleringSuggestions,
                    onFormuleringChange: (idx, value) => {
                      setFormuleringByIndex((prev) => ({ ...prev, [idx]: value }));
                      if (errorLocal?.startsWith("Fyll inn formulering")) {
                        setErrorLocal(null);
                      }
                    },
                    formuleringOccurrenceValues: buildUnnumberedFormuleringOccurrenceValues(
                      effectiveTemplateContent,
                    ),
                    doseringValues: (() => {
                      const indices = getDoseringTokenIndices(activeTemplateContent);
                      const arr: string[] = [];
                      for (const i of indices) {
                        arr[i] = doseringByIndex[i] ?? "";
                      }
                      return arr;
                    })(),
                    onDoseringChange: (idx, value) => {
                      setDoseringByIndex((prev) => ({ ...prev, [idx]: value }));
                      if (errorLocal?.startsWith("Fyll inn dosering før du kopierer teksten")) {
                        setErrorLocal(null);
                      }
                    },
                    fritekstValues: (() => {
                      const indices = getFritekstTokenIndices(activeTemplateContent);
                      const arr: string[] = [];
                      for (const i of indices) {
                        arr[i] = fritekstByIndex[i] ?? "";
                      }
                      return arr;
                    })(),
                    onFritekstChange: (idx, value) => {
                      // Ingen filtrering av verdien – i motsetning til onTallChange,
                      // som fjerner alt annet enn siffer.
                      setFritekstByIndex((prev) => ({ ...prev, [idx]: value }));
                      if (errorLocal?.startsWith("Fyll inn fritekstfeltet før du kopierer teksten")) {
                        setErrorLocal(null);
                      }
                    },
                    onTallChange: (idx, value) => {
                      const nextValue = value.replace(/[^\d.,]/g, "");
                      setTallByIndex((prev) => ({ ...prev, [idx]: nextValue }));
                      if (
                        errorLocal?.startsWith("Fyll inn feltet før du kopierer teksten") ||
                        errorLocal?.startsWith("Tallfelt må inneholde kun tall")
                      ) {
                        setErrorLocal(null);
                      }
                    },
                    altSelections: (() => {
                      const count = getAltGroupCount(activeTemplateContent);
                      return Array.from({ length: count }, (_, i) => altByIndex[i] ?? null);
                    })(),
                    onAltSelect: (occurrenceIdx, segmentIdx) => {
                      setAltByIndex((prev) => ({ ...prev, [occurrenceIdx]: segmentIdx }));
                      if (errorLocal?.startsWith("Velg alternativ før du kopierer teksten")) {
                        setErrorLocal(null);
                      }
                    },
                    optionalRemoved: (() => {
                      const count = getOptionalGroupCount(activeTemplateContent);
                      return Array.from({ length: count }, (_, i) => Boolean(effectiveOptionalRemoved[i]));
                    })(),
                    // Rett preparatnavnet rett i teksten, eller skriv fritekst før noe er valgt.
                    // Varenummeret på en valgt rad beholdes.
                    onPickedPreparatChange: (pickedIndex, value) => {
                      const rowIds = tekstPreparater[pickedIndex]?.rowIds ?? [];
                      if (rowIds.length > 1) {
                        const navn = value.trim();
                        const erStandard = !navn || navn.toLowerCase() === INKONTINENSUTSTYR;
                        setGruppenavn(rowIds, erStandard ? null : value);
                        return;
                      }
                      const row = preparatRows.find((r) => r.id === rowIds[0]);
                      if (row) {
                        if (value.trim()) setPickedForRow(row.id, value);
                        else if (row.freeText) removePreparatById(row.id);
                        return;
                      }
                      if (value.trim()) addFreeTextPreparat(value);
                    },
                    onOptionalToggle: (occurrenceIdx) => {
                      setOptionalRemovedByIndex((prev) => ({
                        ...prev,
                        [occurrenceIdx]: !effectiveOptionalRemoved[occurrenceIdx],
                      }));
                    },
                  },
                )}
                editorTools={
                  canManageStandardTekster ? (
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFollowUpsOpen(true);
                      }}
                    >
                      Oppfølgingstekster
                    </Button>
                  ) : null
                }
                categoryOptions={categoryOptions}
                belowContent={
                  canManageStandardTekster && selected && !lockBeforeEdit ? (
                    <ProductLinksPanel
                      links={productLinksById[selected.id] ?? []}
                      picked={pickedProducts}
                      onLink={(product) =>
                        saveProductLinks(selected.id, [
                          ...(productLinksById[selected.id] ?? []).filter((l) => l.key !== product.key),
                          product,
                        ])
                      }
                      onUnlink={(link) =>
                        saveProductLinks(
                          selected.id,
                          (productLinksById[selected.id] ?? []).filter((l) => l.key !== link.key),
                        )
                      }
                    />
                  ) : null
                }
              />
              </Box>

              {!isEditing && (
                <KombinerListe
                  tekster={kombinerte}
                  redigererId={redigererId}
                  onAapne={aapneKombinert}
                  onFlyttOpp={flyttKombinertOpp}
                  onFjern={(id) => setKombinerte((prev) => prev.filter((k) => k.id !== id))}
                  onTom={() => setKombinerte([])}
                  onKopiert={() => {
                    // Teller som at hver av tekstene er brukt, som når de kopieres én og én.
                    for (const id of new Set(kombinerte.map((k) => k.tekstId))) {
                      logUsage("standardtekst_copy", { standardtekstId: id });
                    }
                  }}
                />
              )}

              {!isEditing && (
                <Box component="footer" className={styles.actionBar}>
                  <Box className={styles.actionButtons}>
                    {selected && (
                      <Typography
                        role="status"
                        variant="caption"
                        className={copyValidationError ? styles.statusMissing : styles.statusReady}
                      >
                        {copyValidationError ?? "Klar til kopiering"}
                      </Typography>
                    )}
                    <Button
                      variant="outlined"
                      color="inherit"
                      className={styles.clearButton}
                      onClick={handleClearAll}
                      title="Tøm preparater og felt (Escape)"
                    >
                      Tøm
                    </Button>
                    <Button
                      variant="outlined"
                      className={styles.kombinerButton}
                      disabled={!selected || lockBeforeEdit}
                      startIcon={redigererId === null ? <AddIcon /> : <CheckIcon />}
                      onClick={leggTilKombinert}
                      title={
                        redigererId === null
                          ? "Legg teksten i en liste, og lag én melding av flere tekster"
                          : "Lagre endringene i listen"
                      }
                    >
                      {redigererId === null ? "Kombiner" : "Lagre i listen"}
                    </Button>
                    <Button
                      variant="contained"
                      className={styles.copyButton}
                      disabled={!selected || lockBeforeEdit}
                      onClick={() => {
                        // En gammel tekstmarkering skal ikke stoppe knappen.
                        window.getSelection()?.removeAllRanges();
                        void copyBodyToClipboard();
                      }}
                    >
                      Kopier tekst
                    </Button>
                  </Box>
                </Box>
              )}
            </Box>

            {!isEditing && (
              <FollowUpPanel
                origin={
                  followUpOrigin
                    ? { title: followUpOrigin.title, followUps: followUpOrigin.followUps ?? [] }
                    : null
                }
                followUps={selected?.followUps ?? []}
                replies={replyTexts}
                kombinertNummer={kombinertNummer}
                favorites={favorites}
                onToggleFavorite={toggleFavorite}
                selectedId={selected?.id ?? null}
                onOpen={openFollowUp}
                onBack={() => followUpOrigin && openFollowUp(followUpOrigin.id)}
              />
            )}
          </Box>
        </Box>
      </Box>

      <Box className={styles.pageFooter}>
        {isAdmin && (
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <PinkSwitch
                checked={adminViewEnabled}
                onChange={(e) => setAdminViewEnabled(e.target.checked)}
              />
            }
            label={
              <Typography variant="caption" color="text.secondary">
                {adminViewEnabled ? "Admin view" : "User view"}
              </Typography>
            }
          />
        )}

        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ display: "flex", alignItems: "center" }}
        >
          <span className={styles.preparatHintKeys}>
            <span className={styles.preparatHintKeyLabel}>Søk preparat:</span> Ctrl + S ·{" "}
            <span className={styles.preparatHintKeyLabel}>Tøm:</span> Escape
          </span>
        </Typography>

        <Button
          variant="text"
          size="small"
          onClick={() => setShowGuide((v) => !v)}
          className={styles.headerLinkButton}
        >
          {showGuide ? "Skjul bruksanvisning" : "Vis bruksanvisning"}
        </Button>
      </Box>
      <Dialog open={followUpsOpen} onClose={() => setFollowUpsOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Oppfølgingstekster</DialogTitle>
        <DialogContent>{followUpsEditor}</DialogContent>
        <DialogActions>
          <Button onClick={() => setFollowUpsOpen(false)}>Lukk</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={deleteOpen} onClose={closeDelete}>
        <DialogTitle>Slett standardtekst?</DialogTitle>
        <DialogContent>Dette kan ikke angres.</DialogContent>
        <DialogActions>
          <Button onClick={closeDelete} disabled={deleting}>
            Avbryt
          </Button>
          <Button onClick={confirmDelete} color="error" variant="contained" disabled={deleting}>
            {deleting ? "Sletter..." : "Slett"}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={leaveConfirmOpen} onClose={handleContinueWriting}>
        <DialogTitle>Du har en ulagret standardtekst</DialogTitle>
        <DialogContent>
          Den nye standardteksten er ikke lagret ennå. Lagre den, fortsett å skrive, eller{" "}
          {isLocalNewStandardtekstId(selected?.id) ? "forkast" : "slett"} den før du forlater siden.
        </DialogContent>
        <DialogActions>
          <Button onClick={handleContinueWriting} disabled={leaveActionBusy}>
            Fortsett å skrive
          </Button>
          <Button onClick={handleDeleteAndLeave} color="error" disabled={leaveActionBusy}>
            {isLocalNewStandardtekstId(selected?.id) ? "Forkast" : leaveActionBusy ? "Sletter..." : "Slett"}
          </Button>
          <Button
            onClick={handleSaveAndLeave}
            variant="contained"
            disabled={leaveActionBusy || !draftContent.trim()}
          >
            {leaveActionBusy ? "Lagrer..." : "Lagre"}
          </Button>
        </DialogActions>
      </Dialog>
      <StandardTekstHistoryDialog
        open={historyOpen}
        current={selected}
        onClose={() => setHistoryOpen(false)}
        onRestore={restoreVersion}
      />
      <Dialog open={unsavedOpen} onClose={handleUnsavedContinue}>
        <DialogTitle>Du har ulagrede endringer</DialogTitle>
        <DialogContent>
          Endringene i «{selected?.title}» er ikke lagret. Lagre dem, forkast dem, eller fortsett å redigere.
        </DialogContent>
        <DialogActions>
          <Button onClick={handleUnsavedContinue} disabled={leaveActionBusy}>
            Fortsett å redigere
          </Button>
          <Button onClick={handleUnsavedDiscard} color="error" disabled={leaveActionBusy}>
            Forkast endringer
          </Button>
          <Button
            onClick={handleUnsavedSave}
            variant="contained"
            disabled={leaveActionBusy || !draftContent.trim()}
          >
            {leaveActionBusy ? "Lagrer..." : "Lagre"}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={copied}
        autoHideDuration={800}
        onClose={() => setCopied(false)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        disableWindowBlurListener
      >
        <Alert
          onClose={() => setCopied(false)}
          severity="success"
          variant="filled"
          icon={<CheckCircleIcon fontSize="inherit" />}
          sx={{
            borderRadius: 999,
            px: 2,
            py: 0.75,
            alignItems: "center",
            boxShadow: (theme) =>
              theme.palette.mode === "dark"
                ? "0 14px 34px rgba(2,6,18,0.56)"
                : "0 10px 30px rgba(0,0,0,0.18)",
          }}
        >
          Standardtekst kopiert
        </Alert>
      </Snackbar>

      {/* Feil vises som boble nederst til høyre. Valideringsmeldinger (errorLocal)
          auto-forsvinner; en datalastfeil (error) blir stående til den lukkes. */}
      <Snackbar
        open={Boolean(errorToShow)}
        autoHideDuration={errorLocal ? 1600 : null}
        onClose={(_e, reason) => {
          if (reason === "clickaway") return;
          setErrorLocal(null);
        }}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        disableWindowBlurListener
      >
        <Alert
          onClose={() => setErrorLocal(null)}
          severity="error"
          variant="filled"
          icon={<ErrorOutlineIcon fontSize="inherit" />}
          sx={{
            borderRadius: 3,
            px: 2,
            py: 0.75,
            alignItems: "center",
            maxWidth: 360,
            boxShadow: (theme) =>
              theme.palette.mode === "dark"
                ? "0 14px 34px rgba(2,6,18,0.56)"
                : "0 10px 30px rgba(0,0,0,0.18)",
          }}
        >
          {errorToShow}
        </Alert>
      </Snackbar>
      </Box>
    </Box>
  );
}
