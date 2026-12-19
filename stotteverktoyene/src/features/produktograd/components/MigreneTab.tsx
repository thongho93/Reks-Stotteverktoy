import { Fragment, useMemo, useState, type ReactNode } from "react";
import { Box, Chip, InputBase, Tab, Tabs, Typography } from "@mui/material";
import { alpha, useTheme } from "@mui/material/styles";
import AirRoundedIcon from "@mui/icons-material/AirRounded";
import CalculateRoundedIcon from "@mui/icons-material/CalculateRounded";
import ChecklistRoundedIcon from "@mui/icons-material/ChecklistRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import GavelRoundedIcon from "@mui/icons-material/GavelRounded";
import MedicationRoundedIcon from "@mui/icons-material/MedicationRounded";
import PriorityHighRoundedIcon from "@mui/icons-material/PriorityHighRounded";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import TipsAndUpdatesRoundedIcon from "@mui/icons-material/TipsAndUpdatesRounded";
import VaccinesRoundedIcon from "@mui/icons-material/VaccinesRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import {
  MIGRENE_EIER,
  MIGRENE_FOTNOTE,
  MIGRENE_HOVEDREGEL,
  MIGRENE_HOY_DOSERING,
  MIGRENE_KILDER,
  MIGRENE_PREPARATER,
  MIGRENE_PRINSIPPER,
  MIGRENE_REFUSJON,
  MIGRENE_TITTEL,
  MIGRENE_UNDERTITTEL,
  MIGRENE_VEILEDNING,
  type FormuleringType,
  type Gruppe,
  type KommentarDel,
  type MigrenePreparat,
  type Tone,
  type Verdi,
} from "../data/migreneData";

// ─── Farger ──────────────────────────────────────────────────────────────────
const GRUPPE_FARGE: Record<Gruppe, string> = { triptan: "#3B82F6", gepant: "#10B981" };
const GRUPPE_NAVN: Record<Gruppe, { tittel: string; undertittel: string }> = {
  triptan: { tittel: "Triptaner — 5-HT1B/1D-agonister", undertittel: "Anfallsbehandling" },
  gepant: { tittel: "CGRP-antagonister (gepanter)", undertittel: "Anfall og/eller profylakse" },
};
const TONE_FARGE: Record<Tone | "dempet", string> = {
  gul: "#D97706",
  gronn: "#059669",
  rod: "#DC2626",
  dempet: "#6B7280",
};

const FORMULERING_IKON: Record<FormuleringType, typeof AirRoundedIcon> = {
  tablett: MedicationRoundedIcon,
  smeltetablett: MedicationRoundedIcon,
  nesespray: AirRoundedIcon,
  injeksjon: VaccinesRoundedIcon,
};

// ─── Hjelpere ────────────────────────────────────────────────────────────────

/** Viser tekst med **fet** og *kursiv* markering. */
function Rik({ tekst }: { tekst: string }) {
  const deler = tekst.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).filter(Boolean);
  return (
    <>
      {deler.map((del, i) => {
        if (del.startsWith("**")) return <strong key={i}>{del.slice(2, -2)}</strong>;
        if (del.startsWith("*")) return <em key={i}>{del.slice(1, -1)}</em>;
        return <Fragment key={i}>{del}</Fragment>;
      })}
    </>
  );
}

function Merkelapp({ tekst, tone, dark }: { tekst: string; tone: Tone; dark: boolean }) {
  const c = TONE_FARGE[tone];
  return (
    <Box
      component="span"
      sx={{
        display: "inline-block",
        alignSelf: "flex-start",
        px: 1,
        py: 0.25,
        borderRadius: 1,
        fontSize: 11.5,
        fontWeight: 800,
        letterSpacing: 0.2,
        textTransform: "uppercase",
        lineHeight: 1.45,
        color: dark ? alpha(c, 1) : c,
        backgroundColor: alpha(c, dark ? 0.2 : 0.12),
        border: `1px solid ${alpha(c, dark ? 0.45 : 0.3)}`,
      }}
    >
      {tekst}
    </Box>
  );
}

