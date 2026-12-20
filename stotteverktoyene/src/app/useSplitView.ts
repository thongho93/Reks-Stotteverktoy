import * as React from "react";
import { useMediaQuery } from "@mui/material";

/** Navnet på iframen i høyre panel. Appen inni leser det for å vite at den er et panel. */
export const SPLIT_FRAME_NAME = "reks-split-pane";
/** Panelet forteller hovedvinduet hvilken adresse det står på. */
export const SPLIT_PATH_MESSAGE = "reks-split-path";
/** Panelet forteller hovedvinduet at brukeren jobber der nå (klikk, fokus eller tastetrykk). */
export const SPLIT_FOCUS_MESSAGE = "reks-split-focus";
/** Panelet ber hovedvinduet bytte aktivt vindu (F6). */
export const SPLIT_SWITCH_MESSAGE = "reks-split-switch";
/** Hovedvinduet ber panelet åpne en side, eventuelt med data (router-state). */
export const SPLIT_NAVIGATE_MESSAGE = "reks-split-navigate";
/** Panelet ber hovedvinduet åpne en side, eventuelt med data. */
export const SPLIT_OPEN_MAIN_MESSAGE = "reks-split-open-main";
/** Panelet er ferdig lastet og kan ta imot meldinger (brukes når delt visning åpnes med data). */
export const SPLIT_READY_MESSAGE = "reks-split-ready";

/** Hvilket av de to vinduene brukeren jobber i. */
export type SplitPaneId = "main" | "panel";

/** Er denne kopien av appen høyre panel i delt visning? */
export function isSplitEmbedded(): boolean {
  return typeof window !== "undefined" && window.name === SPLIT_FRAME_NAME && window.parent !== window;
}

/** Delt visning krever bredde nok til at begge sidene får plass. */
const SPLIT_MIN_WIDTH = 1100;
const SPLIT_MEDIA_QUERY = `(min-width:${SPLIT_MIN_WIDTH}px)`;
/** Stablet krever høyde nok til at begge sidene får plass over hverandre. */
const STACK_MIN_HEIGHT = 700;
const STACK_MEDIA_QUERY = `(min-height:${STACK_MIN_HEIGHT}px)`;

const STORAGE_KEY = "splitView.v1";
export const MIN_RATIO = 0.3;
export const MAX_RATIO = 0.7;
export const DEFAULT_RATIO = 0.5;

type Stored = {
  open: boolean;
  /** Siden i høyre panel, inkludert søkeparametere. */
  path: string;
  /** Andel av plassen som hovedsiden får (bredde side om side, høyde stablet). */
  ratio: number;
  /** Sidene ligger over hverandre i stedet for side om side. */
  stacked: boolean;
  /** Rekkefølgen er byttet: panelet kommer først (til venstre eller øverst). */
  swapped: boolean;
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
        stacked: parsed.stacked === true,
        swapped: parsed.swapped === true,
      };
    }
  } catch {
    // Ødelagt lagring: start på nytt.
  }
  return { open: false, path: "/", ratio: DEFAULT_RATIO, stacked: false, swapped: false };
}

export function useSplitView() {
  const [state, setState] = React.useState<Stored>(read);
  // Siden panelet starter på, og en teller som øker hver gang panelet åpnes på nytt, slik at det
  // monteres på nytt med riktig side. `state.path` følger med mens du navigerer i panelet.
  const [entryPath, setEntryPath] = React.useState(() => state.path);
  const [openCount, setOpenCount] = React.useState(0);
  // Vinduet brukeren jobber i. Lagres ikke: etter en omlasting er det hovedvinduet som har fokus.
  const [activePaneRaw, setActivePane] = React.useState<SplitPaneId>("main");
  // Skjermen er bred nok. Under grensen skjules panelet, men valget huskes.
  const wide = useMediaQuery(SPLIT_MEDIA_QUERY);
  const tall = useMediaQuery(STACK_MEDIA_QUERY);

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
    // Åpner du en side i panelet, er det der du skal jobbe videre.
    setActivePane("panel");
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
  const toggleStacked = React.useCallback(() => setState((s) => ({ ...s, stacked: !s.stacked })), []);
  const swap = React.useCallback(() => setState((s) => ({ ...s, swapped: !s.swapped })), []);
  /** Panelet lukkes og rekkefølgen nullstilles. */
  const closeAndReset = React.useCallback(() => setState((s) => ({ ...s, open: false, swapped: false })), []);

  return {
    /** Panelet er på og skjermen bred nok. */
    active: state.open && wide,
    /** Vinduet brukeren jobber i. Alltid «main» når delt visning er av. */
    activePane: (state.open && wide ? activePaneRaw : "main") as SplitPaneId,
    setActivePane,
    /** Skjermen er bred nok til at delt visning kan brukes. */
    available: wide,
    open: state.open,
    entryPath,
    /** Siden panelet står på nå. */
    path: state.path,
    ratio: state.ratio,
    /** Over hverandre. Faller tilbake til side om side hvis vinduet er for lavt. */
    stacked: state.stacked && tall,
    /** Vinduet er høyt nok til at «stablet» kan velges. */
    canStack: tall,
    swapped: state.swapped,
    openCount,
    openWith,
    close,
    toggle,
    setPath,
    setRatio,
    toggleStacked,
    swap,
    closeAndReset,
  };
}

