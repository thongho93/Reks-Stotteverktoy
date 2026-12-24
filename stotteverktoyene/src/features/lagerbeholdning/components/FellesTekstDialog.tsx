import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  List,
  ListItemButton,
  ListItemText,
  Radio,
  RadioGroup,
  TextField,
  Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import { logItem } from "../../../shared/services/usage";
import { readCachedOrFetchStandardTekster } from "../../standardtekster/hooks/useStandardTekster";
import { lagFellesPrompt, maanedOgAar } from "../lib/aiPrompt";

export type FellesPreparat = { id: string; navn: string; dekketTil: Date };

/** Lager en prompt til AI-chat for én felles kundetekst når preparatene har ulike datoer. */
export function FellesTekstDialog({
  maler,
  startMal,
  startValgt,
  preparater,
  hentNavn,
  onClose,
}: {
  maler: ReadonlyArray<{ title: string; label: string }>;
  startMal: string;
  /** Id-ene som er krysset av når dialogen åpnes. */
  startValgt: string[];
  preparater: FellesPreparat[];
  /** Slår opp navnene slik de skrives i Standardtekster (id → navn). */
  hentNavn: () => Promise<Record<string, string>>;
  onClose: () => void;
}) {
  const [maltittel, setMaltittel] = useState(startMal);
  const [valgt, setValgt] = useState<string[]>(startValgt);
  // Maltittel (små bokstaver) → tekst. null mens tekstene hentes.
  const [tekster, setTekster] = useState<Record<string, string> | null>(null);
  const [navn, setNavn] = useState<Record<string, string> | null>(null);
  const [feil, setFeil] = useState(false);
  const [kopi, setKopi] = useState<"kopiert" | "feil" | null>(null);

  // Hentes én gang når dialogen åpnes.
  useEffect(() => {
    let avbrutt = false;
    readCachedOrFetchStandardTekster()
      .then((alle) => {
        if (avbrutt) return;
        setTekster(Object.fromEntries(alle.map((t) => [(t.title ?? "").trim().toLowerCase(), t.content ?? ""])));
      })
      .catch(() => {
        if (!avbrutt) setFeil(true);
      });
    hentNavn()
      .then((n) => {
        if (!avbrutt) setNavn(n);
      })
      .catch(() => {
        // Uten katalogen brukes navnene fra uttakshistorikken.
        if (!avbrutt) setNavn({});
      });
    return () => {
      avbrutt = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mal = tekster?.[maltittel.trim().toLowerCase()];
  const manglerMal = feil || (tekster != null && !mal);
  const prompt = useMemo(() => {
    const med = preparater.filter((p) => valgt.includes(p.id));
    if (!mal || !navn) return "";
    return lagFellesPrompt(
      mal,
      med.map((p) => ({ navn: navn[p.id] || p.navn, dekketTil: p.dekketTil })),
    );
  }, [mal, navn, preparater, valgt]);

  // «Kopiert» gjelder bare prompten som ble kopiert.
  useEffect(() => setKopi(null), [prompt]);

  const kopier = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setKopi("kopiert");
      // Bare malens tittel logges, aldri legemiddelnavn.
      void logItem("lagerbeholdning", "copy", `ai_prompt_${maltittel}`, `AI-prompt fra lager: ${maltittel}`);
    } catch {
      setKopi("feil");
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ pb: 0.5 }}>Lag AI-prompt for felles tekst</DialogTitle>
      <DialogContent sx={{ containerType: "inline-size" }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Kopier prompten og lim den inn i AI-chatten. Du får én tekst der hvert preparat står med sin egen dato.
        </Typography>
        <Box
          sx={{
            display: "grid",
            gap: 3,
            gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)",
            "@container (max-width: 620px)": { gridTemplateColumns: "minmax(0, 1fr)" },
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography id="felles-mal" sx={{ fontSize: 14, fontWeight: 600, mb: 0.5 }}>
              Standardtekst
            </Typography>
            <RadioGroup aria-labelledby="felles-mal" value={maltittel} onChange={(e) => setMaltittel(e.target.value)}>
              {maler.map((m) => (
                <FormControlLabel
                  key={m.title}
                  value={m.title}
                  control={<Radio size="small" sx={{ py: 0.5 }} />}
                  label={m.label}
                  slotProps={{ typography: { sx: { fontSize: 14 } } }}
                />
              ))}
            </RadioGroup>

            <Typography sx={{ fontSize: 14, fontWeight: 600, mt: 2, mb: 0.5 }}>
              Preparater ({valgt.length} av {preparater.length})
            </Typography>
            <List disablePadding sx={{ mx: -1 }}>
              {preparater.map((p) => {
                const med = valgt.includes(p.id);
                return (
                  <ListItemButton
                    key={p.id}
                    role="checkbox"
                    aria-checked={med}
                    onClick={() => setValgt((prev) => (med ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                    sx={{ borderRadius: "6px", py: 0, px: 1 }}
                  >
                    <Checkbox edge="start" size="small" checked={med} tabIndex={-1} disableRipple sx={{ py: 0.5, mr: 0.5 }} />
                    <ListItemText
                      primary={navn?.[p.id] || p.navn}
                      slotProps={{ primary: { sx: { fontSize: 14, fontWeight: 600, lineHeight: 1.3 } } }}
                    />
                    <Typography variant="body2" color="text.secondary" sx={{ pl: 1, fontSize: 13, whiteSpace: "nowrap" }}>
                      {maanedOgAar(p.dekketTil)}
                    </Typography>
                  </ListItemButton>
                );
              })}
            </List>
          </Box>

          <Box sx={{ minWidth: 0 }}>
            {manglerMal ? (
              <Alert severity="error">
                {feil
                  ? "Standardtekstene kunne ikke hentes. Lukk og prøv igjen."
                  : `Fant ikke standardteksten «${maltittel}». Den kan ha fått nytt navn.`}
              </Alert>
            ) : (
              <TextField
                label="Prompt"
                value={prompt}
                placeholder={tekster && navn ? "Velg minst to ulike preparater." : "Henter teksten …"}
                multiline
                fullWidth
                minRows={12}
                maxRows={18}
                slotProps={{
                  input: { readOnly: true, sx: { fontSize: 13, lineHeight: 1.5 } },
                  inputLabel: { shrink: true },
                }}
                sx={{ mt: 1 }}
              />
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
              Første gang spør AI-chatten om fornavnet ditt til signaturen (XX). Den husker det til neste
              gang hvis minne er slått på i chatten. Ikke skriv inn kundens navn eller andre
              kundeopplysninger. Kontroller teksten før du sender den.
            </Typography>
          </Box>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        {kopi === "feil" && (
          <Typography role="alert" variant="body2" color="error" sx={{ mr: "auto" }}>
            Kunne ikke kopiere. Merk teksten og trykk Ctrl + C.
          </Typography>
        )}
        <Button onClick={onClose} sx={{ textTransform: "none" }}>
          Lukk
        </Button>
        <Button
          variant="contained"
          disableElevation
          disabled={!prompt}
          startIcon={kopi === "kopiert" ? <CheckIcon /> : <ContentCopyIcon />}
          onClick={() => void kopier()}
          sx={{ textTransform: "none", fontWeight: 600, minWidth: 150 }}
        >
          {kopi === "kopiert" ? "Kopiert" : "Kopier prompt"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
