import { useMemo, useState } from "react";
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  TextField,
  Typography,
} from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import styles from "../../../styles/standardTekstPage.module.css";
import { blanderSvarOgInfo, lagKombinertPrompt } from "../utils/aiPrompt";
import type { KombinertTekst } from "../utils/kombinerte";

type Props = {
  tekster: KombinertTekst[];
  /** Teksten i listen som er åpnet for endring. */
  redigererId: number | null;
  onAapne: (tekst: KombinertTekst) => void;
  onFlyttOpp: (index: number) => void;
  onFjern: (id: number) => void;
  onTom: () => void;
  /** Kalles når prompten er kopiert. */
  onKopiert: () => void;
};

/** Tekstene som skal bli til én melding, med prompten som fletter dem i en AI-chat. */
export default function KombinerListe({
  tekster,
  redigererId,
  onAapne,
  onFlyttOpp,
  onFjern,
  onTom,
  onKopiert,
}: Props) {
  const [visPrompt, setVisPrompt] = useState(false);
  const [sisteKopi, setSisteKopi] = useState<{ prompt: string; status: "kopiert" | "feil" } | null>(null);
  const prompt = useMemo(() => lagKombinertPrompt(tekster), [tekster]);
  // «Kopiert» gjelder bare prompten som ble kopiert, ikke etter at listen er endret.
  const kopi = sisteKopi?.prompt === prompt ? sisteKopi.status : null;

  if (tekster.length === 0) return null;

  const kopier = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setSisteKopi({ prompt, status: "kopiert" });
      onKopiert();
    } catch {
      setSisteKopi({ prompt, status: "feil" });
      setVisPrompt(true);
    }
  };

  const kopierTekst = kopi === "kopiert" ? "Kopiert" : "Kopier AI-prompt";
  const info =
    tekster.length < 2
      ? "Velg neste standardtekst, fyll den ut og trykk «Kombiner»."
      : blanderSvarOgInfo(tekster.map((t) => t.mal))
        ? "Noen av tekstene ber om svar, andre sier at kunden ikke kan svare. Prompten beholder svarfristen og sier hva den gjelder."
        : null;

  return (
    <section className={styles.kombiner} aria-label="Tekster som skal kombineres">
      <div className={styles.kombinerHeader}>
        <h2 aria-live="polite">
          {tekster.length === 1 ? "1 tekst lagt til" : `${tekster.length} tekster kombineres`}
        </h2>
        <Button color="inherit" className={styles.kombinerTom} onClick={onTom}>
          Tøm listen
        </Button>
        {tekster.length > 1 && (
          <div className={styles.kombinerActions}>
            <Button variant="outlined" color="inherit" className={styles.promptButton} onClick={() => setVisPrompt(true)}>
              Se prompt
            </Button>
            <Button variant="contained" className={styles.promptCopyButton} onClick={() => void kopier()}>
              {kopierTekst}
            </Button>
          </div>
        )}
      </div>

      <ol className={styles.kombinerRows}>
        {tekster.map((t, i) => (
          <li key={t.id} className={t.id === redigererId ? styles.kombinerRowOpen : undefined}>
            <span className={styles.kombinerNr}>{i + 1}</span>
            <button
              type="button"
              className={styles.kombinerRowText}
              title="Åpne og endre"
              aria-current={t.id === redigererId ? "true" : undefined}
              onClick={() => onAapne(t)}
            >
              <b>{t.tittel}</b>
              {t.preparater && <span>{t.preparater}</span>}
            </button>
            {i > 0 && (
              <IconButton size="small" aria-label={`Flytt ${t.tittel} opp`} onClick={() => onFlyttOpp(i)}>
                <ArrowUpwardIcon sx={{ fontSize: 18 }} />
              </IconButton>
            )}
            <IconButton size="small" aria-label={`Fjern ${t.tittel} fra listen`} onClick={() => onFjern(t.id)}>
              <CloseIcon sx={{ fontSize: 18 }} />
            </IconButton>
          </li>
        ))}
      </ol>

      {info && (
        <p className={styles.kombinerInfo}>
          <InfoOutlinedIcon aria-hidden sx={{ fontSize: 18 }} />
          <span>{info}</span>
        </p>
      )}

      <Dialog open={visPrompt && Boolean(prompt)} onClose={() => setVisPrompt(false)} fullWidth maxWidth="md">
        <DialogTitle sx={{ pb: 0.5 }}>AI-prompt for kombinert tekst</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Kopier prompten og lim den inn i AI-chatten. Du får én melding til kunden.
          </Typography>
          <TextField
            label="Prompt"
            value={prompt}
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
          <Typography variant="caption" color="text.secondary" sx={{ display: "block", mt: 1 }}>
            Første gang spør AI-chatten om fornavnet ditt til signaturen (XX). Den husker det til neste gang hvis
            minne er slått på i chatten. Ikke skriv inn kundens navn eller andre kundeopplysninger. Kontroller
            teksten før du sender den.
          </Typography>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {kopi === "feil" && (
            <Typography role="alert" variant="body2" color="error" sx={{ mr: "auto" }}>
              Kunne ikke kopiere. Merk teksten og trykk Ctrl + C.
            </Typography>
          )}
          <Button onClick={() => setVisPrompt(false)} sx={{ textTransform: "none" }}>
            Lukk
          </Button>
          <Button
            variant="contained"
            disableElevation
            onClick={() => void kopier()}
            sx={{ textTransform: "none", fontWeight: 600, minWidth: 170 }}
          >
            {kopierTekst}
          </Button>
        </DialogActions>
      </Dialog>
    </section>
  );
}
