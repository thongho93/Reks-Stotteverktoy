import { useState } from "react";
import { Box, Button, IconButton, Tooltip, Typography } from "@mui/material";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import UndoIcon from "@mui/icons-material/Undo";
import { diffDays } from "../lib/calc";
import type { ParsedUttak } from "../lib/parse";

type Gruppe = { uttak: ParsedUttak[] };

type Props = {
  /** Alle innleste uttak gruppert per legemiddel, også de som er fjernet. */
  grupper: Map<string, Gruppe>;
  fjernede: ReadonlySet<string>;
  /** Uttak etter denne datoen telles ikke med i beregningen. */
  referansedato: Date;
  /** Fjerner eller gjenoppretter uttak i beregningen. */
  onEndre: (ids: string[], fjern: boolean) => void;
};

const mengdeTekst = (u: ParsedUttak): string =>
  u.mengde != null ? `${String(u.mengde).replace(".", ",")}${u.enhet ? ` ${u.enhet}` : ""}` : "ukjent mengde";

const datoTekst = (u: ParsedUttak): string => {
  if (u.dato) {
    const dd = String(u.dato.getDate()).padStart(2, "0");
    const mm = String(u.dato.getMonth() + 1).padStart(2, "0");
    return `${dd}.${mm}.${u.dato.getFullYear()}`;
  }
  return u.datoText || "uten dato";
};

/**
 * Oversikt over innleste uttak i stedet for rå tekst: ett kort per legemiddel som kan
 * foldes ut, med mulighet for å ta ut enkeltuttak eller hele legemidlet av beregningen.
 * Fjernede linjer blir stående (gjennomstreket) så de kan gjenopprettes.
 */
/** Hvorfor et uttak ikke telles i beregningen, eller null hvis det telles. */
const ikkeTellesGrunn = (u: ParsedUttak, referansedato: Date): string | null => {
  if (u.dato == null || u.mengde == null) return "mangler dato eller mengde";
  if (diffDays(referansedato, u.dato) < 0) return "etter referansedato";
  return null;
};

