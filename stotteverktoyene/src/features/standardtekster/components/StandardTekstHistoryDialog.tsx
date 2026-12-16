import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  List,
  ListItemButton,
  ListItemText,
  Typography,
} from "@mui/material";
import { auth } from "../../../firebase/firebase";
import { DEV_ADMIN } from "../../../app/auth/useAuthUser";
import { standardTeksterApi } from "../services/standardTeksterApi";
import type { StandardTekst, StandardTekstVersion } from "../types";
import { devMockVersions } from "../utils/devMockVersions";
import { compareToCurrent, countAddedSince } from "../utils/versionDiff";

type Props = {
  open: boolean;
  current: StandardTekst | null;
  onClose: () => void;
  onRestore: (version: StandardTekstVersion) => void;
};

const formatWhen = (ms: number): string =>
  ms > 0
    ? new Date(ms).toLocaleString("nb-NO", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "ukjent tidspunkt";

export default function StandardTekstHistoryDialog({ open, current, onClose, onRestore }: Props) {
  const [versions, setVersions] = useState<StandardTekstVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pickedId, setPickedId] = useState<string | null>(null);

  const currentId = current?.id ?? null;

  useEffect(() => {
    if (!open || !current) return undefined;
    let cancelled = false;
    setVersions(null);
    setError(null);
    setPickedId(null);

    const load = async () => {
      try {
        const list =
          DEV_ADMIN && !auth.currentUser
            ? devMockVersions(current)
            : await standardTeksterApi.listVersions(current.id);
        if (cancelled) return;
        setVersions(list);
        setPickedId(list[0]?.id ?? null);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Kunne ikke hente historikken");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
    // current leses bare ved åpning; id-en avgjør hvilken tekst historikken gjelder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, currentId]);

  const picked = useMemo(() => versions?.find((v) => v.id === pickedId) ?? null, [versions, pickedId]);
  const lines = useMemo(
    () => (picked && current ? compareToCurrent(picked.content, current.content) : []),
    [picked, current],
  );
  const addedSince = picked && current ? countAddedSince(picked.content, current.content) : 0;
  const removedSince = lines.filter((l) => l.differs).length;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Historikk: {current?.title}</DialogTitle>
      <DialogContent dividers>
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : versions === null ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        ) : versions.length === 0 ? (
          <Typography variant="body2" color="text.secondary">
            Ingen eldre versjoner ennå. Fra nå av lagres den forrige versjonen hver gang teksten endres
            (de siste 30 beholdes).
          </Typography>
        ) : (
          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "220px 1fr" }, gap: 2, minHeight: 280 }}>
            <List dense disablePadding sx={{ maxHeight: 420, overflow: "auto", borderRight: { sm: "1px solid" }, borderColor: "divider" }}>
              {versions.map((v) => (
                <ListItemButton key={v.id} selected={v.id === pickedId} onClick={() => setPickedId(v.id)}>
                  <ListItemText
                    primary={formatWhen(v.savedAtMs)}
                    secondary={v.updatedByName ? `Skrevet av ${v.updatedByName}` : "Ukjent forfatter"}
                  />
                </ListItemButton>
              ))}
            </List>

            {picked && (
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.75 }}>
                  Versjonen var gjeldende til {formatWhen(picked.savedAtMs)}. Linjer som ikke finnes i dagens tekst er
                  markert ({removedSince} avvikende, {addedSince} nye i dagens tekst).
                </Typography>
                {current && picked.title !== current.title && (
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Tittel:</strong> {picked.title}
                  </Typography>
                )}
                {current && picked.category !== (current.category ?? "") && (
                  <Typography variant="body2" sx={{ mb: 0.5 }}>
                    <strong>Kategori:</strong> {picked.category || "(ingen)"}
                  </Typography>
                )}
                <Box
                  sx={{
                    maxHeight: 360,
                    overflow: "auto",
                    p: 1.25,
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 1.5,
                    fontSize: "0.9rem",
                    lineHeight: 1.5,
                  }}
                >
                  {lines.map((l, i) => (
                    <Box
                      key={i}
                      sx={{
                        whiteSpace: "pre-wrap",
                        minHeight: "1.5em",
                        px: 0.5,
                        borderRadius: 0.5,
                        bgcolor: l.differs ? "rgba(245, 158, 11, 0.2)" : "transparent",
                      }}
                    >
                      {l.text}
                    </Box>
                  ))}
                </Box>
              </Box>
            )}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Lukk</Button>
        <Button variant="contained" disabled={!picked} onClick={() => picked && onRestore(picked)}>
          Åpne denne versjonen i redigering
        </Button>
      </DialogActions>
    </Dialog>
  );
}
