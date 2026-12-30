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
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";

import { logItem } from "../../../shared/services/usage";
import ClockTokenInput, { type ClockDay } from "../../standardtekster/components/ClockTokenInput";
import { readCachedOrFetchStandardTekster } from "../../standardtekster/hooks/useStandardTekster";
import {
  CLOCK_TALL_OPTIONS,
  DURING_DAY_VALUE,
  formatClockTallValue,
  getAutomaticClockTallDay,
  getAutomaticClockTallTime,
} from "../../standardtekster/utils/clock";
import { blanderSvarOgInfo } from "../../standardtekster/utils/aiPrompt";
import { templateHasKlokkeslettDagToken } from "../../standardtekster/utils/preparat";
import { lagFellesPrompt, maanedOgAar } from "../lib/aiPrompt";

export type FellesPreparat = { id: string; navn: string; dekketTil: Date };

const ULIKE = "ulike";
const malnokkel = (tittel: string) => tittel.trim().toLowerCase();

/**
 * Lager en prompt til AI-chat for én felles kundetekst når preparatene har ulike datoer, eller når de
 * skal ha hver sin standardtekst (f.eks. ett kanselleres og et annet nedjusteres).
 */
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
  // Standardteksten hvert preparat skal ha (id → tittel). Alle starter med samme tekst.
  const [malFor, setMalFor] = useState<Record<string, string>>(() =>
    Object.fromEntries(preparater.map((p) => [p.id, startMal])),
  );
  const [valgt, setValgt] = useState<string[]>(startValgt);
  // Maltittel (små bokstaver) → tekst. null mens tekstene hentes.
  const [tekster, setTekster] = useState<Record<string, string> | null>(null);
  const [navn, setNavn] = useState<Record<string, string> | null>(null);
  const [feil, setFeil] = useState(false);
  // Svarfristen (KLOKKESLETT_DAG) starter med samme forslag ut fra klokka som i Standardtekster.
  const [fristTid, setFristTid] = useState(() => getAutomaticClockTallTime());
  const [fristDag, setFristDag] = useState<ClockDay>(() => getAutomaticClockTallDay(getAutomaticClockTallTime()));
  const svarfrist = formatClockTallValue(fristTid, fristDag);
  const [kopi, setKopi] = useState<"kopiert" | "feil" | null>(null);

  // Hentes én gang når dialogen åpnes.
  useEffect(() => {
    let avbrutt = false;
    readCachedOrFetchStandardTekster()
      .then((alle) => {
        if (avbrutt) return;
        setTekster(Object.fromEntries(alle.map((t) => [malnokkel(t.title ?? ""), t.content ?? ""])));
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

  // Preparatene som er krysset av, samlet per standardtekst i samme rekkefølge som i menyen.
  const grupper = useMemo(
    () =>
      maler.flatMap(({ title }) => {
        const med = preparater.filter((p) => valgt.includes(p.id) && (malFor[p.id] ?? startMal) === title);
        return med.length > 0 ? [{ title, med }] : [];
      }),
    [maler, malFor, preparater, startMal, valgt],
  );
  const mangler = tekster ? grupper.filter((g) => !tekster[malnokkel(g.title)]).map((g) => g.title) : [];
  const manglerMal = feil || mangler.length > 0;
  const prompt = useMemo(() => {
    if (!tekster || !navn || grupper.some((g) => !tekster[malnokkel(g.title)])) return "";
    return lagFellesPrompt(
      grupper.map((g) => ({
        mal: tekster[malnokkel(g.title)],
        preparater: g.med.map((p) => ({ navn: navn[p.id] || p.navn, dekketTil: p.dekketTil })),
      })),
      svarfrist,
    );
  }, [grupper, navn, svarfrist, tekster]);
  const harSvarfrist = grupper.some((g) => templateHasKlokkeslettDagToken(tekster?.[malnokkel(g.title)] ?? ""));
  const blanderSvar = Boolean(
    prompt && tekster && blanderSvarOgInfo(grupper.map((g) => tekster[malnokkel(g.title)])),
  );
  // Feltet øverst viser teksten alle har, eller «Ulike tekster».
  const titler = new Set(preparater.map((p) => malFor[p.id] ?? startMal));
  const fellesMal = titler.size === 1 ? [...titler][0] : ULIKE;

  // «Kopiert» gjelder bare prompten som ble kopiert.
  useEffect(() => setKopi(null), [prompt]);

  const kopier = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setKopi("kopiert");
      // Bare malens tittel logges, aldri legemiddelnavn.
      const tittel = grupper.length === 1 ? grupper[0].title : "Flere standardtekster";
      void logItem("lagerbeholdning", "copy", `ai_prompt_${tittel}`, `AI-prompt fra lager: ${tittel}`);
    } catch {
      setKopi("feil");
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="md">
      <DialogTitle sx={{ pb: 0.5 }}>Lag AI-prompt for felles tekst</DialogTitle>
      <DialogContent sx={{ containerType: "inline-size" }}>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Velg standardtekst for hvert preparat, kopier prompten og lim den inn i AI-chatten. Du får én samlet
          tekst der hvert preparat står med sin egen dato.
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
            <TextField
              select
              size="small"
              fullWidth
              label="Standardtekst for alle"
              value={fellesMal}
              onChange={(e) => setMalFor(Object.fromEntries(preparater.map((p) => [p.id, e.target.value])))}
              slotProps={{ input: { sx: { fontSize: 14 } } }}
              sx={{ mt: 1 }}
            >
              {fellesMal === ULIKE && (
                <MenuItem value={ULIKE} disabled sx={{ fontSize: 14 }}>
                  Ulike tekster
                </MenuItem>
              )}
              {maler.map((m) => (
                <MenuItem key={m.title} value={m.title} sx={{ fontSize: 14 }}>
                  {m.label}
                </MenuItem>
              ))}
            </TextField>

            <Typography sx={{ fontSize: 14, fontWeight: 600, mt: 2, mb: 0.5 }}>
              Preparater ({valgt.length} av {preparater.length})
            </Typography>
            {preparater.map((p) => {
              const med = valgt.includes(p.id);
              const preparatnavn = navn?.[p.id] || p.navn;
              return (
                <Box key={p.id} sx={{ py: 1, "& + &": { borderTop: 1, borderColor: "divider" } }}>
                  <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                    <FormControlLabel
                      control={
                        <Checkbox
                          size="small"
                          checked={med}
                          onChange={() => setValgt((prev) => (med ? prev.filter((x) => x !== p.id) : [...prev, p.id]))}
                          sx={{ py: 0.5 }}
                        />
                      }
                      label={preparatnavn}
                      slotProps={{ typography: { sx: { fontSize: 14, fontWeight: 600, lineHeight: 1.3 } } }}
                      sx={{ flex: 1, minWidth: 0, mr: 0 }}
                    />
                    <Typography variant="body2" color="text.secondary" sx={{ fontSize: 13, whiteSpace: "nowrap" }}>
                      {maanedOgAar(p.dekketTil)}
                    </Typography>
                  </Box>
                  <TextField
                    select
                    size="small"
                    fullWidth
                    disabled={!med}
                    value={malFor[p.id] ?? startMal}
                    onChange={(e) => setMalFor((prev) => ({ ...prev, [p.id]: e.target.value }))}
                    slotProps={{
                      input: { sx: { fontSize: 14 } },
                      select: { SelectDisplayProps: { "aria-label": `Standardtekst for ${preparatnavn}` } },
                    }}
                    sx={{ mt: 0.5, pl: 3.5, "& .MuiSelect-select": { py: 0.75 } }}
                  >
                    {maler.map((m) => (
                      <MenuItem key={m.title} value={m.title} sx={{ fontSize: 14 }}>
                        {m.label}
                      </MenuItem>
                    ))}
                  </TextField>
                </Box>
              );
            })}
            {harSvarfrist && (
              <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, mt: 1.5 }}>
                <Typography sx={{ fontSize: 14, fontWeight: 600 }}>Svarfrist</Typography>
                <ClockTokenInput
                  value={svarfrist}
                  time={fristTid}
                  day={fristDag}
                  times={CLOCK_TALL_OPTIONS}
                  phraseValue={DURING_DAY_VALUE}
                  onPickTime={(tid) => {
                    setFristTid(tid);
                    if (tid !== DURING_DAY_VALUE) setFristDag(getAutomaticClockTallDay(tid));
                  }}
                  onPickDay={setFristDag}
                  sx={{
                    font: "inherit",
                    fontSize: 14,
                    color: "text.primary",
                    backgroundColor: "transparent",
                    border: 1,
                    borderColor: "divider",
                    borderRadius: "6px",
                    px: 1.5,
                    py: 0.75,
                    cursor: "pointer",
                    "&:hover": { borderColor: "text.primary" },
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 1 },
                  }}
                />
              </Box>
            )}
            {blanderSvar && (
              <Alert severity="info" sx={{ mt: 1 }}>
                Noen av tekstene ber om svar, andre sier at kunden ikke kan svare. Prompten ber AI-chatten beholde
                svarfristen og skrive hvilke preparater den gjelder.
              </Alert>
            )}
          </Box>

          <Box sx={{ minWidth: 0 }}>
            {manglerMal ? (
              <Alert severity="error">
                {feil
                  ? "Standardtekstene kunne ikke hentes. Lukk og prøv igjen."
                  : `Fant ikke ${mangler.map((t) => `«${t}»`).join(" og ")} i standardtekstene. Den kan ha fått nytt navn.`}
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
