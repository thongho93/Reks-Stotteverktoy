// Delt visning: to sider side om side på brede skjermer. Hovedsiden ligger til venstre som vanlig,
// og en ekstra side ligger til høyre i en egen kopi av appen (iframe). Navigering i høyre panel
// påvirker derfor ikke adressen til hovedsiden, og omvendt.

import * as React from "react";
import { Box, IconButton, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

import {
  DEFAULT_RATIO,
  MAX_RATIO,
  MIN_RATIO,
  SPLIT_FOCUS_MESSAGE,
  SPLIT_FRAME_NAME,
  SPLIT_OPEN_MAIN_MESSAGE,
  SPLIT_PATH_MESSAGE,
  SPLIT_READY_MESSAGE,
  SPLIT_SWITCH_MESSAGE,
} from "./useSplitView";

/**
 * Dra i streken mellom sidene for å endre størrelsen. Piltaster virker også.
 * `stacked`: streken ligger vannrett og styrer høyden. `reversed`: hovedsiden kommer sist.
 */
export function SplitDivider({
  containerRef,
  ratio,
  onRatioChange,
  stacked = false,
  reversed = false,
  order,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  /** Andelen hovedsiden har. */
  ratio: number;
  onRatioChange: (ratio: number) => void;
  stacked?: boolean;
  reversed?: boolean;
  /** Plassering mellom sidene når rekkefølgen er byttet (CSS order). */
  order?: number;
}) {
  const [dragging, setDragging] = React.useState(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const box = containerRef.current?.getBoundingClientRect();
    if (!box) return;
    const size = stacked ? box.height : box.width;
    if (size === 0) return;
    const pos = ((stacked ? e.clientY - box.top : e.clientX - box.left) / size);
    onRatioChange(reversed ? 1 - pos : pos);
  };
  const stop = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    // Piltasten flytter streken. Hovedsiden vokser når streken flyttes mot den andre siden.
    const toward = stacked ? "ArrowDown" : "ArrowRight";
    const away = stacked ? "ArrowUp" : "ArrowLeft";
    const dir = reversed ? -1 : 1;
    if (e.key === toward) onRatioChange(ratio + 0.02 * dir);
    else if (e.key === away) onRatioChange(ratio - 0.02 * dir);
    else if (e.key === "Home") onRatioChange(DEFAULT_RATIO);
    else return;
    e.preventDefault();
  };

  return (
    <Box
      role="separator"
      aria-orientation={stacked ? "horizontal" : "vertical"}
      aria-label="Endre størrelsen på de to sidene"
      aria-valuemin={MIN_RATIO * 100}
      aria-valuemax={MAX_RATIO * 100}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={stop}
      onPointerCancel={stop}
      onDoubleClick={() => onRatioChange(DEFAULT_RATIO)}
      onKeyDown={onKeyDown}
      sx={{
        order,
        flex: "0 0 10px",
        cursor: stacked ? "row-resize" : "col-resize",
        touchAction: "none",
        position: "relative",
        outline: "none",
        // Selve streken er tynn, men det er et bredere felt å gripe i.
        "&::before": {
          content: '""',
          position: "absolute",
          ...(stacked
            ? { left: 0, right: 0, top: "50%", height: 2, transform: "translateY(-50%)" }
            : { top: 0, bottom: 0, left: "50%", width: 2, transform: "translateX(-50%)" }),
          borderRadius: 1,
          backgroundColor: (theme) =>
            dragging ? theme.palette.primary.main : alpha(theme.palette.text.primary, 0.12),
          transition: "background-color 120ms ease",
        },
        "&:hover::before, &:focus-visible::before": {
          backgroundColor: (theme) => theme.palette.primary.main,
        },
      }}
    />
  );
}

/** Liten knapp i topplinjen. */
export function PaneAction({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip title={label}>
      <IconButton
        size="small"
        aria-label={label}
        // Et klikk på en knapp skal ikke også regnes som et klikk på toppen av vinduet.
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        sx={{ color: "text.secondary", "&:hover": { color: "text.primary" } }}
      >
        {children}
      </IconButton>
    </Tooltip>
  );
}

