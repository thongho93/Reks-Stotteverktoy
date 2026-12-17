import * as React from "react";
import { createTheme, useTheme, ThemeProvider, alpha, type Theme } from "@mui/material/styles";
import { AccentSelection } from "../../../styles/AccentSelection";
import { useLocation } from "react-router-dom";
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Stack,
  Typography,
  LinearProgress,
  Tooltip,
  Snackbar,
} from "@mui/material";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import ContentPasteRoundedIcon from "@mui/icons-material/ContentPasteRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";

import {
  CreateStandardtekstDialog,
  EditStandardtekstDialog,
} from "../components/CreateStandardtekstDialog";
import { useInteractions } from "../services/useInteractions";
import { useStandardtekster } from "../hooks/useStandardtekster";
import { loadMedicationItems, type Med } from "../../fest/components/MedicationSearch";
import { useVnrAutoPaste } from "../../../shared/hooks/useVnrAutoPaste";
import { useAutoVnrPreference } from "../../../shared/hooks/useAutoVnrPreference";
import {
  matchInteractionsBySelectedTerms,
  normalizeText,
  type InteractionEntity,
  type MatchResult,
} from "../../fest/mappers/interactionsToIndex";
import { resolveSearchInput } from "../utils/resolveSearchInput";
import { lookupBrand } from "../utils/brandLookup";
import { pageFrameSx } from "../../../app/pageLayout";
import InteractionSearchField from "../components/InteractionSearchField";
import InteractionDetails from "../components/InteractionDetails";
import StandardtekstSearch from "../components/StandardtekstSearch";
import { generateKundetekst } from "../services/claudeService";
import { logItem } from "../../../shared/services/usage";

import {
  isAvoidRelevance,
  RelevanceIcon,
  relevanceKind,
} from "../utils/relevance";
import { normalizeStandardtekstTitle, type StandardtekstDoc } from "../utils/standardtekster";

import { removeCompanyName, replaceFirstName } from "../../standardtekster/utils/content";
import { useAuthUser } from "../../../app/auth/useAuthUser";

const HISTORY_KEY_PREFIX = "interaksjoner_history_v1";
const HISTORY_LAST_UID_KEY = "interaksjoner_last_uid_v1";

const PREPARAT_SUFFIX_RE = /\s*\(preparatnavn\)\s*$/i;

function cleanMatchTerm(value: string): string {
  return String(value ?? "")
    .replace(PREPARAT_SUFFIX_RE, "")
    .trim();
}

// Ord som ikke er virkestoffnavn og ikke skal telle/merkes.
const SUBSTANCE_STOPWORDS = new Set([
  "og", "med", "mot", "eller", "samt", "pluss", "for", "ved",
]);

// Normaliserer et virkestoffnavn til en språk-uavhengig form, slik at engelsk/
// latinsk og norsk skrivemåte gjenkjennes som det samme. Konservative, høy-
// sikkerhets-regler (bryter f.eks. ikke "paracetamol"):
//   ph → f   (phenidat → fenidat)
//   th → t   (methyl → metyl)
//   -ine → -in, -ate → -at, -ide → -id  (suffikser: codeine→kodein-mønster)
// Eksempel: "metylphenidate" og "metylfenidat" gir begge "metylfenidat".
function normalizeSubstanceName(word: string): string {
  let s = word.toLowerCase().replace(/[^a-zøæå]/g, "");
  s = s.replace(/th/g, "t").replace(/ph/g, "f");
  if (s.endsWith("ine")) s = `${s.slice(0, -3)}in`;
  else if (s.endsWith("ate")) s = `${s.slice(0, -3)}at`;
  else if (s.endsWith("ide")) s = `${s.slice(0, -3)}id`;
  return s;
}

