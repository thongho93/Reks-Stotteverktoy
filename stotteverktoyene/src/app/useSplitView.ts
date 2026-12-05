import * as React from "react";
import { useMediaQuery } from "@mui/material";

/** Navnet på iframen i høyre panel. Appen inni leser det for å vite at den er et panel. */
export const SPLIT_FRAME_NAME = "reks-split-pane";
/** Panelet forteller hovedvinduet hvilken adresse det står på. */
export const SPLIT_PATH_MESSAGE = "reks-split-path";
/** Hovedvinduet ber panelet gå til en annen side. */
export const SPLIT_NAVIGATE_MESSAGE = "reks-split-navigate";

/** Er denne kopien av appen høyre panel i delt visning? */
export function isSplitEmbedded(): boolean {
  return typeof window !== "undefined" && window.name === SPLIT_FRAME_NAME && window.parent !== window;
}

/** Tilgjengelig side i velgeren i panelet. */
export type SplitPageOption = { label: string; path: string; color: string };

/** Delt visning krever bredde nok til at begge sidene får plass. */
const SPLIT_MIN_WIDTH = 1100;
const SPLIT_MEDIA_QUERY = `(min-width:${SPLIT_MIN_WIDTH}px)`;

const STORAGE_KEY = "splitView.v1";
export const MIN_RATIO = 0.3;
export const MAX_RATIO = 0.7;
export const DEFAULT_RATIO = 0.5;

type Stored = {
  open: boolean;
  /** Siden i høyre panel, inkludert søkeparametere. */
  path: string;
  /** Andel av bredden som hovedsiden (venstre) får. */
  ratio: number;
};

const clampRatio = (r: number) => Math.min(MAX_RATIO, Math.max(MIN_RATIO, r));

function read(): Stored {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<Stored>;
      return {
        open: parsed.open === true,
        path: typeof parsed.path === "string" && parsed.path.startsWith("/") ? parsed.path : "/",
        ratio: typeof parsed.ratio === "number" ? clampRatio(parsed.ratio) : DEFAULT_RATIO,
      };
    }
  } catch {
    // Ødelagt lagring: start på nytt.
  }
  return { open: false, path: "/", ratio: DEFAULT_RATIO };
}

export function useSplitView() {
  const [state, setState] = React.useState<Stored>(read);
  // Siden panelet starter på, og en teller som øker hver gang panelet åpnes på nytt, slik at det
  // monteres på nytt med riktig side. `state.path` følger med mens du navigerer i panelet.
  const [entryPath, setEntryPath] = React.useState(() => state.path);
  const [openCount, setOpenCount] = React.useState(0);
  // Skjermen er bred nok. Under grensen skjules panelet, men valget huskes.
  const wide = useMediaQuery(SPLIT_MEDIA_QUERY);

  React.useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Lagring er ikke kritisk.
    }
  }, [state]);

  const openWith = React.useCallback((path: string) => {
    setState((s) => ({ ...s, open: true, path }));
    setEntryPath(path);
    setOpenCount((n) => n + 1);
  }, []);
  const close = React.useCallback(() => setState((s) => ({ ...s, open: false })), []);
  const toggle = React.useCallback(() => {
    setState((s) => ({ ...s, open: !s.open }));
    setEntryPath(state.path);
    setOpenCount((n) => n + 1);
  }, [state.path]);
  const setPath = React.useCallback(
    (path: string) => setState((s) => (s.path === path ? s : { ...s, path })),
    []
  );
  const setRatio = React.useCallback((ratio: number) => setState((s) => ({ ...s, ratio: clampRatio(ratio) })), []);

  return {
    /** Panelet er på og skjermen bred nok. */
    active: state.open && wide,
    /** Skjermen er bred nok til at delt visning kan brukes. */
    available: wide,
    open: state.open,
    entryPath,
    ratio: state.ratio,
    openCount,
    openWith,
    close,
    toggle,
    setPath,
    setRatio,
  };
}