/**
 * Smal topplinje over hvert vindu i delt visning: hvilken side vinduet viser, om det er det du
 * jobber i nå, og knapper for å bytte plass, endre oppsett og lukke. Et klikk på linjen gjør vinduet aktivt.
 */
export function PaneHeader({
  title,
  active,
  position,
  onActivate,
  children,
}: {
  title: string;
  active: boolean;
  /** «venstre», «høyre», «øverst» eller «nederst», for skjermlesere og tooltip. */
  position: string;
  onActivate: () => void;
  children?: React.ReactNode;
}) {
  return (
    <Box
      role="group"
      aria-label={`Vindu ${position}: ${title}${active ? " (aktivt)" : ""}`}
      onClick={onActivate}
      sx={(theme) => ({
        flex: "0 0 auto",
        display: "flex",
        alignItems: "center",
        gap: 0.5,
        minHeight: 38,
        pl: 1.75,
        pr: 0.75,
        borderBottom: `1px solid ${theme.palette.divider}`,
        boxShadow: active ? `inset 0 2px 0 ${theme.palette.primary.main}` : "none",
        backgroundColor: active ? alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.1 : 0.08) : "transparent",
        transition: "background-color 120ms ease",
        userSelect: "none",
      })}
    >
      <Box
        aria-hidden
        sx={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          mr: 0.75,
          flexShrink: 0,
          backgroundColor: (theme) => (active ? theme.palette.primary.main : alpha(theme.palette.text.primary, 0.25)),
        }}
      />
      <Typography
        component="span"
        noWrap
        sx={{ fontSize: 13.5, fontWeight: active ? 700 : 500, color: active ? "text.primary" : "text.secondary", minWidth: 0 }}
      >
        {title}
      </Typography>
      {active && (
        <Typography component="span" sx={{ fontSize: 12, color: "text.secondary", ml: 0.5, whiteSpace: "nowrap" }}>
          · du jobber her ({position})
        </Typography>
      )}
      <Box sx={{ flex: 1 }} />
      {children}
    </Box>
  );
}

/**
 * Høyre panel: en egen kopi av appen i en iframe, med egen meny. Det gir full isolasjon (egen
 * adresse, egen tilstand og egne breddebrytepunkter etter panelets bredde). Kopien melder fra om
 * hvilken side den står på, om brukeren jobber der, og om den vil åpne en side i hovedvinduet.
 * Sett `key` for å starte på en annen side.
 */
export function SplitPane({
  frameRef,
  entryPath,
  onPathChange,
  onFocusPane,
  onSwitchPane,
  onOpenInMain,
  onReady,
  onLoad,
}: {
  frameRef: React.RefObject<HTMLIFrameElement | null>;
  entryPath: string;
  onPathChange: (path: string) => void;
  /** Brukeren klikket eller skrev i panelet. */
  onFocusPane: () => void;
  /** Brukeren trykket F6 i panelet. */
  onSwitchPane: () => void;
  /** Siden i panelet vil åpne en side i hovedvinduet. */
  onOpenInMain: (path: string, state?: unknown) => void;
  /** Panelet er klart til å ta imot meldinger. */
  onReady?: () => void;
  onLoad?: () => void;
}) {
  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; path?: unknown; state?: unknown } | null;
      if (!data || typeof data.type !== "string") return;
      if (data.type === SPLIT_PATH_MESSAGE) {
        if (typeof data.path === "string" && data.path.startsWith("/")) onPathChange(data.path);
      } else if (data.type === SPLIT_FOCUS_MESSAGE) {
        onFocusPane();
      } else if (data.type === SPLIT_SWITCH_MESSAGE) {
        onSwitchPane();
      } else if (data.type === SPLIT_OPEN_MAIN_MESSAGE) {
        if (typeof data.path === "string" && data.path.startsWith("/")) onOpenInMain(data.path, data.state);
      } else if (data.type === SPLIT_READY_MESSAGE) {
        onReady?.();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [frameRef, onPathChange, onFocusPane, onSwitchPane, onOpenInMain, onReady]);

  return (
    <Box
      component="iframe"
      ref={frameRef}
      name={SPLIT_FRAME_NAME}
      title="Delt visning"
      src={entryPath}
      onLoad={onLoad}
      sx={{ flex: 1, minHeight: 0, width: "100%", border: 0, display: "block" }}
    />
  );
}