function Felt({ tittel, children }: { tittel: string; children: ReactNode }) {
  return (
    <Box sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 0.75 }}>
      <Typography
        component="div"
        sx={{ fontSize: 11, fontWeight: 800, letterSpacing: 0.6, textTransform: "uppercase", color: "text.secondary" }}
      >
        {tittel}
      </Typography>
      {children}
    </Box>
  );
}

function VerdiListe({ verdier, stor }: { verdier: Verdi[]; stor?: boolean }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 1 }}>
      {verdier.map((v, i) => (
        <Box key={i}>
          {v.main && (
            <Typography component="div" sx={{ fontSize: stor ? 17 : 15, fontWeight: 800, lineHeight: 1.35, fontVariantNumeric: "tabular-nums" }}>
              {v.main}
              {v.suffix && (
                <Typography component="span" sx={{ ml: 0.75, fontSize: 12.5, fontWeight: 500, color: "text.secondary" }}>
                  {v.suffix}
                </Typography>
              )}
            </Typography>
          )}
          {v.details?.map((d) => (
            <Typography key={d} component="div" sx={{ fontSize: 13, lineHeight: 1.45, color: "text.secondary" }}>
              {d}
            </Typography>
          ))}
        </Box>
      ))}
    </Box>
  );
}

function KommentarListe({ deler, dark }: { deler: KommentarDel[]; dark: boolean }) {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      {deler.map((del, i) =>
        "badge" in del ? (
          <Merkelapp key={i} tekst={del.badge} tone={del.tone} dark={dark} />
        ) : (
          <Typography key={i} component="div" sx={{ fontSize: 13.5, lineHeight: 1.5 }}>
            <Rik tekst={del.tekst} />
          </Typography>
        ),
      )}
    </Box>
  );
}

function PreparatKort({ p, dark }: { p: MigrenePreparat; dark: boolean }) {
  const farge = GRUPPE_FARGE[p.gruppe];
  return (
    <Box
      component="article"
      aria-label={p.virkestoff}
      sx={(theme) => ({
        borderRadius: "14px",
        border: `1px solid ${alpha(farge, dark ? 0.35 : 0.3)}`,
        borderLeft: `5px solid ${farge}`,
        backgroundColor: alpha(farge, dark ? 0.07 : 0.05),
        p: { xs: 1.75, md: 2.25 },
        display: "flex",
        flexDirection: "column",
        gap: 2,
        color: theme.palette.text.primary,
      })}
    >
      {/* Det viktigste først: hvem, døgndose og utlevering */}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          alignItems: "start",
          gridTemplateColumns: "minmax(0, 1fr)",
          "@container (min-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.1fr)" },
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75, minWidth: 0 }}>
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 1.25, rowGap: 0.5 }}>
            <Typography component="h3" sx={{ fontSize: 20, fontWeight: 800, lineHeight: 1.2 }}>
              {p.virkestoff}
            </Typography>
            {p.badges?.map((b) => (
              <Merkelapp key={b.tekst} tekst={b.tekst} tone={b.tone} dark={dark} />
            ))}
          </Box>
          <Typography component="div" sx={{ fontSize: 13, lineHeight: 1.45, color: "text.secondary" }}>
            {p.merkenavn.join(", ")}
          </Typography>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75, mt: 0.5 }}>
            {p.formuleringer.map((f) => {
              const Ikon = FORMULERING_IKON[f.type];
              return (
                <Box
                  key={f.label}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.5,
                    px: 1,
                    py: 0.25,
                    borderRadius: "999px",
                    fontSize: 13,
                    fontWeight: 600,
                    border: `1px solid ${alpha(farge, 0.45)}`,
                    backgroundColor: alpha(farge, dark ? 0.12 : 0.08),
                  }}
                >
                  <Ikon sx={{ fontSize: 16, color: farge }} />
                  <span>
                    {f.label}
                    {f.note && (
                      <Box component="span" sx={{ ml: 0.5, color: "text.secondary", fontSize: 12, fontWeight: 400 }}>
                        {f.note}
                      </Box>
                    )}
                  </span>
                </Box>
              );
            })}
          </Box>
        </Box>

        <Felt tittel="Maks døgndose">
          <VerdiListe verdier={p.maksDogndose} stor />
        </Felt>

        <Box
          sx={{
            borderRadius: "12px",
            p: 1.5,
            minWidth: 0,
            backgroundColor: alpha(farge, dark ? 0.16 : 0.12),
            border: `1px solid ${alpha(farge, 0.4)}`,
          }}
        >
          <Felt tittel="Maks utlevering · 3 mnd">
            <VerdiListe verdier={p.maksUtlevering} stor />
          </Felt>
        </Box>
      </Box>

      {/* Utfyllende: doseringsprinsipp og kommentar */}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          pt: 1.75,
          borderTop: `1px dashed ${alpha(farge, 0.45)}`,
          gridTemplateColumns: "minmax(0, 1fr)",
          "@container (min-width: 760px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.6fr)" },
        }}
      >
        <Felt tittel="Doseringsprinsipp">
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            {p.doseringsprinsipp.map((d) => (
              <Typography
                key={d.tekst}
                component="div"
                sx={{ fontSize: 13.5, lineHeight: 1.5, color: d.dempet ? "text.secondary" : "text.primary" }}
              >
                <Rik tekst={d.tekst} />
              </Typography>
            ))}
          </Box>
        </Felt>

        <Felt tittel="Kommentar / refusjon">
          <KommentarListe deler={p.kommentar} dark={dark} />
        </Felt>
      </Box>
    </Box>
  );
}

