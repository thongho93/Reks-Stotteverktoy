// Delt visning: to sider side om side på brede skjermer. Hovedsiden ligger til venstre som vanlig,
// og en ekstra side ligger til høyre i en egen kopi av appen (iframe). Navigering i høyre panel
// påvirker derfor ikke adressen til hovedsiden, og omvendt.

import * as React from "react";
import { Box, IconButton, Menu, MenuItem, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";

import {
  DEFAULT_RATIO,
  MAX_RATIO,
  MIN_RATIO,
  SPLIT_FRAME_NAME,
  SPLIT_NAVIGATE_MESSAGE,
  SPLIT_PATH_MESSAGE,
  type SplitPageOption,
} from "./useSplitView";

/** Dra i streken mellom sidene for å endre bredden. Piltaster virker også. */
export function SplitDivider({
  containerRef,
  ratio,
  onRatioChange,
}: {
  containerRef: React.RefObject<HTMLElement | null>;
  ratio: number;
  onRatioChange: (ratio: number) => void;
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
    if (!box || box.width === 0) return;
    onRatioChange((e.clientX - box.left) / box.width);
  };
  const stop = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowLeft") onRatioChange(ratio - 0.02);
    else if (e.key === "ArrowRight") onRatioChange(ratio + 0.02);
    else if (e.key === "Home") onRatioChange(DEFAULT_RATIO);
    else return;
    e.preventDefault();
  };

  return (
    <Box
      role="separator"
      aria-orientation="vertical"
      aria-label="Endre bredde på de to sidene"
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
        flex: "0 0 10px",
        cursor: "col-resize",
        touchAction: "none",
        position: "relative",
        outline: "none",
        // Selve streken er tynn, men det er et bredere felt å gripe i.
        "&::before": {
          content: '""',
          position: "absolute",
          top: 0,
          bottom: 0,
          left: "50%",
          width: 2,
          transform: "translateX(-50%)",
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

/**
 * Høyre panel: en egen kopi av appen i en iframe, uten meny. Det gir full isolasjon (egen
 * adresse, egen tilstand og egne breddebrytepunkter etter panelets bredde). Kopien melder fra om
 * hvilken side den står på, og kan be om å bytte side. Sett `key` for å starte på en annen side.
 */
export function SplitPane({
  entryPath,
  options,
  onPathChange,
  onClose,
}: {
  entryPath: string;
  options: SplitPageOption[];
  onPathChange: (path: string) => void;
  onClose: () => void;
}) {
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const [path, setPath] = React.useState(entryPath);
  const [menuAnchor, setMenuAnchor] = React.useState<HTMLElement | null>(null);

  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { type?: string; path?: unknown } | null;
      if (data?.type !== SPLIT_PATH_MESSAGE || typeof data.path !== "string" || !data.path.startsWith("/")) return;
      setPath(data.path);
      onPathChange(data.path);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onPathChange]);

  const goTo = (target: string) => {
    setMenuAnchor(null);
    frameRef.current?.contentWindow?.postMessage(
      { type: SPLIT_NAVIGATE_MESSAGE, path: target },
      window.location.origin
    );
  };

  const pathname = path.split("?")[0];
  const active = options.find((o) => o.path === pathname);
  const title = pathname === "/" ? "Startside" : (active?.label ?? "Side");

  return (
    <>
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          px: 1.5,
          py: 0.75,
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Box
          component="button"
          type="button"
          onClick={(e: React.MouseEvent<HTMLElement>) => setMenuAnchor(e.currentTarget)}
          aria-haspopup="menu"
          aria-expanded={Boolean(menuAnchor)}
          aria-label={`Høyre side: ${title}. Bytt side`}
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.5,
            minWidth: 0,
            px: 1,
            py: 0.5,
            border: 0,
            borderRadius: 1.5,
            background: "none",
            color: "text.primary",
            font: "inherit",
            cursor: "pointer",
            "&:hover": { backgroundColor: "action.hover" },
          }}
        >
          <Typography noWrap sx={{ fontWeight: 600, fontSize: "0.95rem" }}>
            {title}
          </Typography>
          <ExpandMoreRoundedIcon fontSize="small" />
        </Box>
        <Tooltip title="Lukk delt visning">
          <IconButton size="small" onClick={onClose} aria-label="Lukk delt visning">
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={() => setMenuAnchor(null)}>
          <MenuItem selected={pathname === "/"} onClick={() => goTo("/")}>
            Startside
          </MenuItem>
          {options.map((o) => (
            <MenuItem key={o.path} selected={o.path === pathname} onClick={() => goTo(o.path)}>
              <Box
                aria-hidden
                sx={{ width: 10, height: 10, borderRadius: "50%", bgcolor: o.color, mr: 1.25, flexShrink: 0 }}
              />
              {o.label}
            </MenuItem>
          ))}
        </Menu>
      </Box>
      <Box
        component="iframe"
        ref={frameRef}
        name={SPLIT_FRAME_NAME}
        title="Delt visning"
        src={entryPath}
        sx={{ flex: 1, minHeight: 0, width: "100%", border: 0, display: "block" }}
      />
    </>
  );
}