export function UttakListe({ grupper, fjernede, referansedato, onEndre }: Props) {
  const [apen, setApen] = useState<Record<string, boolean>>({});
  // Med flere legemidler er gruppene lukket fra start, slik at panelet ikke gjentar alt som står i
  // resultatene. Grupper med uttak som ikke telles åpnes likevel, så det ikke overses.
  const standardApen = grupper.size <= 1;

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 0.75,
        maxHeight: { lg: "calc(100vh - 360px)" },
        minHeight: 120,
        overflowY: "auto",
        pr: 0.25,
      }}
    >
      {[...grupper.entries()].map(([key, gruppe]) => {
        const navn = gruppe.uttak.find((u) => u.varenavn)?.varenavn ?? key;
        const ids = gruppe.uttak.map((u) => u.id).filter((id): id is string => Boolean(id));
        const aktive = gruppe.uttak.filter((u) => u.id && !fjernede.has(u.id)).length;
        const alleFjernet = aktive === 0;
        const ikkeTelles = gruppe.uttak.filter(
          (u) => !u.annullert && !(u.id && fjernede.has(u.id)) && ikkeTellesGrunn(u, referansedato),
        ).length;
        const erApen = apen[key] ?? (standardApen || ikkeTelles > 0);
        return (
          <Box
            key={key}
            sx={{
              border: 1,
              borderColor: "divider",
              borderRadius: "8px",
              opacity: alleFjernet ? 0.6 : 1,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "flex-start", gap: 0.25, pr: 0.5 }}>
              <Box
                component="button"
                type="button"
                aria-expanded={erApen}
                onClick={() => setApen((prev) => ({ ...prev, [key]: !erApen }))}
                sx={{
                  all: "unset",
                  boxSizing: "border-box",
                  flex: 1,
                  minWidth: 0,
                  display: "flex",
                  alignItems: "flex-start",
                  gap: 0.5,
                  p: 1,
                  cursor: "pointer",
                  borderRadius: "8px",
                  "&:focus-visible": { outline: "2px solid currentColor" },
                }}
              >
                {erApen ? (
                  <ExpandMoreIcon sx={{ fontSize: 18, mt: "1px", color: "text.secondary" }} />
                ) : (
                  <ChevronRightIcon sx={{ fontSize: 18, mt: "1px", color: "text.secondary" }} />
                )}
                <Box sx={{ minWidth: 0 }}>
                  <Typography
                    sx={{
                      fontSize: 13,
                      fontWeight: 600,
                      lineHeight: "17px",
                      textDecoration: alleFjernet ? "line-through" : "none",
                      overflowWrap: "anywhere",
                    }}
                  >
                    {navn}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {alleFjernet
                      ? "Fjernet fra beregningen"
                      : aktive === gruppe.uttak.length
                        ? `${aktive} uttak`
                        : `${aktive} av ${gruppe.uttak.length} uttak`}
                    {ikkeTelles > 0 && !alleFjernet && (
                      <Box component="span" sx={{ color: "warning.main" }}>
                        {" · "}
                        {ikkeTelles} telles ikke
                      </Box>
                    )}
                  </Typography>
                </Box>
              </Box>
              <Tooltip title={alleFjernet ? "Ta med i beregningen igjen" : "Fjern legemidlet fra beregningen"}>
                <IconButton
                  size="small"
                  aria-label={
                    alleFjernet ? `Ta med ${navn} igjen` : `Fjern ${navn} fra beregningen`
                  }
                  onClick={() => onEndre(ids, !alleFjernet)}
                  sx={{ mt: 0.5 }}
                >
                  {alleFjernet ? <UndoIcon fontSize="small" /> : <CloseIcon fontSize="small" />}
                </IconButton>
              </Tooltip>
            </Box>

            {erApen && (
              <Box component="ul" sx={{ listStyle: "none", m: 0, px: 1, pb: 1, pt: 0 }}>
                {gruppe.uttak.map((u, i) => {
                  const fjernet = Boolean(u.id && fjernede.has(u.id));
                  const grunn = u.annullert ? null : ikkeTellesGrunn(u, referansedato);
                  return (
                    <Box
                      component="li"
                      key={u.id ?? i}
                      sx={{
                        display: "flex",
                        alignItems: "center",
                        gap: 0.5,
                        pl: 2.75,
                        minHeight: 28,
                        fontSize: 12.5,
                        fontVariantNumeric: "tabular-nums",
                        color: fjernet ? "text.disabled" : "text.primary",
                        textDecoration: fjernet || u.annullert ? "line-through" : "none",
                      }}
                    >
                      <Box sx={{ flex: 1, minWidth: 0 }}>
                        {datoTekst(u)} · {mengdeTekst(u)}
                        {u.annullert ? " (annullert)" : ""}
                        {grunn && !fjernet && (
                          <Box
                            component="span"
                            sx={{
                              display: "block",
                              fontSize: 11.5,
                              lineHeight: "15px",
                              color: "warning.main",
                              textDecoration: "none",
                            }}
                          >
                            Telles ikke: {grunn}
                          </Box>
                        )}
                      </Box>
                      <Tooltip title={fjernet ? "Ta med i beregningen igjen" : "Fjern uttaket fra beregningen"}>
                        <IconButton
                          size="small"
                          aria-label={
                            fjernet
                              ? `Ta med uttaket ${datoTekst(u)} igjen`
                              : `Fjern uttaket ${datoTekst(u)} fra beregningen`
                          }
                          onClick={() => u.id && onEndre([u.id], !fjernet)}
                          sx={{ p: 0.25, textDecoration: "none" }}
                        >
                          {fjernet ? <UndoIcon sx={{ fontSize: 16 }} /> : <CloseIcon sx={{ fontSize: 16 }} />}
                        </IconButton>
                      </Tooltip>
                    </Box>
                  );
                })}
              </Box>
            )}
          </Box>
        );
      })}
      {fjernede.size > 0 && (
        <Button
          size="small"
          variant="text"
          color="inherit"
          startIcon={<UndoIcon fontSize="small" />}
          onClick={() => onEndre([...fjernede], false)}
          sx={{ textTransform: "none", alignSelf: "flex-start" }}
        >
          Ta med alle igjen ({fjernede.size})
        </Button>
      )}
    </Box>
  );
}