function Panel({
  tittel,
  farge,
  ikon,
  dark,
  children,
}: {
  tittel: string;
  farge: string;
  ikon: ReactNode;
  dark: boolean;
  children: ReactNode;
}) {
  return (
    <Box
      component="section"
      aria-label={tittel}
      sx={{
        borderRadius: "14px",
        border: `1px solid ${alpha(farge, dark ? 0.4 : 0.35)}`,
        backgroundColor: alpha(farge, dark ? 0.08 : 0.05),
        p: { xs: 1.75, md: 2.25 },
        display: "flex",
        flexDirection: "column",
        gap: 1.25,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, color: dark ? alpha(farge, 1) : farge }}>
        {ikon}
        <Typography component="h3" sx={{ fontSize: 12.5, fontWeight: 800, letterSpacing: 0.7, textTransform: "uppercase" }}>
          {tittel}
        </Typography>
      </Box>
      {children}
    </Box>
  );
}

function Punktliste({ punkter }: { punkter: string[] }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.25, display: "flex", flexDirection: "column", gap: 0.75 }}>
      {punkter.map((t) => (
        <Typography key={t} component="li" sx={{ fontSize: 14, lineHeight: 1.5 }}>
          <Rik tekst={t} />
        </Typography>
      ))}
    </Box>
  );
}

// ─── Søk ─────────────────────────────────────────────────────────────────────
const normaliser = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

const treffer = (p: MigrenePreparat, q: string): boolean => {
  if (!q) return true;
  const soketekst = normaliser(
    [p.virkestoff, ...p.merkenavn, ...p.formuleringer.map((f) => f.label), ...(p.badges?.map((b) => b.tekst) ?? [])].join(" "),
  );
  return q.split(/\s+/).every((ord) => soketekst.includes(ord));
};

type Filter = "alle" | Gruppe;
type Visning = "preparater" | "veiledning" | "refusjon";

