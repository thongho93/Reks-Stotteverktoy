import * as React from "react";
import { Box, ButtonBase, InputAdornment, TextField, Typography } from "@mui/material";
import { alpha, type Theme } from "@mui/material/styles";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";

import type { StandardtekstDoc } from "../utils/standardtekster";
import { searchLinkedStandardtekster, type StandardtekstHit } from "../utils/standardtekstSearch";

type Props = {
  standardtekster: StandardtekstDoc[];
  /** Kort navn på interaksjonen teksten er knyttet til, f.eks. «A × B». Tom hvis ukjent. */
  pairLabel: (doc: StandardtekstDoc) => string;
  onOpen: (doc: StandardtekstDoc) => void;
  cardSx: (t: Theme) => Record<string, unknown>;
};

const MAX_VISIBLE = 30;

function highlight(text: string, terms: string[]): React.ReactNode {
  if (!text || terms.length === 0) return text;
  const escaped = terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const re = new RegExp(`(${escaped.join("|")})`, "gi");
  return text.split(re).map((part, i) =>
    i % 2 === 1 ? (
      <Box
        key={i}
        component="mark"
        sx={(t) => ({
          bgcolor: alpha(t.palette.primary.main, 0.22),
          color: "inherit",
          borderRadius: "3px",
          px: "1px",
        })}
      >
        {part}
      </Box>
    ) : (
      part
    ),
  );
}

export default function StandardtekstSearch({ standardtekster, pairLabel, onOpen, cardSx }: Props) {
  const [query, setQuery] = React.useState("");
  const deferred = React.useDeferredValue(query);

  const hits: StandardtekstHit[] = React.useMemo(
    () => searchLinkedStandardtekster(standardtekster, deferred, MAX_VISIBLE),
    [standardtekster, deferred],
  );
  const searching = deferred.trim().length >= 2;

  return (
    <Box>
      <Typography
        variant="caption"
        sx={{
          display: "block",
          fontWeight: 700,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          color: "text.secondary",
          mb: 1,
        }}
      >
        Søk i standardtekstene
      </Typography>
      <TextField
        fullWidth
        size="small"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Søk etter et ord, f.eks. munntørrhet"
        inputProps={{ "aria-label": "Søk i standardtekster for interaksjoner" }}
        InputProps={{
          startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon fontSize="small" />
            </InputAdornment>
          ),
        }}
      />

      {searching ? (
        hits.length === 0 ? (
          <Typography color="text.secondary" sx={{ fontSize: 14, mt: 1.5 }}>
            Ingen standardtekster for interaksjoner inneholder «{deferred.trim()}».
          </Typography>
        ) : (
          <>
            <Typography color="text.secondary" sx={{ fontSize: 12.5, mt: 1.25, mb: 0.75 }}>
              {hits.length >= MAX_VISIBLE ? `Viser de ${MAX_VISIBLE} beste treffene` : `${hits.length} treff`}
            </Typography>
            <Box sx={(t) => ({ ...cardSx(t), overflow: "hidden" })}>
              {hits.map((h, i) => {
                const rawPair = pairLabel(h.doc);
                // Samme tekst som tittelen sier ingenting nytt.
                const pair = rawPair.toLowerCase() === h.title.trim().toLowerCase() ? "" : rawPair;
                return (
                  <ButtonBase
                    key={h.doc.id}
                    onClick={() => onOpen(h.doc)}
                    sx={(t) => ({
                      display: "flex",
                      alignItems: "center",
                      gap: 1.5,
                      width: "100%",
                      textAlign: "left",
                      px: 2,
                      py: 1.25,
                      borderTop: i > 0 ? `1px solid ${t.palette.divider}` : "none",
                      "&:hover": { bgcolor: alpha(t.palette.primary.main, 0.05) },
                    })}
                  >
                    <Box sx={{ minWidth: 0, flex: 1 }}>
                      <Typography sx={{ fontWeight: 700, fontSize: 14.5, lineHeight: 1.35 }}>
                        {highlight(h.title, h.terms)}
                      </Typography>
                      {pair ? (
                        <Typography color="text.secondary" sx={{ fontSize: 12.5, lineHeight: 1.4 }}>
                          {pair}
                        </Typography>
                      ) : null}
                      {h.snippet ? (
                        <Typography color="text.secondary" sx={{ fontSize: 13, lineHeight: 1.45, mt: 0.25 }}>
                          {highlight(h.snippet, h.terms)}
                        </Typography>
                      ) : null}
                    </Box>
                    <ChevronRightRoundedIcon sx={{ flexShrink: 0, fontSize: 20, color: "text.disabled" }} />
                  </ButtonBase>
                );
              })}
            </Box>
          </>
        )
      ) : null}
    </Box>
  );
}
