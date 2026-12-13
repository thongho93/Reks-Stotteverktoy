import { Box, MenuItem, TextField, Typography } from "@mui/material";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import { Link as RouterLink } from "react-router-dom";

import { BUNDLED_RELEASES, formatReleaseDate } from "../../../releaseNotes/releases";
import { useReadableColor, FEEDBACK_ACCENT } from "./feedbackUtils";

/** Lenke fra en løst sak til endringen i «Hva er nytt» som løste den. Skjules om endringen ikke finnes. */
export default function ReleaseLink({ releaseId }: { releaseId: string }) {
  const readable = useReadableColor();
  const release = BUNDLED_RELEASES.find((r) => r.id === releaseId);
  if (!release) return null;

  return (
    <Box
      component={RouterLink}
      to={`/hva-er-nytt#${release.id}`}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        alignSelf: "flex-start",
        fontSize: 13,
        fontWeight: 600,
        color: readable(FEEDBACK_ACCENT),
        textDecoration: "none",
        "&:hover": { textDecoration: "underline" },
      }}
    >
      <AutoAwesomeOutlinedIcon sx={{ fontSize: 16 }} />
      Løst i endringen {formatReleaseDate(release.date)}. Se «Hva er nytt»
    </Box>
  );
}

/** Eier velger hvilken endring i «Hva er nytt» som løste saken. Tom verdi fjerner koblingen. */
export function ReleasePicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (releaseId: string) => void;
}) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      <TextField
        select
        size="small"
        label="Løst i endring (vises for avsender)"
        value={BUNDLED_RELEASES.some((r) => r.id === value) ? value : ""}
        onChange={(e) => onChange(e.target.value)}
        sx={{ maxWidth: 460 }}
      >
        <MenuItem value="">Ingen</MenuItem>
        {BUNDLED_RELEASES.slice(0, 15).map((r) => (
          <MenuItem key={r.id} value={r.id} sx={{ whiteSpace: "normal" }}>
            {formatReleaseDate(r.date)} · {r.summary}
          </MenuItem>
        ))}
      </TextField>
      <Typography variant="caption" color="text.secondary">
        Endringen må først være lagt inn i «Hva er nytt».
      </Typography>
    </Box>
  );
}