// Del en tekst i ord (unicode-bokstaver). Beholder kun ord som kan være
// virkestoff-/gruppenavn (≥ 4 tegn, ikke stoppord).
function substanceWords(value: string): string[] {
  return (cleanMatchTerm(value).match(/\p{L}+/gu) ?? []).filter(
    (w) => w.length >= 4 && !SUBSTANCE_STOPWORDS.has(w.toLowerCase()),
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}


function renderHighlightedText(label: string, matchedTerms: string[]): React.ReactNode {
  const terms = Array.from(
    new Set(
      matchedTerms
        .map((t) => cleanMatchTerm(t))
        .map((t) => t.trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)
    )
  );
  if (terms.length === 0) return label;

  const pattern = new RegExp(`(${terms.map((t) => escapeRegExp(t)).join("|")})`, "ig");
  const parts = label.split(pattern);
  if (parts.length <= 1) return label;

  return (
    <Box component="span">
      {parts.map((part, idx) => {
        const isHit = terms.some((t) => t.toLowerCase() === part.toLowerCase());
        if (!isHit) return <React.Fragment key={idx}>{part}</React.Fragment>;
        return (
          <Box
            key={idx}
            component="span"
            sx={{
              bgcolor: (t) => t.palette.mode === "dark" ? "rgba(255,255,255,0.14)" : "rgba(160,58,56,0.12)",
              color: (t) => t.palette.mode === "dark" ? "#FFFFFF" : "#6B2020",
              borderRadius: 0.75,
              px: 0.4,
              fontWeight: 800,
            }}
          >
            {part}
          </Box>
        );
      })}
    </Box>
  );
}

type HistoryItem = {
  id: string;
  title: string;
  subtitle?: string;
  interactionIndex: number;
  selected: InteractionEntity[];
  createdAt: number;
};

// Statistikk: kombinasjonen av legemidler/virkestoffer brukeren sjekker. Bare navn fra
// interaksjonskatalogen, aldri tekst brukeren har skrevet selv.
function selectionItem(selected: InteractionEntity[]) {
  const sorted = [...selected].sort((a, b) => a.key.localeCompare(b.key));
  return {
    id: sorted.map((s) => s.atc || s.key).join("+"),
    label: sorted.map((s) => s.label).join(" + "),
  };
}

export default function InteraksjonerPage() {
  const RED = "#FF5E5B";
  const baseTheme = useTheme();
  const redTheme = React.useMemo(
    () =>
      createTheme(baseTheme, {
        palette: {
          primary: baseTheme.palette.augmentColor({ color: { main: RED } }),
          // Mørk modus: én varm, nøytral palett for hele siden (temaets blålige flater passet ikke med de røde
          // aksentene). Kontrast mot flatene er målt: tekst ≥ 14:1, sekundærtekst ≈ 10:1, aksent ≈ 9:1 (WCAG AA = 4,5:1).
          ...(baseTheme.palette.mode === "dark"
            ? {
                background: { default: "#141112", paper: "#1C1819" },
                text: { primary: "#F4EEEE", secondary: "#CDC2C3", disabled: "#A8999A" },
                divider: "rgba(244,171,169,0.18)",
              }
            : {}),
        },
      }),
    [baseTheme],
  );

  const { index, loading, error, reload } = useInteractions();
  const location = useLocation();
  const searchInputRef = React.useRef<HTMLInputElement | null>(null);
  const getEntityId = React.useCallback(
    (entity: InteractionEntity) => entity.id ?? (entity.atc ? `atc:${entity.atc}` : `name:${entity.key}`),
    []
  );


  const { user, isAdmin, isOwner } = useAuthUser();
  const lastKnownUidRef = React.useRef<string | null>(null);
  const [historyReadyKey, setHistoryReadyKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!user?.uid) return;
    lastKnownUidRef.current = user.uid;
    try {
      window.sessionStorage.setItem(HISTORY_LAST_UID_KEY, user.uid);
    } catch {
      // ignore
    }
  }, [user?.uid]);

  const firstName = (user?.firstName ?? null) as string | null;

  const historyKey = React.useMemo(() => {
    let persistedUid: string | null = null;
    try {
      persistedUid = window.sessionStorage.getItem(HISTORY_LAST_UID_KEY);
    } catch {
      // ignore
    }
    const uid = user?.uid ?? lastKnownUidRef.current ?? persistedUid;
    return uid ? `${HISTORY_KEY_PREFIX}:${uid}` : `${HISTORY_KEY_PREFIX}:anon`;
  }, [user?.uid]);

  const [selected, setSelected] = React.useState<InteractionEntity[]>([]);
  const [inputValue, setInputValue] = React.useState("");
  const [pendingActiveInteractionIndex, setPendingActiveInteractionIndex] = React.useState<number | null>(null);

  // Auto vnr: paste/type a varenummer and resolve it to the matching substance/ATC.
  const [isSearchFocused, setIsSearchFocused] = React.useState(false);
  const [autoPasteVnr, setAutoPasteVnr] = useAutoVnrPreference("interaksjoner");

  // vnr (farmaloggNumber) → ATC, sourced from PIM/FEST medication items.
  const [medItems, setMedItems] = React.useState<Med[]>([]);
  const [medsReady, setMedsReady] = React.useState(false);
  React.useEffect(() => {
    let alive = true;
    loadMedicationItems()
      .then((items) => {
        if (alive) setMedItems(items);
      })
      .catch(() => {
        /* vnr-oppslag er valgfritt; ignorer lastefeil */
      })
      .finally(() => {
        if (alive) setMedsReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const vnrToAtc = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const m of medItems) {
      if (!m.farmaloggNumber || !m.atc) continue;
      const norm = String(m.farmaloggNumber).trim().replace(/^0+/, "") || "0";
      if (!map.has(norm)) map.set(norm, m.atc);
    }
    return map;
  }, [medItems]);

  // Resolve a varenummer to the matching (non-product) entity in the index, or null.
  const resolveVnrEntity = React.useCallback(
    (digits: string): InteractionEntity | null => {
      const norm = digits.replace(/^0+/, "") || "0";
      const atc = vnrToAtc.get(norm);
      if (!atc) return null;
      const up = atc.toUpperCase();
      const match = (index?.entities ?? []).find(
        (e) => e.kind !== "product" && (e.atc ?? "").toUpperCase() === up,
      );
      return match ?? null;
    },
    [vnrToAtc, index],
  );

  // Pre-fill search when navigated from the global command palette
  React.useEffect(() => {
    const state = location.state as {
      searchQuery?: string;
      selectedEntities?: InteractionEntity[];
      activeInteractionIndex?: number;
    } | null;
    if (!state) return;

    if (Array.isArray(state.selectedEntities) && state.selectedEntities.length > 0) {
      setSelected(state.selectedEntities);
      if (typeof state.activeInteractionIndex === "number") {
        setPendingActiveInteractionIndex(state.activeInteractionIndex);
      } else {
        setPendingActiveInteractionIndex(null);
      }
      setInputValue("");
      return;
    }

    if (state.searchQuery) {
      setInputValue(state.searchQuery);
      setTimeout(() => searchInputRef.current?.focus(), 100);
    }
  }, [location.state]);
  const [results, setResults] = React.useState<MatchResult[]>([]);
  const [activeResult, setActiveResult] = React.useState<number>(0);
  const [activeLinkedStdId, setActiveLinkedStdId] = React.useState<string | null>(null);
  const [createOpen, setCreateOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);

  const [history, setHistory] = React.useState<HistoryItem[]>([]);
  const lastAutoHistoryKeyRef = React.useRef<string | null>(null);

  const [copySnackOpen, setCopySnackOpen] = React.useState(false);
  const [copySnackMsg, setCopySnackMsg] = React.useState<string>("Tekst kopiert");
  const [standardtekstFilter, setStandardtekstFilter] = React.useState("");

  // AI-generert kundetekst
  const [aiText, setAiText] = React.useState("");
  const [aiLoading, setAiLoading] = React.useState(false);
  const [aiError, setAiError] = React.useState<string | null>(null);
  const [aiLatencyMs, setAiLatencyMs] = React.useState<number | null>(null);

  const { standardtekster, reload: reloadStandardtekster } = useStandardtekster();

  const [searchNotice, setSearchNotice] = React.useState<string | null>(null);
  // Tekst som kom inn før interaksjonsdata/varenummer-oppslag var lastet (f.eks. auto-lim
  // rett etter sidelast) – tolkes så snart alt er klart.
  const pendingTextsRef = React.useRef<Array<{ text: string; ambient: boolean }>>([]);

  // Ett felt for alt: tolker innlimt/skrevet tekst (varenummer, navn, ATC, lister, FEST-linjer).
  const addFromText = React.useCallback(
    (text: string, opts?: { ambient?: boolean }) => {
      const ambient = Boolean(opts?.ambient);
      if (!index || !medsReady) {
        pendingTextsRef.current.push({ text, ambient });
        return;
      }

      const { entities, unmatched } = resolveSearchInput(text, index, resolveVnrEntity, {
        // Ambient (utklippstavle) skal aldri gjette: kun eksakte treff.
        allowPrefix: !ambient,
      });

      // Auto-lim inn skal bare reagere når HELE utklippstavlen er navn, virkestoff, ATC eller
      // varenummer. Alt annet (f.eks. en kundetekst man nettopp har kopiert) ignoreres helt.
      if (ambient && unmatched.length > 0) return;

      if (entities.length > 0) {
        setSelected((prev) => {
          // Flere treff fra én innliming (f.eks. en hel FEST-linje) er et nytt søk;
          // ett enkelt treff legges til i det som allerede er valgt.
          const base = entities.length >= 2 ? [] : prev;
          const seen = new Set(base.map(getEntityId));
          return [...base, ...entities.filter((e) => !seen.has(getEntityId(e)))];
        });
        setInputValue("");
        setActiveLinkedStdId(null);
        setSearchNotice(unmatched.length > 0 ? `Fant ikke: ${unmatched.join(", ")}` : null);
        return;
      }

      if (ambient) return;

      // Ingenting å tolke: la teksten bli stående i feltet, så forslagene hjelper videre.
      const shown = text.trim().replace(/\s+/g, " ");
      setInputValue(shown.slice(0, 80));
      setSearchNotice(
        `Fant ikke «${shown.length > 40 ? `${shown.slice(0, 40)}…` : shown}». Velg blant forslagene, eller prøv virkestoff, ATC-kode eller varenummer.`,
      );
    },
    [index, medsReady, resolveVnrEntity, getEntityId],
  );

  React.useEffect(() => {
    if (!index || !medsReady || pendingTextsRef.current.length === 0) return;
    const queued = pendingTextsRef.current;
    pendingTextsRef.current = [];
    for (const q of queued) addFromText(q.text, { ambient: q.ambient });
  }, [index, medsReady, addFromText]);

  // Innliming i søkefeltet: tolk umiddelbart når teksten kjennes igjen. Ellers (f.eks. en
  // delvis skrevet «escit») skrives den inn som vanlig, slik at forslagene vises.
  const handleFieldPaste = React.useCallback(
    (text: string): boolean => {
      if (!index || !medsReady) {
        addFromText(text);
        return true;
      }
      const { entities } = resolveSearchInput(text, index, resolveVnrEntity);
      if (entities.length === 0) return false;
      addFromText(text);
      return true;
    },
    [index, medsReady, resolveVnrEntity, addFromText],
  );

  useVnrAutoPaste({
    enabled: autoPasteVnr,
    isFocused: isSearchFocused,
    onVnr: (text) => addFromText(text, { ambient: true }),
    // En FEST-linje eller en liste med navn er kort; lengre tekster er aldri aktuelle.
    extract: (text) => {
      const t = text.trim();
      return t && t.length <= 400 ? t : "";
    },
  });


  const activeCtx = React.useMemo(() => {
    if (!index || results.length === 0) return null;
    const r = results[Math.min(activeResult, results.length - 1)];
    const it = index.interactions[r.interactionIndex];

    const interactionId = it?.interaksjonId ?? null;

    const groups = (r.matchedGroups ?? []).slice(0, 2);
    const names = groups
      .map((gi) => {
        const g = it.substansgrupper?.[gi];
        return g?.navn || g?.substanser?.[0]?.substans || "";
      })
      .filter(Boolean);

    const prefillTitle = names.length === 2 ? `${names[0]} × ${names[1]}` : "Interaksjon";

    return { r, it, interactionId, prefillTitle };
  }, [index, results, activeResult]);

  const labelByTerm = React.useMemo(() => {
    // Map both name-key and ATC to a nice display label (for "søkeinput ...")
    const map = new Map<string, string>();
    for (const s of selected) {
      map.set(s.key, s.label);
      if (s.atc) map.set(s.atc, `${s.label}`);
    }
    return map;
  }, [selected]);

  const handleReset = React.useCallback(() => {
    setSelected([]);
    setResults([]);
    setActiveResult(0);
    setInputValue("");
    setSearchNotice(null);
    setActiveLinkedStdId(null);
    setCreateOpen(false);
    setEditOpen(false);
  }, []);

  // Hotkey: Escape => reset search
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Don't interfere while dialogs are open
      if (createOpen || editOpen) return;

      e.preventDefault();
      handleReset();

      // Refocus search for fast re-entry
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
      });
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleReset, createOpen, editOpen]);
  React.useEffect(() => {
    setHistoryReadyKey(null);
    try {
      const raw = window.localStorage.getItem(historyKey);
      if (!raw) {
        setHistory([]);
        setHistoryReadyKey(historyKey);
        return;
      }
      const parsed = JSON.parse(raw) as HistoryItem[];
      if (!Array.isArray(parsed)) {
        setHistory([]);
        setHistoryReadyKey(historyKey);
        return;
      }
      setHistory(parsed.slice(0, 5));
      setHistoryReadyKey(historyKey);
    } catch {
      setHistory([]);
      setHistoryReadyKey(historyKey);
    }
  }, [historyKey]);

  React.useEffect(() => {
    if (historyReadyKey !== historyKey) return;
    try {
      window.localStorage.setItem(historyKey, JSON.stringify(history.slice(0, 5)));
    } catch {
      // ignore
    }
  }, [history, historyKey, historyReadyKey]);

  const getMatchTitle = React.useCallback(
    (r: MatchResult, selectedForTitle: InteractionEntity[]) => {
      if (!index) return "Interaksjon";
      const it = index.interactions[r.interactionIndex];
      const gA = it.substansgrupper?.[r.matchedGroups?.[0]];
      const gB = it.substansgrupper?.[r.matchedGroups?.[1]];
      const labelBySelectedTerm = new Map<string, string>();
      for (const s of selectedForTitle) {
        const cleanedLabel = s.label.replace(/\s*\(preparatnavn\)\s*$/i, "").trim();
        if (s.key) labelBySelectedTerm.set(s.key, cleanedLabel);
        if (s.atc) labelBySelectedTerm.set(s.atc, cleanedLabel);
      }

      const nameFromGroup = (g?: any) => {
        if (!g) return "";
        if (g.navn) return g.navn;
        return g.substanser?.[0]?.substans || "";
      };

      const selectedLabelForGroup = (groupIndex: number): string => {
        const terms = r.groupToSelectedTerms[groupIndex] ?? [];
        for (const t of terms) {
          const lbl = labelBySelectedTerm.get(t);
          if (lbl) return lbl;
        }
        return "";
      };

      const a = selectedLabelForGroup(r.matchedGroups?.[0]) || nameFromGroup(gA);
      const b = selectedLabelForGroup(r.matchedGroups?.[1]) || nameFromGroup(gB);
      return [a, b].filter(Boolean).join(" × ") || "Interaksjon";
    },
    [index]
  );

  const pushHistory = React.useCallback(
    (r: MatchResult) => {
      if (!index) return;
      const it = index.interactions[r.interactionIndex];
      const title = getMatchTitle(r, selected);

      const item: HistoryItem = {
        id: `${it.interaksjonId ?? r.interactionIndex}:${Date.now()}`,
        title,
        subtitle: it.kliniskKonsekvens ?? undefined,
        interactionIndex: r.interactionIndex,
        selected: selected,
        createdAt: Date.now(),
      };

      setHistory((prev) => {
        const withoutDup = prev.filter((x) => x.interactionIndex !== item.interactionIndex);
        return [item, ...withoutDup].slice(0, 5);
      });
    },
    [index, getMatchTitle, selected]
  );

  // Auto-lagre til historikk når det kun finnes 1 treff.
  // Når det finnes flere treff, krever vi at bruker klikker på et spesifikt treff.
  React.useEffect(() => {
    if (!index) return;
    if (selected.length < 2) {
      lastAutoHistoryKeyRef.current = null;
      return;
    }

    if (results.length !== 1) {
      lastAutoHistoryKeyRef.current = null;
      return;
    }

    const r = results[0];
    const selKey = selected
      .map((s) => (s.atc ? `atc:${s.atc}` : `name:${s.key}`))
      .sort()
      .join("|");
    const key = `${r.interactionIndex}::${selKey}`;

    if (lastAutoHistoryKeyRef.current === key) return;
    lastAutoHistoryKeyRef.current = key;

    pushHistory(r);
  }, [index, results, selected, pushHistory]);

  // Satt når en standardtekst åpnes fra tekstsøket: velg riktig interaksjon og tekst når resultatene er klare.
  const pendingOpenRef = React.useRef<{ interactionId: string; standardtekstId: string } | null>(null);

  const handleSearch = React.useCallback(() => {
    if (!index) return;
    const terms = selected.flatMap((s) => (s.atc ? [s.key, s.atc] : [s.key]));

    const allMatches = matchInteractionsBySelectedTerms(index, terms);
    const matches = allMatches.filter((m) => {
      const it = index.interactions[m.interactionIndex];
      return isAvoidRelevance(it.relevansV, it.relevansDn);
    });

    setResults(matches);
    const pendingOpen = pendingOpenRef.current;
    pendingOpenRef.current = null;
    const pendingIdx = pendingOpen
      ? matches.findIndex((m) => index.interactions[m.interactionIndex]?.interaksjonId === pendingOpen.interactionId)
      : -1;
    setActiveResult(pendingIdx >= 0 ? pendingIdx : 0);
    setActiveLinkedStdId(pendingIdx >= 0 && pendingOpen ? pendingOpen.standardtekstId : null);

    if (selected.length > 0) {
      const item = selectionItem(selected);
      void logItem("interaksjoner", "view", item.id, item.label);
    }
  }, [index, selected]);


  const interactionIndexById = React.useMemo(() => {
    const map = new Map<string, number>();
    index?.interactions.forEach((it, i) => {
      if (it.interaksjonId) map.set(it.interaksjonId, i);
    });
    return map;
  }, [index]);

  const firstLinkedInteraction = React.useCallback(
    (doc: StandardtekstDoc) => {
      if (!index) return null;
      for (const id of doc.interactionIds ?? []) {
        const i = interactionIndexById.get(id);
        if (i !== undefined) return { id, it: index.interactions[i] };
      }
      return null;
    },
    [index, interactionIndexById],
  );

  const pairLabelForStandardtekst = React.useCallback(
    (doc: StandardtekstDoc) => {
      const found = firstLinkedInteraction(doc);
      if (!found) return "";
      return found.it.substansgrupper
        .slice(0, 2)
        .map((g) => g.navn || g.substanser[0]?.substans || "")
        .filter(Boolean)
        .join(" × ");
    },
    [firstLinkedInteraction],
  );

  // Åpner interaksjonen en standardtekst er knyttet til, ved å velge de to virkestoffene.
  const openStandardtekstFromSearch = React.useCallback(
    (doc: StandardtekstDoc) => {
      const found = index ? firstLinkedInteraction(doc) : null;
      if (!index || !found) {
        setSearchNotice("Fant ikke interaksjonen denne teksten er knyttet til.");
        return;
      }
      const ents: InteractionEntity[] = [];
      for (const g of found.it.substansgrupper.slice(0, 2)) {
        const s = g.substanser.find((x) => x.substans?.trim());
        if (!s) continue;
        const label = s.substans!.trim();
        const key = normalizeText(label);
        const atc = s.atc ?? undefined;
        const id = atc ? `atc:${atc}` : `name:${key}`;
        const entity = index.entities.find((e) => getEntityId(e) === id) ?? {
          id,
          label,
          key,
          atc,
          kind: "substance" as const,
        };
        if (!ents.some((e) => getEntityId(e) === getEntityId(entity))) ents.push(entity);
      }
      pendingOpenRef.current = { interactionId: found.id, standardtekstId: doc.id };
      setSelected(ents);
      setInputValue("");
      setSearchNotice(null);
      setCreateOpen(false);
      setEditOpen(false);
    },
    [index, firstLinkedInteraction, getEntityId],
  );

  const showCopySnack = React.useCallback((msg?: string) => {
    setCopySnackMsg(msg ?? "Tekst kopiert");
    setCopySnackOpen(true);
  }, []);

  const handleCopy = React.useCallback(
    async (interactionIndex: number) => {
      if (!index) return;
      const it = index.interactions[interactionIndex];
      const text = [
        `Klinisk konsekvens: ${it.kliniskKonsekvens ?? "-"}`,
        it.handtering ? `Håndtering: ${it.handtering}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await navigator.clipboard.writeText(text);
        const item = selectionItem(selected);
        void logItem("interaksjoner", "copy", item.id, `${item.label} (interaksjonstekst)`);
        showCopySnack("Interaksjonstekst kopiert");
      } catch {
        // ignore
      }
    },
    [index, showCopySnack, selected]
  );

  const handleCopyStandardtekst = React.useCallback(
    async (text: string) => {
      const raw = (text ?? "").trim();
      if (!raw) return;
      const rendered = replaceFirstName(removeCompanyName(raw), firstName);
      try {
        await navigator.clipboard.writeText(rendered);
        const item = selectionItem(selected);
        void logItem("interaksjoner", "copy", item.id, `${item.label} (kundetekst)`);
        showCopySnack("Standardtekst kopiert");
      } catch {
        // ignore
      }
    },
    [showCopySnack, firstName, selected]
  );

  const handleGenerateAi = React.useCallback(async () => {
    if (!activeCtx?.it || !activeCtx.r) return;
    const it = activeCtx.it;
    const r = activeCtx.r;

    const substanser = (r.matchedGroups ?? [])
      .slice(0, 2)
      .map((gi) => {
        const g = it.substansgrupper?.[gi];
        return g?.navn || g?.substanser?.[0]?.substans || "";
      })
      .filter(Boolean);

    const linked = activeCtx.interactionId
      ? standardtekster.filter((s) =>
          (s.interactionIds ?? []).includes(activeCtx.interactionId!)
        )
      : [];
    const styleExample = linked.length
      ? (() => {
          const doc = linked[0] as Record<string, unknown>;
          const candidates = [doc.text, doc.content, doc.melding, doc.body, doc.template];
          const first = candidates.find((v) => typeof v === "string" && v.trim().length > 0);
          return typeof first === "string" ? first : null;
        })()
      : null;

    setAiLoading(true);
    setAiError(null);
    setAiText("");
    setAiLatencyMs(null);

    const res = await generateKundetekst({
      relevansDn: it.relevansDn,
      substanser,
      kliniskKonsekvens: it.kliniskKonsekvens,
      interaksjonsmekanisme: it.interaksjonsmekanisme,
      handtering: it.handtering,
      styleExample,
      firstName,
    });

    setAiLoading(false);
    if (res.ok) {
      setAiText(res.text);
      setAiLatencyMs(res.latencyMs);
    } else {
      setAiError(res.error);
    }
  }, [activeCtx, standardtekster, firstName]);

  // Auto-run search when selected changes and at least 2 are selected
  React.useEffect(() => {
    if (!index) return;

    // Need at least 2 selections to search
    if (selected.length < 2) {
      setResults([]);
      setActiveResult(0);
      setActiveLinkedStdId(null);
      return;
    }

    handleSearch();
  }, [index, selected, handleSearch]);

  React.useEffect(() => {
    if (pendingActiveInteractionIndex == null || results.length === 0) return;
    const matchIdx = results.findIndex((r) => r.interactionIndex === pendingActiveInteractionIndex);
    if (matchIdx === -1) return;
    setActiveResult(matchIdx);
    setPendingActiveInteractionIndex(null);
  }, [pendingActiveInteractionIndex, results]);

  React.useEffect(() => {
    // Ensure input is focused when the page mounts
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  React.useEffect(() => {
    // Reset standardtekst-filter when active interaction changes
    setStandardtekstFilter("");
  }, [activeCtx?.interactionId]);

  React.useEffect(() => {
    // Reset AI-generert utkast når aktiv interaksjon endres
    setAiText("");
    setAiError(null);
    setAiLatencyMs(null);
    setAiLoading(false);
  }, [activeCtx?.interactionId]);

  const accentText = (t: Theme) => (t.palette.mode === "dark" ? "#F4ABA9" : "#A03A38");

  const searchField = (hero: boolean) => (
    <InteractionSearchField
      hero={hero}
      entities={index?.entities ?? []}
      loading={loading}
      selected={selected}
      onSelectedChange={setSelected}
      inputValue={inputValue}
      onInputValueChange={(v) => {
        setInputValue(v);
        setSearchNotice(null);
      }}
      onSubmitText={(text) => addFromText(text)}
      onPasteText={handleFieldPaste}
      inputRef={searchInputRef}
      onFocus={() => setIsSearchFocused(true)}
      onBlur={() => setIsSearchFocused(false)}
    />
  );

  const autoToggle = (
    <Tooltip
      title={`Auto-lim inn er ${autoPasteVnr ? "på" : "av"}. Når søkefeltet er aktivt, limes kopiert varenummer, navn eller ATC-kode automatisk inn og søkes opp.`}
    >
      <ButtonBase
        aria-label="Auto-lim inn"
        aria-pressed={autoPasteVnr}
        onClick={() => setAutoPasteVnr(!autoPasteVnr)}
        sx={(t) => ({
          flexShrink: 0,
          display: "inline-flex",
          alignItems: "center",
          gap: 0.75,
          pl: 1,
          pr: 1.5,
          py: 0.5,
          borderRadius: 999,
          fontSize: 13,
          fontWeight: 700,
          color: autoPasteVnr ? accentText(t) : t.palette.text.secondary,
          bgcolor: autoPasteVnr ? alpha(t.palette.primary.main, 0.12) : "transparent",
          border: `1px solid ${autoPasteVnr ? alpha(t.palette.primary.main, 0.3) : t.palette.divider}`,
          transition: "background-color 120ms ease, border-color 120ms ease",
          "&:hover": { bgcolor: alpha(t.palette.primary.main, autoPasteVnr ? 0.18 : 0.06) },
        })}
      >
        <ContentPasteRoundedIcon sx={{ fontSize: 17 }} />
        Auto-lim inn
      </ButtonBase>
    </Tooltip>
  );

  const noticeAlert = searchNotice ? (
    <Alert
      severity="warning"
      variant="outlined"
      onClose={() => setSearchNotice(null)}
      sx={{ borderRadius: "12px", py: 0.25, alignItems: "center" }}
    >
      {searchNotice}
    </Alert>
  ) : null;

  const openHistoryItem = (h: HistoryItem) => {
    setSelected(h.selected);
    setInputValue("");
    setSearchNotice(null);
    setActiveLinkedStdId(null);
    setCreateOpen(false);
    setEditOpen(false);
  };

  // Fast header: samme søkefelt på samme sted i alle tilstander (beholder fokus mens man legger til).
  const pageHeader = (
    <Box component="header" sx={{ display: "flex", flexDirection: "column", gap: 2, flexShrink: 0, width: "100%" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minHeight: 44 }}>
        <Box
          sx={(t) => ({
            flexShrink: 0,
            width: 40,
            height: 40,
            borderRadius: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            bgcolor: t.palette.mode === "dark" ? "rgba(200,70,70,0.18)" : "rgba(255,94,91,0.1)",
            border: `1px solid ${t.palette.mode === "dark" ? "rgba(220,90,90,0.28)" : "rgba(200,80,80,0.18)"}`,
          })}
        >
          <CompareArrowsIcon sx={{ fontSize: 24, color: accentText }} />
        </Box>
        <Typography variant="h2" sx={{ fontWeight: 800, color: accentText, fontSize: 24, lineHeight: 1.2 }}>
          Interaksjonssøk
        </Typography>
        <Box sx={{ flex: 1 }} />
        {selected.length > 0 ? (
          <Tooltip title="Fjern alle valgte og start på nytt (Esc)">
            <Button
              size="small"
              onClick={handleReset}
              sx={{
                minWidth: 0,
                px: 1.25,
                fontWeight: 700,
                fontSize: 13,
                color: accentText,
                "&:hover": { bgcolor: (t) => alpha(t.palette.primary.main, 0.08) },
              }}
            >
              Nullstill
            </Button>
          </Tooltip>
        ) : null}
        {autoToggle}
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5, width: "100%", maxWidth: 760, mx: "auto" }}>
        {error ? (
          <Alert
            severity="error"
            action={
              <Button color="inherit" size="small" onClick={reload}>
                Prøv igjen
              </Button>
            }
          >
            {error}
          </Alert>
        ) : null}

        {searchField(true)}
        {noticeAlert}
        {loading ? (
          <Box sx={{ px: 0.5 }}>
            <LinearProgress sx={{ borderRadius: 999, height: 3 }} />
            <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
              Laster interaksjonsdata … du kan allerede lime inn.
            </Typography>
          </Box>
        ) : null}
      </Box>
    </Box>
  );

  const listCardSx = (t: Theme) => ({
    bgcolor: t.palette.background.paper,
    border: `1px solid ${t.palette.mode === "dark" ? "rgba(244,171,169,0.2)" : "rgba(200,80,80,0.14)"}`,
    borderRadius: "16px",
  });

  const tips = [
    { label: "Navn eller virkestoff", example: "Cipralex, escitalopram" },
    { label: "ATC-kode eller varenummer", example: "N06AB10, N06A" },
    { label: "Hele FEST-linjen", example: "Lim inn linjen som den står" },
  ];

  // Startside: ingen ytre panel. Venstre: nylige søk (eller tips første gang). Høyre: GIF-en.
  const startBody = (
    <Box
      sx={{
        width: "100%",
        maxWidth: 760,
        mx: "auto",
        display: "flex",
        flexDirection: "column",
        gap: 3.5,
        pt: { md: 1 },
      }}
    >
      <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 3 }}>
        <StandardtekstSearch
          standardtekster={standardtekster}
          pairLabel={pairLabelForStandardtekst}
          onOpen={openStandardtekstFromSearch}
          cardSx={listCardSx}
        />
        {history.length > 0 ? (
          <Box>
            <Typography
              variant="caption"
              sx={{ display: "block", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary", mb: 1 }}
            >
              Nylige søk
            </Typography>
            <Box sx={(t) => ({ ...listCardSx(t), overflow: "hidden" })}>
              {history.slice(0, 5).map((h, i) => (
                <ButtonBase
                  key={h.id}
                  onClick={() => openHistoryItem(h)}
                  sx={(t) => ({
                    display: "flex",
                    alignItems: "center",
                    gap: 1.5,
                    width: "100%",
                    textAlign: "left",
                    px: 2,
                    py: 1.4,
                    borderTop: i > 0 ? `1px solid ${t.palette.divider}` : "none",
                    transition: "background-color 120ms ease",
                    "&:hover": { bgcolor: alpha(t.palette.primary.main, 0.05) },
                  })}
                >
                  <HistoryRoundedIcon sx={{ fontSize: 20, color: "text.disabled", flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0, flex: 1 }}>
                    <Typography noWrap sx={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.35 }}>
                      {h.title}
                    </Typography>
                    {h.subtitle ? (
                      <Typography noWrap color="text.secondary" sx={{ fontSize: 12.5, lineHeight: 1.4 }}>
                        {h.subtitle}
                      </Typography>
                    ) : null}
                  </Box>
                  <ChevronRightRoundedIcon sx={{ flexShrink: 0, fontSize: 20, color: "text.disabled" }} />
                </ButtonBase>
              ))}
            </Box>
          </Box>
        ) : null}

        {/* Tips vises første gang, før man har noen historikk. */}
        {history.length === 0 ? (
          <Box>
            <Typography
              variant="caption"
              sx={{ display: "block", fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: "text.secondary", mb: 1 }}
            >
              Slik søker du
            </Typography>
            <Box sx={(t) => ({ ...listCardSx(t), overflow: "hidden" })}>
              {tips.map((tip, i) => (
                <Box
                  key={tip.label}
                  sx={(t) => ({
                    px: 2,
                    py: 1.4,
                    borderTop: i > 0 ? `1px solid ${t.palette.divider}` : "none",
                  })}
                >
                  <Typography sx={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.35 }}>{tip.label}</Typography>
                  <Typography color="text.secondary" sx={{ fontSize: 13 }}>
                    {tip.example}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Box>
        ) : null}
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 1.5, pt: 1, pb: 1 }}>
        <Box
          component="img"
          alt="Venter"
          src="/img/imwaiting.gif"
          loading="lazy"
          decoding="async"
          sx={{
            // Større, og skalert etter vindushøyden så siden ikke må rulle unødvendig.
            width: `clamp(180px, calc(100vh - ${history.length > 0 ? 400 : 560}px), 360px)`,
            maxWidth: "100%",
            aspectRatio: "1 / 1",
            objectFit: "cover",
            borderRadius: "20px",
            display: "block",
            boxShadow: (t) =>
              t.palette.mode === "dark"
                ? "0 10px 36px rgba(180,50,50,0.13), 0 2px 10px rgba(0,0,0,0.45)"
                : "0 8px 28px rgba(200,80,80,0.12), 0 2px 8px rgba(0,0,0,0.06)",
          }}
        />
        <Typography
          sx={{
            textAlign: "center",
            fontSize: 15,
            fontWeight: 500,
            color: (t) => (t.palette.mode === "dark" ? "#E2AEAC" : "#9A5B59"),
          }}
        >
          Kom igjen. Jeg har ikke hele dagen.
        </Typography>
      </Box>
    </Box>
  );

  // Ett treff vises rett i detaljpanelet – listen trengs først når man må velge mellom flere.
  const resultsView =
    index && results.length > 1 ? (
      <Box sx={(t) => ({ ...listCardSx(t), p: 1.5, width: { xs: "100%", md: 280 }, flexShrink: 0, alignSelf: "flex-start", maxHeight: { md: "100%" }, overflowY: { md: "auto" } })}>
        <Typography sx={{ fontWeight: 800, color: accentText, mb: 1, px: 0.5 }}>{results.length} treff</Typography>
        <Stack spacing={0.5}>
          {results.map((r, i) => {
            const it = index.interactions[r.interactionIndex];
            const gA = it.substansgrupper?.[r.matchedGroups?.[0]];
            const gB = it.substansgrupper?.[r.matchedGroups?.[1]];
            const kind = relevanceKind(it.relevansV, it.relevansDn);
            const nameFromGroup = (g?: any) => (g ? g.navn || g.substanser?.[0]?.substans || "" : "");
            const label =
              [nameFromGroup(gA), nameFromGroup(gB)].filter(Boolean).join(" × ") || "Interaksjon";
            const active = i === activeResult;

            return (
              <ButtonBase
                key={`hit:${r.interactionIndex}:${i}`}
                onClick={() => {
                  setActiveResult(i);
                  setActiveLinkedStdId(null);
                  pushHistory(r);
                }}
                sx={(t) => ({
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 1,
                  width: "100%",
                  minWidth: 0,
                  textAlign: "left",
                  px: 1.5,
                  py: 1.1,
                  borderRadius: "12px",
                  border: `1px solid ${active ? alpha(t.palette.primary.main, 0.55) : "transparent"}`,
                  bgcolor: active ? alpha(t.palette.primary.main, t.palette.mode === "dark" ? 0.16 : 0.07) : "transparent",
                  "&:hover": { bgcolor: alpha(t.palette.primary.main, active ? 0.1 : 0.05) },
                })}
              >
                {kind ? (
                  <Tooltip title={it.relevansDn ?? ""}>
                    <Box component="span" sx={{ display: "inline-flex", mt: "1px" }}>
                      <RelevanceIcon kind={kind} />
                    </Box>
                  </Tooltip>
                ) : null}
                <Typography sx={{ fontWeight: 700, fontSize: 14, lineHeight: 1.35, overflowWrap: "break-word", minWidth: 0 }}>
                  {label}
                </Typography>
              </ButtonBase>
            );
          })}
        </Stack>
      </Box>
    ) : null;

  return (
  <ThemeProvider theme={redTheme}>
    <AccentSelection />
    <Box
      sx={{
        position: "fixed", inset: 0, zIndex: -1, pointerEvents: "none",
        bgcolor: (t) => t.palette.mode === "dark" ? "#141112" : "#FBF5F5",
        backgroundImage: (t) => t.palette.mode === "dark"
          ? "radial-gradient(circle at 6% -10%, rgba(200,70,70,0.10) 0%, rgba(200,70,70,0) 38%), radial-gradient(circle at 92% -6%, rgba(150,50,50,0.08) 0%, rgba(150,50,50,0) 32%)"
          : "radial-gradient(circle at 6% -10%, rgba(255,94,91,0.16) 0%, rgba(255,94,91,0) 38%), radial-gradient(circle at 92% -6%, rgba(200,60,60,0.12) 0%, rgba(200,60,60,0) 32%)",
      }}
    />
    <Box
      sx={{
        ...pageFrameSx,
        height: { xs: "auto", md: "100%" },
        overflow: { xs: "visible", md: "hidden" },
        display: "flex",
        flexDirection: "column",
        gap: 2.5,
      }}
    >
      {pageHeader}

      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowX: "hidden",
          overflowY: { xs: "visible", md: "auto" },
          pb: 0.5,
        }}
      >
        {selected.length === 0 ? (
          startBody
        ) : (
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              gap: 2.5,
              alignItems: "flex-start",
              height: { md: "100%" },
            }}
          >
            {resultsView}

            <Box sx={{ flex: 1, minWidth: 0, width: "100%", height: { md: "100%" } }}>
          {results.length === 0 ? (
            <Box
              sx={{
                minHeight: { xs: 160, md: 320 },
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                textAlign: "center",
                gap: 1,
                color: "text.secondary",
                px: 2,
              }}
            >
              <CompareArrowsIcon sx={{ fontSize: 36, opacity: 0.4 }} />
              <Typography sx={{ fontWeight: 700, color: "text.primary" }}>
                {selected.length === 1 ? "Legg til ett legemiddel til" : "Ingen interaksjoner å unngå"}
              </Typography>
              <Typography sx={{ fontSize: 14, maxWidth: 360 }}>
                {selected.length === 1
                  ? "Interaksjoner vises når minst to legemidler eller virkestoff er valgt."
                  : "Det finnes ingen «bør unngås»-interaksjon mellom de valgte. Prøv å legge til eller bytte ut ett."}
              </Typography>
            </Box>
          ) : null}

          {index && results.length > 0 ? (
            <Stack spacing={2} sx={{ height: { md: "100%" } }}>
              {/* Active result details */}
              {(() => {
                const r = activeCtx?.r;
                const it = activeCtx?.it;
                if (!r || !it) return null;
                const kind = relevanceKind(it.relevansV, it.relevansDn);
                // Compute linked standardtekster for the current interaction
                const linkedStandardtekster = activeCtx.interactionId
                  ? standardtekster.filter((s) =>
                      (s.interactionIds ?? []).includes(activeCtx.interactionId!)
                    )
                  : [];
                const matchTermsFromGroups = Array.from(
                  new Set(
                    r.matchedGroups
                      .flatMap((gi) => r.groupToSelectedTerms[gi] ?? [])
                      .map((t) => labelByTerm.get(t) ?? t)
                      .map((t) => cleanMatchTerm(t))
                      .filter(Boolean)
                  )
                );
                const matchTerms =
                  matchTermsFromGroups.length > 0
                    ? matchTermsFromGroups
                    : Array.from(
                        new Set(
                          selected
                            .map((s) => cleanMatchTerm(s.label))
                            .filter(Boolean)
                        )
                      );

                // Kandidat-ord fra søketermene, normalisert språk-uavhengig.
                // «Kodein og paracetamol» → {kodein, paracetamol}; håndterer også
                // engelsk↔norsk (metylphenidate = metylfenidat).
                const candidateNorms = new Set(
                  matchTerms.flatMap(substanceWords).map(normalizeSubstanceName).filter(Boolean),
                );

                // Preparatnavn regnes som treff når de har samme virkestoff (eller ATC) som det
                // man har søkt på: «Cipralex» treffer når man har valgt «Escitalopram».
                // Funnet ord gir tilbake søkeordets normaliserte form, så poengberegningen
                // under er den samme som for direkte navnetreff.
                const selectedProfiles = selected
                  .map((s) => {
                    const labelNorms = substanceWords(cleanMatchTerm(s.label)).map(normalizeSubstanceName);
                    const keyNorms = substanceWords(s.key).map(normalizeSubstanceName);
                    return {
                      atc: s.atc,
                      rep: labelNorms.find((n) => candidateNorms.has(n)) ?? null,
                      aliases: new Set([...labelNorms, ...keyNorms]),
                    };
                  })
                  .filter((p) => p.rep);

                const matchNorm = (word: string): string | null => {
                  const direct = normalizeSubstanceName(word);
                  if (candidateNorms.has(direct)) return direct;

                  const wordNorms = new Set([direct]);
                  const brandAtcs: string[] = [];
                  for (const b of lookupBrand(index, word)) {
                    for (const kw of substanceWords(b.key)) wordNorms.add(normalizeSubstanceName(kw));
                    if (b.atc) brandAtcs.push(b.atc);
                  }

                  for (const p of selectedProfiles) {
                    if ([...wordNorms].some((n) => p.aliases.has(n))) return p.rep;
                    // Samme ATC, eller preparatet tilhører en valgt ATC-gruppe (f.eks. N06AA).
                    if (p.atc && brandAtcs.some((a) => a.startsWith(p.atc!))) return p.rep;
                  }
                  return null;
                };

                const linkedWithScore = linkedStandardtekster.map((s) => {
                  const title = normalizeStandardtekstTitle(s);
                  const copyText = removeCompanyName(
                    (s as any).text ??
                      (s as any).content ??
                      (s as any).melding ??
                      (s as any).body ??
                      (s as any).template ??
                      "",
                  );

                  // Ord-nivå match: merk hvert ord i tittelen hvis den normaliserte
                  // formen finnes blant kandidatordene (også kryss-språk).
                  const matchedTitleWords: string[] = [];
                  const matchedNorms = new Set<string>();
                  for (const w of substanceWords(title)) {
                    const n = matchNorm(w);
                    if (n) {
                      matchedTitleWords.push(w);
                      matchedNorms.add(n);
                    }
                  }
                  // Body-treff (uten tittel-treff) surfacer relevante tekster lavere.
                  for (const w of substanceWords(copyText)) {
                    const n = matchNorm(w);
                    if (n) matchedNorms.add(n);
                  }

                  let score = matchedTitleWords.length * 12;
                  score += (matchedNorms.size - new Set(matchedTitleWords.map(normalizeSubstanceName)).size) * 5;
                  if (candidateNorms.size > 0 && matchedNorms.size === candidateNorms.size) {
                    score += 10;
                  }

                  return {
                    doc: s,
                    title,
                    copyText,
                    score,
                    matchedTerms: Array.from(new Set(matchedTitleWords)),
                  };
                });

                const sortedLinkedWithScore = [...linkedWithScore].sort((a, b) => {
                  if (b.score !== a.score) return b.score - a.score;
                  return a.title.localeCompare(b.title, "nb");
                });
                const filterNeedle = standardtekstFilter.trim().toLowerCase();
                const filteredLinkedWithScore =
                  filterNeedle.length > 0
                    ? sortedLinkedWithScore.filter((s) =>
                        s.title.toLowerCase().includes(filterNeedle)
                      )
                    : sortedLinkedWithScore;
                const bestId = sortedLinkedWithScore[0]?.doc.id ?? null;
                const stdItems = filteredLinkedWithScore.map((s) => ({
                  id: s.doc.id,
                  title: renderHighlightedText(s.title, s.matchedTerms),
                  plainTitle: s.title,
                  text: String(s.copyText ?? ""),
                }));

                const pair = r.matchedGroups.slice(0, 2).map((gi) => {
                  const group = it.substansgrupper?.[gi];
                  const name = group?.navn || group?.substanser?.[0]?.substans || "(Ukjent)";
                  const searched = Array.from(
                    new Set(
                      (r.groupToSelectedTerms[gi] ?? [])
                        .map((t) => labelByTerm.get(t) ?? t)
                        .filter(Boolean),
                    ),
                  );
                  // `atc` kan være en streng eller et objekt med `{ v }` i indeksert JSON.
                  const atcRaw = group?.substanser?.[0]?.atc as unknown;
                  const atc =
                    typeof atcRaw === "string"
                      ? atcRaw
                      : (atcRaw as { v?: string } | null | undefined)?.v;
                  return {
                    // ATC kortere enn 7 tegn er et klassenivå (gruppe), ikke ett enkelt virkestoff.
                    type: group?.navn || (atc && atc.length < 7) ? ("Gruppe" as const) : ("Virkestoff" as const),
                    name,
                    atc: atc || undefined,
                    searched,
                  };
                });

                return (
                  <InteractionDetails
                    key={r.interactionIndex}
                    kind={kind}
                    relevansLabel={it.relevansDn ?? ""}
                    pair={pair}
                    kliniskKonsekvens={it.kliniskKonsekvens}
                    handtering={it.handtering}
                    mekanisme={it.interaksjonsmekanisme}
                    onCopyFaglig={() => handleCopy(r.interactionIndex)}
                    hasInteractionId={Boolean(it.interaksjonId)}
                    items={stdItems}
                    totalCount={linkedStandardtekster.length}
                    bestId={bestId}
                    filter={standardtekstFilter}
                    onFilterChange={setStandardtekstFilter}
                    activeId={activeLinkedStdId}
                    onPick={setActiveLinkedStdId}
                    firstName={firstName}
                    onCopyText={(text) => void handleCopyStandardtekst(text)}
                    isAdmin={Boolean(isAdmin)}
                    isOwner={Boolean(isOwner)}
                    onEdit={(id) => {
                      setActiveLinkedStdId(id);
                      setEditOpen(true);
                    }}
                    onCreate={() => {
                      if (!activeCtx.interactionId) return;
                      setCreateOpen(true);
                    }}
                    ai={{
                      loading: aiLoading,
                      text: aiText,
                      error: aiError,
                      latencyMs: aiLatencyMs,
                      onGenerate: () => void handleGenerateAi(),
                      onChange: setAiText,
                    }}
                  />
                );
              })()}
            </Stack>
          ) : null}
            </Box>
          </Box>
        )}
      </Box>
      <Snackbar
        open={copySnackOpen}
        autoHideDuration={1800}
        onClose={() => setCopySnackOpen(false)}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
      >
        <Alert
          onClose={() => setCopySnackOpen(false)}
          severity="success"
          variant="filled"
          sx={{ width: "100%" }}
        >
          {copySnackMsg}
        </Alert>
      </Snackbar>
      <CreateStandardtekstDialog
        open={createOpen}
        interactionId={activeCtx?.interactionId ?? null}
        prefillTitle={activeCtx?.prefillTitle ?? "Interaksjon"}
        onClose={() => setCreateOpen(false)}
        onCreated={(createdId) => {
          setActiveLinkedStdId(createdId);
          void reloadStandardtekster();
          showCopySnack("Standardtekst opprettet og knyttet");
        }}
      />
      <EditStandardtekstDialog
        open={editOpen}
        standardtekst={
          activeLinkedStdId && activeCtx?.interactionId
            ? (() => {
                const linked = standardtekster.filter((s) =>
                  (s.interactionIds ?? []).includes(activeCtx.interactionId!)
                );
                const s = linked.find((x) => x.id === activeLinkedStdId);
                if (!s) return null;
                return {
                  id: s.id,
                  title: s.title,
                  category: (s as any).category,
                  content:
                    (s as any).content ??
                    (s as any).text ??
                    (s as any).melding ??
                    (s as any).body ??
                    (s as any).template ??
                    "",
                  followUps: (s as any).followUps ?? [],
                };
              })()
            : null
        }
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void reloadStandardtekster();
          showCopySnack("Standardtekst oppdatert");
        }}
      />
    </Box>
  </ThemeProvider>
  );
}
