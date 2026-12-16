import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from "@mui/material";
import { feedbackApi } from "../../feedback/services/feedbackApi";
import { feedbackPageFromPath } from "../../feedback/types";
import { looksLikePersonalNumber } from "../../feedback/components/feedbackUtils";

type Props = {
  open: boolean;
  /** Det brukeren søkte etter. Siffer fylles inn som varenummer, annen tekst som preparatnavn. */
  initialQuery: string;
  author: { uid: string; name: string; email: string } | null;
  onClose: () => void;
  onSent: () => void;
};

// Meldingen lagres som et innspill i kategorien «Mangler preparat». Eier får varsel som for andre
// innspill og kan svare og sette status på samme sted.
export default function ReportMissingProductDialog({ open, initialQuery, author, onClose, onSent }: Props) {
  const location = useLocation();
  const [vnr, setVnr] = useState("");
  const [name, setName] = useState("");
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const q = initialQuery.trim();
    const digits = q.replace(/\s+/g, "");
    setVnr(/^\d{3,9}$/.test(digits) ? digits : "");
    setName(/^\d+$/.test(digits) ? "" : q);
    setComment("");
    setError(null);
    setSending(false);
    // Skjemaet nullstilles bare når dialogen åpnes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const message = [
    "Mangler preparat i katalogen.",
    vnr.trim() ? `Varenummer: ${vnr.trim()}` : "",
    name.trim() ? `Preparat: ${name.trim()}` : "",
    comment.trim() ? `Kommentar: ${comment.trim()}` : "",
  ]
    .filter(Boolean)
    .join("\n");

  const hasPersonalNumber = looksLikePersonalNumber(message);
  const canSend = Boolean(author) && (Boolean(vnr.trim()) || Boolean(name.trim())) && !hasPersonalNumber && !sending;

  const send = async () => {
    if (!canSend || !author) return;
    setSending(true);
    setError(null);
    try {
      await feedbackApi.submit(
        { message, category: "preparat", pagePath: feedbackPageFromPath(location.pathname) ?? "__annet" },
        author,
      );
      onSent();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke sende meldingen. Prøv igjen.");
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onClose={sending ? undefined : onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Meld fra om manglende preparat</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Meldingen går til eier, som legger preparatet inn i katalogen. Du finner saken og svaret under Innspill.
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField
            label="Varenummer"
            size="small"
            value={vnr}
            onChange={(e) => setVnr(e.target.value.replace(/\D/g, ""))}
            slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 9 } }}
          />
          <TextField
            label="Preparatnavn"
            size="small"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="F.eks. Ventoline inhpulv 0,2mg diskus 60"
            helperText="Fyll ut varenummer, navn, eller begge."
          />
          <TextField
            label="Kommentar (valgfritt)"
            size="small"
            multiline
            minRows={2}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            helperText="Ikke skriv navn eller personnummer på kunder. Meldingen er synlig for andre brukere."
          />
          {hasPersonalNumber ? (
            <Alert severity="warning">Dette ser ut som et personnummer. Fjern det før du sender.</Alert>
          ) : null}
          {error ? <Alert severity="error">{error}</Alert> : null}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={sending}>
          Avbryt
        </Button>
        <Button variant="contained" onClick={send} disabled={!canSend}>
          {sending ? "Sender..." : "Send til eier"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