// ─── Fanen ───────────────────────────────────────────────────────────────────
export default function MigreneTab() {
  const theme = useTheme();
  const dark = theme.palette.mode === "dark";
  const [sok, setSok] = useState("");
  const [filter, setFilter] = useState<Filter>("alle");
  const [visning, setVisning] = useState<Visning>("preparater");

  const q = normaliser(sok.trim());
  const synlige = useMemo(
    () => MIGRENE_PREPARATER.filter((p) => (filter === "alle" || p.gruppe === filter) && treffer(p, q)),
    [filter, q],
  );
  const grupper: Gruppe[] = ["triptan", "gepant"];

  const BLA = "#3B82F6";
  const AMBRA = "#D97706";
  const ROD = "#DC2626";
  const GRONN = "#10B981";
  const LILLA = "#8B5CF6";

  const tabsSx = {
    minHeight: 42,
    borderBottom: `1px solid ${theme.palette.divider}`,
    "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 700, fontSize: 15, px: 2 },
  } as const;

  return (
    <Box
      sx={{
        containerType: "inline-size",
        overflowWrap: "anywhere",
        width: "100%",
        maxWidth: 1500,
        mx: "auto",
        p: { xs: 1.5, md: 2.5 },
        display: "flex",
        flexDirection: "column",
        gap: 2.25,
      }}
    >
      {/* Tittel */}
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
        <Typography component="h2" sx={{ fontSize: { xs: 22, md: 26 }, fontWeight: 800, lineHeight: 1.2 }}>
          {MIGRENE_TITTEL}
        </Typography>
        <Typography sx={{ fontSize: 14.5, color: "text.secondary", lineHeight: 1.5 }}>{MIGRENE_UNDERTITTEL}</Typography>
        <Typography sx={{ fontSize: 13, color: "text.secondary", lineHeight: 1.5 }}>{MIGRENE_PRINSIPPER}</Typography>
      </Box>

      {/* Hovedinfo */}
      <Box
        sx={{
          display: "grid",
          gap: 2,
          gridTemplateColumns: "minmax(0, 1fr)",
          "@container (min-width: 820px)": { gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1.5fr)" },
          alignItems: "stretch",
        }}
      >
        <Panel tittel={MIGRENE_HOY_DOSERING.tittel} farge={BLA} dark={dark} ikon={<WarningAmberRoundedIcon fontSize="small" />}>
          <Typography sx={{ fontSize: 14, lineHeight: 1.55 }}>{MIGRENE_HOY_DOSERING.tekst}</Typography>
        </Panel>

        <Panel tittel={MIGRENE_HOVEDREGEL.tittel} farge={AMBRA} dark={dark} ikon={<PriorityHighRoundedIcon fontSize="small" />}>
          <Box sx={{ display: "grid", gap: 1, gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))" }}>
            {MIGRENE_HOVEDREGEL.linjer.map((l) => (
              <Typography
                key={l}
                sx={{ fontSize: 14, lineHeight: 1.5, pl: 1.25, borderLeft: `3px solid ${alpha(AMBRA, 0.7)}` }}
              >
                <Rik tekst={l} />
              </Typography>
            ))}
          </Box>
        </Panel>
      </Box>

      {/* Undersider */}
      <Tabs
        value={visning}
        onChange={(_, v: Visning) => setVisning(v)}
        aria-label="Visning av migrene-innholdet"
        variant="scrollable"
        scrollButtons={false}
        sx={tabsSx}
      >
        <Tab value="preparater" label={`Preparater (${MIGRENE_PREPARATER.length})`} />
        <Tab value="veiledning" label="Veiledning" />
        <Tab value="refusjon" label="Refusjon" />
      </Tabs>

      {visning === "preparater" && (
        <>
          {/* Søk og filter */}
          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.25 }}>
            <Box
              sx={{
                flex: "1 1 280px",
                maxWidth: 460,
                display: "flex",
                alignItems: "center",
                gap: 1,
                px: 1.5,
                height: 44,
                borderRadius: "12px",
                border: `1px solid ${theme.palette.divider}`,
                backgroundColor: theme.palette.background.paper,
                "&:focus-within": { borderColor: theme.palette.primary.main, boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.16)}` },
              }}
            >
              <SearchRoundedIcon sx={{ color: "text.secondary", fontSize: 20 }} />
              <InputBase
                value={sok}
                onChange={(e) => setSok(e.target.value)}
                placeholder="Søk virkestoff eller merkenavn, f.eks. Imigran"
                inputProps={{ "aria-label": "Søk i migrenepreparater" }}
                sx={{ flex: 1, fontSize: 14.5 }}
              />
              {sok && (
                <Box
                  component="button"
                  type="button"
                  aria-label="Tøm søk"
                  onClick={() => setSok("")}
                  sx={{ display: "grid", placeItems: "center", border: 0, background: "none", cursor: "pointer", color: "text.secondary", p: 0.25 }}
                >
                  <ClearRoundedIcon sx={{ fontSize: 18 }} />
                </Box>
              )}
            </Box>
            {(["alle", "triptan", "gepant"] as Filter[]).map((f) => (
              <Chip
                key={f}
                label={f === "alle" ? "Alle" : f === "triptan" ? "Triptaner" : "Gepanter"}
                clickable
                color={filter === f ? "primary" : "default"}
                variant={filter === f ? "filled" : "outlined"}
                onClick={() => setFilter(f)}
                sx={{ fontWeight: 700, height: 36 }}
              />
            ))}
          </Box>

          {/* Preparater, gruppert */}
          {synlige.length === 0 ? (
            <Typography sx={{ py: 4, textAlign: "center", color: "text.secondary" }}>
              Ingen preparater passer til «{sok}».
            </Typography>
          ) : (
            grupper.map((g) => {
              const liste = synlige.filter((p) => p.gruppe === g);
              if (liste.length === 0) return null;
              const farge = GRUPPE_FARGE[g];
              return (
                <Box key={g} component="section" aria-label={GRUPPE_NAVN[g].tittel} sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      alignItems: "baseline",
                      columnGap: 1.5,
                      px: 1.75,
                      py: 1,
                      borderRadius: "10px",
                      backgroundColor: alpha(farge, dark ? 0.22 : 0.14),
                      border: `1px solid ${alpha(farge, 0.4)}`,
                    }}
                  >
                    <Typography component="h3" sx={{ fontSize: 14, fontWeight: 800, letterSpacing: 0.5, textTransform: "uppercase" }}>
                      {GRUPPE_NAVN[g].tittel}
                    </Typography>
                    <Typography sx={{ fontSize: 13.5, color: "text.secondary" }}>· {GRUPPE_NAVN[g].undertittel}</Typography>
                  </Box>
                  {liste.map((p) => (
                    <PreparatKort key={p.id} p={p} dark={dark} />
                  ))}
                </Box>
              );
            })
          )}

          <Typography sx={{ fontSize: 12.5, color: "text.secondary", lineHeight: 1.5 }}>{MIGRENE_FOTNOTE}</Typography>
        </>
      )}

      {visning === "veiledning" && (
        <>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            <Typography component="h2" sx={{ fontSize: { xs: 19, md: 22 }, fontWeight: 800 }}>
              {MIGRENE_VEILEDNING.tittel}
            </Typography>
            <Typography sx={{ fontSize: 13.5, color: "text.secondary" }}>{MIGRENE_VEILEDNING.undertittel}</Typography>
          </Box>

          <Box
            sx={{
              display: "grid",
              gap: 2,
              gridTemplateColumns: "minmax(0, 1fr)",
              "@container (min-width: 800px)": { gridTemplateColumns: "repeat(2, minmax(0, 1fr))" },
            }}
          >
            <Panel tittel={MIGRENE_VEILEDNING.beregning.tittel} farge={BLA} dark={dark} ikon={<CalculateRoundedIcon fontSize="small" />}>
              <Typography sx={{ fontSize: 14, lineHeight: 1.55 }}>
                <Rik tekst={MIGRENE_VEILEDNING.beregning.innledning} />
              </Typography>
              <Box
                sx={{
                  borderRadius: "10px",
                  px: 2,
                  py: 1.5,
                  textAlign: "center",
                  color: "#F8FAFC",
                  backgroundColor: "#0F172A",
                }}
              >
                <Typography sx={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", fontSize: 14.5, fontWeight: 700 }}>
                  {MIGRENE_VEILEDNING.beregning.formel}
                </Typography>
                <Typography sx={{ fontSize: 12, color: "#94A3B8", mt: 0.5 }}>{MIGRENE_VEILEDNING.beregning.formelNote}</Typography>
              </Box>
              {MIGRENE_VEILEDNING.beregning.linjer.map((l) => (
                <Typography key={l} sx={{ fontSize: 14, lineHeight: 1.55 }}>
                  <Rik tekst={l} />
                </Typography>
              ))}
              <Typography sx={{ fontSize: 13.5, lineHeight: 1.55, fontStyle: "italic", color: "text.secondary" }}>
                {MIGRENE_VEILEDNING.beregning.avslutning}
              </Typography>
            </Panel>

            <Panel tittel={MIGRENE_VEILEDNING.kontrollpunkter.tittel} farge={ROD} dark={dark} ikon={<ChecklistRoundedIcon fontSize="small" />}>
              <Punktliste punkter={MIGRENE_VEILEDNING.kontrollpunkter.punkter} />
            </Panel>

            <Panel tittel={MIGRENE_VEILEDNING.huske.tittel} farge={AMBRA} dark={dark} ikon={<PriorityHighRoundedIcon fontSize="small" />}>
              <Punktliste punkter={MIGRENE_VEILEDNING.huske.punkter} />
            </Panel>

            <Panel tittel={MIGRENE_VEILEDNING.tips.tittel} farge={GRONN} dark={dark} ikon={<TipsAndUpdatesRoundedIcon fontSize="small" />}>
              <Punktliste punkter={MIGRENE_VEILEDNING.tips.punkter} />
            </Panel>
          </Box>
        </>
      )}

      {visning === "refusjon" && (
        <Panel tittel={MIGRENE_REFUSJON.tittel} farge={LILLA} dark={dark} ikon={<GavelRoundedIcon fontSize="small" />}>
          <Box sx={{ overflowX: "auto" }}>
            <Box
              component="table"
              sx={{
                width: "100%",
                minWidth: 640,
                borderCollapse: "collapse",
                "& th": {
                  textAlign: "left",
                  px: 1.5,
                  py: 1,
                  fontSize: 11.5,
                  fontWeight: 800,
                  letterSpacing: 0.6,
                  textTransform: "uppercase",
                  color: "#fff",
                  backgroundColor: dark ? "#5B3FA8" : "#4F2D8C",
                },
                "& td": {
                  px: 1.5,
                  py: 1.25,
                  fontSize: 14,
                  lineHeight: 1.5,
                  verticalAlign: "top",
                  borderBottom: `1px solid ${alpha(LILLA, 0.3)}`,
                },
              }}
            >
              <thead>
                <tr>
                  {MIGRENE_REFUSJON.kolonner.map((k) => (
                    <th key={k} scope="col">
                      {k}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {MIGRENE_REFUSJON.rader.map((r) => (
                  <tr key={r.preparat}>
                    <th
                      scope="row"
                      style={{ background: "none", color: "inherit", textTransform: "none", letterSpacing: 0, fontSize: 14.5 }}
                    >
                      {r.preparat}
                      {"virkestoff" in r && (
                        <Typography component="div" sx={{ fontSize: 13, fontWeight: 400, color: "text.secondary" }}>
                          {r.virkestoff}
                        </Typography>
                      )}
                    </th>
                    <td style={{ fontWeight: 700, color: refusjonFarge(r.anfall.tone, dark) }}>{r.anfall.tekst}</td>
                    <td style={{ fontWeight: 700, color: refusjonFarge(r.forebyggende.tone, dark) }}>{r.forebyggende.tekst}</td>
                    <td>
                      {r.vilkar.map((v) => (
                        <div key={v}>{v}</div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        </Panel>
      )}

      <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 1, color: "text.secondary", fontSize: 12.5, lineHeight: 1.5 }}>
        <span>{MIGRENE_KILDER}</span>
        <em>{MIGRENE_EIER}</em>
      </Box>
    </Box>
  );
}

function refusjonFarge(tone: Tone | "dempet" | undefined, dark: boolean): string | undefined {
  if (!tone) return undefined;
  if (tone === "gul") return dark ? "#FBBF24" : "#B45309";
  if (tone === "gronn") return dark ? "#34D399" : "#047857";
  if (tone === "rod") return dark ? "#F87171" : "#B91C1C";
  return dark ? "#9CA3AF" : "#6B7280";
}
