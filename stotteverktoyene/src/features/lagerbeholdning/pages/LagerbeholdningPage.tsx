import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useOpenBeside } from "../../../app/splitBridge";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  Container,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  ListSubheader,
  Menu,
  MenuItem,
  Paper,
  Snackbar,
  Stack,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from "@mui/material";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import CallMergeIcon from "@mui/icons-material/CallMerge";
import ContentPasteIcon from "@mui/icons-material/ContentPaste";
import { alpha, createTheme, ThemeProvider, useTheme } from "@mui/material/styles";

import { pageFrameSx } from "../../../app/pageLayout";
import { maanedOgAar } from "../lib/aiPrompt";
import { hentOkt, lagreOkt, recordAv, tomOkt } from "../lib/okt";

/** Bredden (px) siden må ha for at innlesingspanelet skal ligge til venstre for resultatene. */
const TO_KOLONNER_FRA = 480;
import { FellesTekstDialog, type FellesPreparat } from "../components/FellesTekstDialog";
import { UttakListe } from "../components/UttakListe";
import { AccentSelection } from "../../../styles/AccentSelection";
import { erUttakshistorikk, erVarenr, finnAvvisteUttak, parseUttakInput, rensVarenavn } from "../lib/parse";
import {
  beregnVare,
  finnGruppeMaal,
  finnUlikeStyrker,
  formatDato,
  gruppeStyrke,
  fromDateInputValue,
  groupByVare,
  slaaSammenGrupper,
  navnLignerVirkestoff,
  doseTabellOk,
  doseUgyldig,
  parseDose,
  styrkeFaktor,
  toDateInputValue,
  type UlikStyrke,
  type VareBeregning,
  type VareMedlem,
} from "../lib/calc";
import {
  buildVirkestoffResolver,
  lastVarenrOppslag,
  type VarenrOppslag,
  type FestMed,
  type VirkestoffResolver,
} from "../lib/festVirkestoff";
import { useVnrAutoPaste } from "../../../shared/hooks/useVnrAutoPaste";
import { useAutoVnrPreference } from "../../../shared/hooks/useAutoVnrPreference";
import { loadMedicationItems } from "../../fest/components/MedicationSearch";
import { logAction, logItem } from "../../../shared/services/usage";
import {
  deriveFormuleringBase,
  formatPreparatForTemplate,
} from "../../standardtekster/utils/preparat";

const TEAL = "#0E9F8E";

// Gyldige varenumre i en sammenslått gruppe, uten duplikater.
const varenrIGruppe = (b: VareBeregning): string[] => [...new Set(b.members.map((m) => m.varenr).filter(erVarenr))];

// «2 varenr slått sammen» når gruppen har flere varenumre, ellers «2 preparater slått sammen».
const sammenslaattLabel = (b: VareBeregning): string => {
  const antallVnr = varenrIGruppe(b).length;
  return antallVnr >= 2 ? `${antallVnr} varenr slått sammen` : `${b.members.length} preparater slått sammen`;
};

// Overføring til standardtekster: tittelen brukes til å matche malen, og nøkkelen
// deles med StandardTekstPage via sessionStorage (samme mønster som OMEQ →
// standardtekst). Ved nok dekning (≥ terskel) tilbys disse malene.
const HAR_FATT_NOK_TITLE = "Hyppig uttak - Har fått nok til..";
const OVER_3_MND_TITLE = "Over 3 mnds bruk, nedjustere?";
const HYPPIG_UTTAK_KANSELLERE_TITLE = "Hyppig uttak - fått nok til - kansellere";
const NEDJUSTERING_TITLE = "Nedjustering - For mange pakninger ifht. dosering";
const LAGER_STANDARDTEKST_PREFILL_STORAGE_KEY = "standardtekster:lagerPrefill";
// Terskel (dager igjen) for å tilby overføring – samme som grønn fargekode.
const HAR_FATT_NOK_MIN_DAGER = 45;

// Måned + år fra "dekket til" som MM.YYYY, som DATO-tokenet rendrer som
// f.eks. "desember 2026".
const datoMndFromDate = (d: Date | null): string => {
  if (!d) return "";
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${mm}.${d.getFullYear()}`;
};

// Eksempel med datoer relativt til i dag, slik at det alltid gir fornuftige resultater.
const lagEksempel = (): string => {
  const linje = (dagerSiden: number, vnr: string, navn: string, pakke: string, antall: number, mengde: string) => {
    const d = new Date();
    d.setDate(d.getDate() - dagerSiden);
    const dato = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
    return `${dagerSiden} d. / ${dato} — ${vnr} — ${navn} — ${pakke} — ${antall} — ${mengde}`;
  };
  return [
    linje(84, "22293", "Norvasc tab 5 mg", "100 STK", 1, "100 STK"),
    linje(30, "22293", "Norvasc tab 5 mg", "100 STK", 1, "100 STK"),
    linje(12, "169052", "Pinex brusetab 500 mg", "20 STK", 5, "100 STK"),
  ].join("\n");
};

const formatTall = (n: number): string => {
  const rounded = Math.round(n * 100) / 100;
  return String(rounded).replace(".", ",");
};

// Utregningen som et regnestykke i to steg. Hvert ledd har en liten forklaring over verdien, så det
// går an å kontrollere tallene på et blikk.
function Ledd({
  label,
  verdi,
  kind,
  dark,
  fremhev,
}: {
  label: string;
  verdi: string;
  kind: StatusKind;
  dark: boolean;
  fremhev?: boolean;
}) {
  const c = STATUS_FARGER[kind];
  return (
    <Box
      sx={{
        borderRadius: "8px",
        px: 1.25,
        py: 0.75,
        minWidth: 0,
        backgroundColor: fremhev ? alpha(c.main, dark ? 0.14 : 0.09) : dark ? alpha("#fff", 0.05) : "#EEF3F3",
      }}
    >
      <Typography component="div" sx={{ fontSize: 11, lineHeight: "14px", color: "text.secondary" }}>
        {label}
      </Typography>
      <Typography
        component="div"
        sx={{
          fontSize: 15,
          lineHeight: "20px",
          fontWeight: fremhev ? 700 : 600,
          fontVariantNumeric: "tabular-nums",
          color: fremhev ? (dark ? c.dark : c.light) : "text.primary",
        }}
      >
        {verdi}
      </Typography>
    </Box>
  );
}

// Regnetegn og leddet etter det holdes sammen, så et tegn aldri blir stående alene på slutten av en linje.
function EtterTegn({ tegn, children }: { tegn: string; children: ReactNode }) {
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
      <Box component="span" aria-hidden sx={{ fontSize: 18, fontWeight: 500, color: "text.secondary" }}>
        {tegn}
      </Box>
      {children}
    </Box>
  );
}

function UtregningRad({ tittel, children }: { tittel: string; children: ReactNode }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: "88px minmax(0, 1fr)",
        columnGap: 1.5,
        rowGap: 0.5,
        alignItems: "center",
        "@container (max-width: 520px)": { gridTemplateColumns: "minmax(0, 1fr)" },
      }}
    >
      <Typography sx={{ fontSize: 12, fontWeight: 600, color: "text.secondary" }}>{tittel}</Typography>
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1 }}>{children}</Box>
    </Box>
  );
}

function Utregning({
  b,
  kind,
  dark,
  referansedato,
}: {
  b: VareBeregning;
  kind: StatusKind;
  dark: boolean;
  referansedato: Date;
}) {
  if (b.beholdning == null || b.dagligForbruk == null || b.forbrukSaLangt == null || b.dagerSidenForsteUttak == null) {
    return null;
  }
  const enhet = b.enhet || "enheter";
  const perDag = `${formatTall(b.dagligForbruk)} ${enhet}/dag`;
  const beholdning = `${formatTall(b.beholdning)} ${enhet}`;
  const tomt = b.beholdning <= 0 || b.dagerIgjen == null;
  return (
    <Box
      aria-label="Utregning"
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 1.25,
        borderRadius: "8px",
        border: 1,
        borderColor: "divider",
        px: 2,
        py: 1.5,
      }}
    >
      <Typography sx={{ fontSize: 13, fontWeight: 600 }}>Slik er det regnet</Typography>

      <UtregningRad tittel="Beholdning">
        <Ledd
          label={`Hentet totalt (${b.antallUttak} uttak)`}
          verdi={`${formatTall(b.totaltHentet)} ${enhet}`}
          kind={kind}
          dark={dark}
        />
        <EtterTegn tegn="−">
          <Ledd
            label={`Brukt: ${b.dagerSidenForsteUttak} dager × ${perDag}`}
            verdi={`${formatTall(b.forbrukSaLangt)} ${enhet}`}
            kind={kind}
            dark={dark}
          />
        </EtterTegn>
        <EtterTegn tegn="=">
          <Ledd label="Beholdning nå" verdi={beholdning} kind={kind} dark={dark} fremhev />
        </EtterTegn>
      </UtregningRad>

      {tomt ? (
        <UtregningRad tittel="Dager igjen">
          <Typography variant="body2" color="text.secondary">
            Beholdningen er brukt opp{b.dekketTil ? `, regnet til ${formatDato(b.dekketTil)}` : ""}.
          </Typography>
        </UtregningRad>
      ) : (
        <UtregningRad tittel="Dager igjen">
          <Ledd label="Beholdning nå" verdi={beholdning} kind={kind} dark={dark} />
          <EtterTegn tegn="÷">
            <Ledd label="Forbruk per dag" verdi={perDag} kind={kind} dark={dark} />
          </EtterTegn>
          <EtterTegn tegn="=">
            <Ledd label="Dager igjen" verdi={`${heleDager(b.dagerIgjen as number)} dager`} kind={kind} dark={dark} fremhev />
          </EtterTegn>
        </UtregningRad>
      )}

      <Typography variant="caption" color="text.secondary">
        Regnet fra første uttak {formatDato(b.forsteUttak)} til referansedato {formatDato(referansedato)}.
        {b.ikkeMed.annullerte > 0
          ? ` ${b.ikkeMed.annullerte === 1 ? "1 annullert uttak teller" : `${b.ikkeMed.annullerte} annullerte uttak teller`} ikke med.`
          : ""}
      </Typography>
    </Box>
  );
}

// Uttak i gruppa som ikke er med i beregningen (etter referansedatoen, eller uten dato/mengde).
const ikkeMedTekst = (b: VareBeregning): string => {
  const deler: string[] = [];
  const etter = b.ikkeMed.etterReferanse;
  if (etter.length > 0) {
    const datoer = etter.slice(0, 3).map((u) => formatDato(u.dato)).join(", ");
    deler.push(
      `${etter.length === 1 ? "1 uttak" : `${etter.length} uttak`} etter referansedatoen (${datoer}${etter.length > 3 ? " …" : ""}) er ikke med i beregningen.`,
    );
  }
  if (b.ikkeMed.utenData > 0) {
    deler.push(
      `${b.ikkeMed.utenData === 1 ? "1 uttak mangler" : `${b.ikkeMed.utenData} uttak mangler`} dato eller mengde og er ikke med.`,
    );
  }
  return deler.join(" ");
};

// Styrker regnes internt om til mg. Små verdier vises i mikrog (0,075 mg → 75 mikrog).
const visStyrke = (s: { verdi: number; enhet: string }): string =>
  s.enhet === "mg" && s.verdi < 1 ? `${formatTall(s.verdi * 1000)} mikrog` : `${formatTall(s.verdi)} ${s.enhet}`;

// «120 stk à 500 mg teller som 60 stk à 1000 mg.»
const ulikStyrkeTekst = ({ fra, til, faktor, hentet, enhet }: UlikStyrke): string => {
  const e = !enhet || /^(stk|boks|enpac|endose)$/i.test(enhet) ? "stk" : enhet.toLowerCase();
  if (faktor == null) {
    return `${visStyrke(fra)} og ${visStyrke(til)} kan ikke regnes om, så ${formatTall(hentet)} ${e} telles uten omregning.`;
  }
  const antall = hentet > 0 ? hentet : 1;
  return `${formatTall(antall)} ${e} à ${visStyrke(fra)} teller som ${formatTall(antall * faktor)} ${e} à ${visStyrke(til)}.`;
};

// Doseringsperioder. Ukentlig/månedlig/intervall-dosering regnes om til et
// gjennomsnittlig dagsforbruk (antall ÷ dager i perioden) som beregningen bruker.
// "egendefinert" lar brukeren oppgi et fritt intervall (hver N. dag/uke/måned).
const PERIODER = [
  { value: "dag", label: "per dag", dager: 1 },
  { value: "uke", label: "per uke", dager: 7 },
  { value: "2uker", label: "per 2 uker", dager: 14 },
  { value: "4uker", label: "per 4 uker", dager: 28 },
  { value: "maaned", label: "per måned", dager: 30 },
  { value: "varierende", label: "Varierende…", dager: null },
  { value: "egendefinert", label: "Annet intervall…", dager: null },
] as const;

type PeriodeValue = (typeof PERIODER)[number]["value"];

// Intervallene som vises i «Fast dose»-nedtrekket. «varierende» er nå et eget
// dosering-modusvalg (egen toggle), ikke et punkt i intervall-lista.
const FAST_PERIODER = PERIODER.filter((p) => p.value !== "varierende");

// Grunnperiode for varierende dosering: brukeren bygger flere linjer
// «N enheter × M dager i <uken/måneden>». Summen deles på grunnperiodens dager
// for å få snitt-dagsforbruk.
const VARIERENDE_GRUNN = [
  { value: "uke", selectLabel: "per uke", iLabel: "uken", dager: 7 },
  { value: "maaned", selectLabel: "per måned", iLabel: "måneden", dager: 30 },
] as const;

type VarierendeGrunn = (typeof VARIERENDE_GRUNN)[number]["value"];

type DoseLinje = { antall: string; dager: string };

// Sum av «antall × dager» over gyldige linjer, eller null hvis ingen gyldige.
const sumVarierendeDoser = (linjer: DoseLinje[]): number | null => {
  let sum = 0;
  let harGyldig = false;
  for (const l of linjer) {
    const a = parseDose(l.antall ?? "") ?? Number.NaN;
    const d = Number((l.dager ?? "").trim().replace(",", "."));
    if (Number.isFinite(a) && a > 0 && Number.isFinite(d) && d > 0) {
      sum += a * d;
      harGyldig = true;
    }
  }
  return harGyldig ? sum : null;
};

// Enhet for det egendefinerte intervallet: brukeren oppgir "hver N. <enhet>", og
// hver enhet tilsvarer et antall dager. Slik slipper man å regne om selv (f.eks.
// 2 uker = 14 dager eller 2 måneder = 60 dager).
const EGEN_ENHETER = [
  { value: "dag", label: "dag", dager: 1 },
  { value: "uke", label: "uke", dager: 7 },
  { value: "maaned", label: "måned", dager: 30 },
] as const;

type EgenEnhet = (typeof EGEN_ENHETER)[number]["value"];

// Antall dager i valgt periode. Returnerer null hvis egendefinert intervall ikke
// er oppgitt/gyldig, slik at beregningen lar være å regne ut dagsforbruk.
const periodeDager = (
  value: string,
  egendager: string,
  egenEnhet: EgenEnhet = "dag",
): number | null => {
  if (value === "egendefinert") {
    const n = Number(egendager.trim().replace(",", "."));
    if (!Number.isFinite(n) || n <= 0) return null;
    const enhetDager = EGEN_ENHETER.find((e) => e.value === egenEnhet)?.dager ?? 1;
    return n * enhetDager;
  }
  return PERIODER.find((p) => p.value === value)?.dager ?? 1;
};

// Standardtekstene som tilbys når dekningen er god nok. `label` brukes på knappene.
const STANDARDTEKSTER = [
  { title: HAR_FATT_NOK_TITLE, label: "Har fått nok til…", medDato: true },
  { title: OVER_3_MND_TITLE, label: "Over 3 mnds bruk", medDato: false },
  { title: HYPPIG_UTTAK_KANSELLERE_TITLE, label: "Hyppig uttak – kansellere", medDato: true },
  { title: NEDJUSTERING_TITLE, label: "Nedjustering – for mange pakninger", medDato: false },
] as const;

type StatusKind = "mangler" | "tom" | "rod" | "gul" | "gronn";

// Slår opp hvert preparat på varenummer i samme katalog som preparatsøket i Standardtekster,
// og faller tilbake på navnet fra lagerbeholdning hvis varenummeret ikke finnes der.
const slaaOppPreparater = async (
  medlemmer: Array<VareMedlem & { erFlytende?: boolean }>,
): Promise<Array<{ preparat: string; preparatKey: string; formulering: string }>> => {
  let meds: Awaited<ReturnType<typeof loadMedicationItems>> = [];
  try {
    meds = await loadMedicationItems();
  } catch {
    // Katalogen kunne ikke lastes – behold lagerbeholdning-navnene.
  }
  return medlemmer.map((m) => {
    let text = (m.varenavn ?? "").trim();
    let formulering = "";
    const vnr = (m.varenr ?? "").replace(/\D/g, "");
    let formatted = "";
    if (vnr) {
      const hit = meds.find((x) => String(x.farmaloggNumber ?? "").replace(/\D/g, "") === vnr);
      formatted = hit ? formatPreparatForTemplate(hit) : "";
      if (formatted) text = formatted;
      if (hit) formulering = deriveFormuleringBase(hit);
    }
    // Ingen katalogtreff: send navnet fra listen, men uten varenummer foran og pakning bakerst.
    if (!formatted) text = rensVarenavn(text, vnr);
    // Formulering utledes fra preparatnavnet hvis katalogen ikke ga treff.
    // Flytende preparat doseres i ml.
    if (m.erFlytende) formulering = "ml";
    else if (!formulering) formulering = deriveFormuleringBase({ name: text });
    return { preparat: text, preparatKey: (m.varenr ?? "").trim() || text, formulering };
  });
};

// Samme terskler som før: grønn ≥ 45 dager, gul 10–44, rød < 10 (tom er alltid rød).
const statusKind = (b: VareBeregning): StatusKind => {
  if (b.beholdning == null || b.dagerIgjen == null) return "mangler";
  if (b.beholdning <= 0) return "tom";
  if (b.dagerIgjen < 10) return "rod";
  if (b.dagerIgjen < HAR_FATT_NOK_MIN_DAGER) return "gul";
  return "gronn";
};

const STATUS_FARGER: Record<StatusKind, { main: string; light: string; dark: string }> = {
  mangler: { main: "#94A3A6", light: "#3A4D51", dark: "#CBD5D6" },
  tom: { main: "#DC2626", light: "#991B1B", dark: "#FCA5A5" },
  rod: { main: "#DC2626", light: "#991B1B", dark: "#FCA5A5" },
  gul: { main: "#F59E0B", light: "#8A4A07", dark: "#FCD34D" },
  gronn: { main: "#16A34A", light: "#14532D", dark: "#86EFAC" },
};

const dagTekst = (n: number): string => `${formatTall(n)} ${n === 1 ? "dag" : "dager"}`;

// Hele dager i visningen: «65,82 dager» sier ikke mer enn «65 dager», og tallet
// rundes ned så vi ikke lover mer dekning enn kunden har.
const heleDager = (n: number): number => Math.floor(Math.abs(n));

const statusTekst = (b: VareBeregning, kind: StatusKind): string => {
  if (kind === "mangler") return "Mangler dosering";
  const d = b.dagerIgjen as number;
  if (kind === "tom") {
    return heleDager(d) < 1 ? "Tom i dag" : `Tom for ${dagTekst(heleDager(d))} siden`;
  }
  return `${dagTekst(heleDager(d))} igjen`;
};

// Kort form til radene i oversikten. Hele teksten vises når du holder over.
const statusKort = (b: VareBeregning, kind: StatusKind): string => {
  if (kind === "mangler") return "Ingen dose";
  if (kind === "tom") return "Tom";
  return dagTekst(heleDager(b.dagerIgjen as number));
};

// Id på et preparat i en gruppe. Brukes når du velger hvilke som skal med i en tekst.
const medlemId = (b: VareBeregning, m: VareMedlem): string => `${b.key}::${m.varenr || m.varenavn}`;

// Kolonnene i oversikten. Smale vinduer mister først beholdningen (står i detaljene), og på
// telefonbredde blir hver rad to linjer.
const RAD_GRID = {
  display: "grid",
  alignItems: "center",
  columnGap: 1.25,
  px: 1.5,
  gridTemplateColumns: "100px minmax(0, 1fr) 124px 80px 76px 92px",
  "@container (max-width: 720px)": {
    columnGap: 1,
    gridTemplateColumns: "96px minmax(0, 1fr) 116px 72px 88px",
    "& [data-celle='beh']": { display: "none" },
  },
  "@container (max-width: 540px)": {
    gridTemplateColumns: "auto minmax(0, 1fr) auto",
    rowGap: 0.75,
    "& [data-celle='navn']": { gridColumn: "1 / 3", gridRow: 1 },
    "& [data-celle='akt']": { gridColumn: 3, gridRow: 1 },
    "& [data-celle='status']": { gridColumn: 1, gridRow: 2 },
    "& [data-celle='dose']": { gridColumn: 2, gridRow: 2 },
    "& [data-celle='dekk']": { gridColumn: 3, gridRow: 2 },
  },
} as const;

function StatusPill({
  label,
  kind,
  dark,
  title,
}: {
  label: string;
  kind: StatusKind;
  dark: boolean;
  /** Satt i oversikten, der pillen er tettere og viser kort tekst. */
  title?: string;
}) {
  const c = STATUS_FARGER[kind];
  return (
    <Box
      component="span"
      title={title}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: title ? 0.75 : 1,
        borderRadius: 999,
        px: title ? 1 : 1.5,
        py: title ? 0.25 : 0.5,
        fontSize: title ? 12.5 : 13,
        fontWeight: 600,
        whiteSpace: "nowrap",
        color: dark ? c.dark : c.light,
        backgroundColor: alpha(c.main, dark ? 0.18 : 0.12),
      }}
    >
      <Box
        component="span"
        sx={{
          width: 8,
          height: 8,
          borderRadius: "50%",
          boxSizing: "border-box",
          ...(kind === "mangler"
            ? { border: `2px solid ${dark ? c.dark : c.light}` }
            : { backgroundColor: c.main }),
        }}
      />
      {label}
    </Box>
  );
}

// Tidslinje fra første uttak til «dekket til», med markør for i dag.
function Tidslinje({
  b,
  kind,
  dark,
}: {
  b: VareBeregning;
  kind: StatusKind;
  dark: boolean;
}) {
  const c = STATUS_FARGER[kind];
  const brukt = b.dagerSidenForsteUttak ?? 0;
  const igjen = Math.max(b.dagerIgjen ?? 0, 0);
  const total = brukt + igjen;
  const tom = kind === "tom";
  const pct = tom || total <= 0 ? 100 : Math.min(100, Math.max(0, (brukt / total) * 100));
  return (
    <Box>
      <Box
        sx={{
          position: "relative",
          height: 20,
          fontSize: 12,
          color: "text.secondary",
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>{formatDato(b.forsteUttak)} · første uttak</span>
        {!tom && (
          <Box
            component="span"
            sx={{
              position: "absolute",
              left: `${pct}%`,
              transform: "translateX(-50%)",
              color: "text.primary",
              fontWeight: 600,
              display: { xs: "none", sm: "inline" },
            }}
          >
            I dag
          </Box>
        )}
        <span>{tom ? `I dag ${formatDato(b.dekketTil)}` : `${formatDato(b.dekketTil)} · dekket til`}</span>
      </Box>
      <Box
        role="img"
        aria-label={tom ? "Beholdningen er brukt opp" : `${formatTall(brukt)} av ${formatTall(total)} dager brukt`}
        sx={{
          display: "flex",
          height: 10,
          borderRadius: 5,
          overflow: "hidden",
          backgroundColor: alpha(c.main, dark ? 0.25 : 0.2),
        }}
      >
        {tom ? (
          <Box sx={{ flex: 1, backgroundColor: c.main }} />
        ) : (
          <>
            <Box sx={{ width: `${pct}%`, backgroundColor: dark ? "#52646A" : "#B9C6C8" }} />
            <Box sx={{ width: 2, backgroundColor: "text.primary" }} />
            <Box sx={{ flex: 1, backgroundColor: c.main }} />
          </>
        )}
      </Box>
    </Box>
  );
}

function ResultTile({
  label,
  value,
  suffix,
  kind,
  dark,
  small,
}: {
  label: string;
  value: string;
  suffix?: string;
  kind: StatusKind;
  dark: boolean;
  small?: boolean;
}) {
  const c = STATUS_FARGER[kind];
  return (
    <Box
      sx={{
        borderRadius: "8px",
        p: 2,
        backgroundColor: alpha(c.main, dark ? 0.14 : 0.09),
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ display: "block" }}>
        {label}
      </Typography>
      <Typography
        component="div"
        sx={{
          mt: 0.5,
          fontSize: small ? 20 : 28,
          lineHeight: "32px",
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
          color: dark ? c.dark : c.light,
        }}
      >
        {value}
        {suffix ? (
          <Box component="span" sx={{ fontSize: 14, fontWeight: 600, ml: 0.5 }}>
            {suffix}
          </Box>
        ) : null}
      </Typography>
    </Box>
  );
}

export default function LagerbeholdningPage() {
  const baseTheme = useTheme();
  const tealTheme = useMemo(
    () =>
      createTheme(baseTheme, {
        palette: { primary: baseTheme.palette.augmentColor({ color: { main: TEAL } }) },
        // Mindre avrunding enn resten av appen: boksene på denne siden skal ha
        // skarpere hjørner.
        shape: { borderRadius: 6 },
        components: {
          // Basistemaet hardkoder rosa hover/fokus på OutlinedInput. Overstyr til
          // sidens teal så feltene matcher resten av lagerbeholdning-siden.
          MuiOutlinedInput: {
            styleOverrides: {
              root: {
                borderRadius: 6,
                "&:hover .MuiOutlinedInput-notchedOutline": {
                  borderColor: alpha(TEAL, 0.6),
                },
                "&.Mui-focused .MuiOutlinedInput-notchedOutline": {
                  borderColor: TEAL,
                },
              },
            },
          },
        },
      }),
    [baseTheme],
  );

  const navigate = useNavigate();
  // I delt visning åpnes standardteksten i det andre vinduet, så beregningen blir stående.
  const openBeside = useOpenBeside();

  const eksempel = useMemo(() => lagEksempel(), []);
  // Innlimt tekst og doser huskes i fanen (sessionStorage) mens du er innom Standardtekster og tilbake.
  const [okt] = useState(() => hentOkt());
  const [input, setInput] = useState(() => (typeof okt?.input === "string" ? okt.input : ""));
  const [referansedatoInput, setReferansedatoInput] = useState(() =>
    typeof okt?.referansedato === "string" && okt.referansedato
      ? okt.referansedato
      : toDateInputValue(new Date()),
  );
  // Hvilken knapp vi holder på å åpne standardtekst for (viser spinner på riktig
  // knapp mens preparat-katalogen slås opp). Nøkkel = `${b.key}::${maltittel}`
  // slik at kun den klikkede knappen spinner når et kort har flere maler.
  const [openingStandardtekstKey, setOpeningStandardtekstKey] = useState<string | null>(null);
  const [doseByVare, setDoseByVare] = useState<Record<string, string>>(() => recordAv<string>(okt?.doseByVare));
  const [periodeByVare, setPeriodeByVare] = useState<Record<string, PeriodeValue>>(() =>
    recordAv<PeriodeValue>(okt?.periodeByVare),
  );
  const [egendagerByVare, setEgendagerByVare] = useState<Record<string, string>>(() =>
    recordAv<string>(okt?.egendagerByVare),
  );
  const [egenEnhetByVare, setEgenEnhetByVare] = useState<Record<string, EgenEnhet>>(() =>
    recordAv<EgenEnhet>(okt?.egenEnhetByVare),
  );
  // Varierende dosering: liste av «antall × dager»-linjer + valgt grunnperiode.
  const [doseLinjerByVare, setDoseLinjerByVare] = useState<Record<string, DoseLinje[]>>(() =>
    recordAv<DoseLinje[]>(okt?.doseLinjerByVare),
  );
  const [varierendeGrunnByVare, setVarierendeGrunnByVare] = useState<Record<string, VarierendeGrunn>>(() =>
    recordAv<VarierendeGrunn>(okt?.varierendeGrunnByVare),
  );
  const [doseEnhetByVare, setDoseEnhetByVare] = useState<Record<string, "ml" | "mg">>(() =>
    recordAv<"ml" | "mg">(okt?.doseEnhetByVare),
  );
  const [styrkeByVare, setStyrkeByVare] = useState<Record<string, string>>(() => recordAv<string>(okt?.styrkeByVare));
  // Manuell sammenslåing: gruppenøkkel → gruppa den er slått inn i.
  const [sammenslaing, setSammenslaing] = useState<Record<string, string>>(() => recordAv<string>(okt?.sammenslaing));
  const [showHelp, setShowHelp] = useState(false);
  const [openHistorikk, setOpenHistorikk] = useState<Record<string, boolean>>({});
  // Utregningen er skjult til brukeren ber om å se den, så kortene ikke blir lange.
  const [openUtregning, setOpenUtregning] = useState<Record<string, boolean>>({});
  const [sortering, setSortering] = useState<"navn" | "hastegrad">("navn");
  // Meny for «Svar til kunde» i hurtigoversikten og «Flere valg» på kortene.
  const [svarMeny, setSvarMeny] = useState<{ anchor: HTMLElement; b: VareBeregning } | null>(null);
  // Slått sammen gruppe: velg hvilket preparat som skal med i standardteksten.
  const [velgPreparat, setVelgPreparat] = useState<{
    b: VareBeregning;
    title: string;
    medDato: boolean;
    valgt: string[];
  } | null>(null);
  // «Lag AI-prompt»: hvilken standardtekst og hvilke preparater dialogen starter med.
  const [fellesTekst, setFellesTekst] = useState<{ title: string; valgt: string[] } | null>(null);
  const [flereMeny, setFlereMeny] = useState<{ anchor: HTMLElement; key: string } | null>(null);
  // Uttak som er tatt ut av beregningen (id-er). Linjene blir stående i listen og kan gjenopprettes.
  const [fjernede, setFjernede] = useState<ReadonlySet<string>>(
    () => new Set(Array.isArray(okt?.fjernede) ? okt.fjernede.filter((id): id is string => typeof id === "string") : []),
  );
  // Rå tekst i stedet for uttakslisten, for å rette opp innlimt tekst for hånd.
  const [redigerTekst, setRedigerTekst] = useState(false);
  // Bare når siden er så smal at kolonnene må stables (telefonbredde) ligger innlesingspanelet over
  // resultatene og foldes sammen etter innliming. Måles på selve siden, ikke vinduet, slik at det
  // også stemmer i delt visning.
  const rammeRef = useRef<HTMLDivElement>(null);
  const [smal, setSmal] = useState(false);
  useLayoutEffect(() => {
    const el = rammeRef.current;
    if (!el) return;
    const mal = () => setSmal(el.clientWidth < TO_KOLONNER_FRA);
    mal();
    const observer = new ResizeObserver(mal);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const [sammenfoldet, setSammenfoldet] = useState(false);
  const autoSammenfoldetRef = useRef(false);
  // Legemiddelkort: åpne/lukkede. Standard er åpne ved få legemidler og lukkede ved mange.
  const [kortApen, setKortApen] = useState<Record<string, boolean>>({});
  const [angre, setAngre] = useState<{ ids: string[]; tekst: string } | null>(null);

  // Auto-lim inn: kopier uttakshistorikk i Reks og alt-tab tilbake – blokken
  // limes automatisk inn når feltet er aktivt, uten manuell Ctrl+V.
  const [isUttakFocused, setIsUttakFocused] = useState(false);
  const [autoPasteUttak, setAutoPasteUttak] = useAutoVnrPreference("lagerbeholdning");

  // Godtar kun tekst som faktisk inneholder minst én tolkbar uttakslinje, slik at
  // urelatert utklippstavleinnhold ikke limes inn ved et uhell.
  const extractUttakBlock = useCallback((text: string): string => {
    const trimmed = text.trim();
    if (!trimmed || !erUttakshistorikk(trimmed)) return "";
    return trimmed;
  }, []);

  // Innliming som ikke ser ut som uttakshistorikk (f.eks. bare et varenummer) avvises med en melding.
  const [limFeil, setLimFeil] = useState(false);
  const avvisInnliming = useCallback(() => setLimFeil(true), []);

  // Etter en innliming flyttes fokus til første doseringsfelt, så neste steg
  // (oppgi dosering) er klart uten ekstra klikk. Settes ved innliming, utføres
  // i en effekt når resultatkortene (og dermed dose-inputene) er rendret.
  const doseInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingDoseFocusRef = useRef(false);
  const uttakInputRef = useRef<HTMLTextAreaElement | null>(null);

  const appendUttak = useCallback((text: string) => {
    setInput((prev) => {
      if (!text || prev.includes(text)) return prev;
      return prev.trim() ? `${prev.trim()}\n${text}` : text;
    });
    pendingDoseFocusRef.current = true;
  }, []);

  useVnrAutoPaste({
    enabled: autoPasteUttak,
    isFocused: isUttakFocused,
    onVnr: appendUttak,
    extract: extractUttakBlock,
  });

  // Ctrl + V uten fokus i et felt limer uttakene rett inn. Innliming i felt (dose, dato,
  // tekstfeltene) gjør det de alltid har gjort.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const mal = e.target as HTMLElement | null;
      if (mal?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      const tekst = e.clipboardData?.getData("text") ?? "";
      const blokk = extractUttakBlock(tekst);
      if (!blokk) {
        if (tekst.trim()) avvisInnliming();
        return;
      }
      e.preventDefault();
      setLimFeil(false);
      appendUttak(blokk);
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  }, [extractUttakBlock, appendUttak, avvisInnliming]);

  const referansedato = useMemo(
    () => fromDateInputValue(referansedatoInput) ?? new Date(),
    [referansedatoInput],
  );

  // Virkestoff og ATC slås opp i en liten ferdig bygd indeks på varenummer (≈350 kB). Hele
  // FEST-katalogen (≈2,5 MB) lastes bare når et uttak mangler varenummer eller ikke finnes i
  // indeksen. Til oppslagene er klare grupperes det per varenummer.
  const [varenrOppslag, setVarenrOppslag] = useState<VarenrOppslag | null>(null);
  const [indeksFerdig, setIndeksFerdig] = useState(false);
  const [festResolver, setFestResolver] = useState<VirkestoffResolver | null>(null);
  const festStartetRef = useRef(false);
  useEffect(() => {
    let cancelled = false;
    lastVarenrOppslag()
      .then((oppslag) => {
        if (!cancelled) setVarenrOppslag(() => oppslag);
      })
      .catch(() => {
        /* Uten indeks brukes FEST direkte (se under). */
      })
      .finally(() => {
        if (!cancelled) setIndeksFerdig(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);
  const resolver = useMemo<VirkestoffResolver | null>(() => {
    if (!varenrOppslag && !festResolver) return null;
    return (navn, varenr) =>
      (varenr ? (varenrOppslag?.(varenr) ?? null) : null) ?? festResolver?.(navn, varenr) ?? null;
  }, [varenrOppslag, festResolver]);

  const uttakAlle = useMemo(() => {
    const antall = new Map<string, number>();
    return parseUttakInput(input).map((u) => {
      const base = `${u.datoText}|${u.varenr ?? ""}|${u.varenavn}|${u.mengde ?? ""}|${u.annullert ? 1 : 0}`;
      const n = antall.get(base) ?? 0;
      antall.set(base, n + 1);
      return { ...u, id: `${base}#${n}` };
    });
  }, [input]);
  const uttak = useMemo(
    () => uttakAlle.filter((u) => !u.id || !fjernede.has(u.id)),
    [uttakAlle, fjernede],
  );
  // Linjer som ikke kunne tolkes, og uttak som mangler dato/mengde, er ikke med i beregningen.
  const avvisteLinjer = useMemo(() => finnAvvisteUttak(input), [input]);
  const ufullstendige = useMemo(
    () => uttakAlle.filter((u) => (!u.id || !fjernede.has(u.id)) && (u.dato == null || u.mengde == null)),
    [uttakAlle, fjernede],
  );
  const [visAvviste, setVisAvviste] = useState(false);
  // FEST lastes først når indeksen ikke kjenner alle varenummerne i innlimingen.
  useEffect(() => {
    if (!indeksFerdig || festStartetRef.current || uttakAlle.length === 0) return;
    const mangler = uttakAlle.some((u) => !(u.varenr && varenrOppslag?.(u.varenr)));
    if (!mangler) return;
    festStartetRef.current = true;
    import("../../fest/meds.json")
      .then((mod) => {
        const meds = ((mod as { default?: FestMed[] }).default ?? mod) as FestMed[];
        setFestResolver(() => buildVirkestoffResolver(meds));
      })
      .catch(() => {
        /* Fallback til varenr-gruppering hvis katalogen ikke kan lastes. */
      });
  }, [indeksFerdig, uttakAlle, varenrOppslag]);
  // Alle uttak (også fjernede) gruppert til visning i listen til venstre.
  const grupperAlle = useMemo(() => groupByVare(uttakAlle, resolver), [uttakAlle, resolver]);
  const grupperAuto = useMemo(() => groupByVare(uttak, resolver), [uttak, resolver]);
  const grupper = useMemo(
    () => slaaSammenGrupper(grupperAuto, sammenslaing),
    [grupperAuto, sammenslaing],
  );

  const beregninger = useMemo<VareBeregning[]>(() => {
    const result: VareBeregning[] = [];
    for (const [key, gruppe] of grupper.entries()) {
      const periode = periodeByVare[key] ?? "dag";

      const styrkeRaw = styrkeByVare[key]?.trim().replace(",", ".");
      const styrkeNum = styrkeRaw ? Number(styrkeRaw) : null;
      const styrkeOverride = styrkeNum != null && Number.isFinite(styrkeNum) ? styrkeNum : null;

      let dose: number | null;
      let dager: number | null;

      if (periode === "varierende") {
        // Sum av alle dose-linjer over grunnperioden → snitt-dagsforbruk via
        // beregnVare (dose = ukes-/måneds-sum, periodeDager = grunnperiodens dager).
        const grunn = varierendeGrunnByVare[key] ?? "uke";
        dager = VARIERENDE_GRUNN.find((g) => g.value === grunn)?.dager ?? 7;
        dose = sumVarierendeDoser(doseLinjerByVare[key] ?? []);
      } else {
        const doseNum = parseDose(doseByVare[key] ?? "");
        dose = doseNum != null && doseNum > 0 ? doseNum : null;
        dager = periodeDager(periode, egendagerByVare[key] ?? "", egenEnhetByVare[key] ?? "dag");
      }

      result.push(
        beregnVare(key, gruppe, referansedato, {
          dose,
          doseEnhet: doseEnhetByVare[key] ?? "ml",
          styrkeOverride,
          periodeDager: dager ?? 0,
        }),
      );
    }
    return result.sort((a, b) => a.varenavn.localeCompare(b.varenavn, "nb"));
  }, [grupper, doseByVare, periodeByVare, egendagerByVare, egenEnhetByVare, doseLinjerByVare, varierendeGrunnByVare, doseEnhetByVare, styrkeByVare, referansedato]);

  // Når en innliming nettopp skjedde og det finnes minst ett resultat, flytt
  // fokus til første doseringsfelt (dose-inputene rendres først nå).
  // Visningsrekkefølge: alfabetisk (standard) eller etter hastegrad – de som er
  // tomme eller snart tomme først, og de uten dosering sist.
  const visning = useMemo<VareBeregning[]>(() => {
    if (sortering === "navn") return beregninger;
    return [...beregninger].sort((a, b) => {
      const da = a.dagerIgjen ?? Number.POSITIVE_INFINITY;
      const db = b.dagerIgjen ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return a.varenavn.localeCompare(b.varenavn, "nb");
    });
  }, [beregninger, sortering]);

  useEffect(() => {
    if (!pendingDoseFocusRef.current || visning.length === 0) return;
    const el = doseInputRefs.current[visning[0].key];
    if (el) {
      el.focus();
      pendingDoseFocusRef.current = false;
    }
  }, [visning]);

  // Husk innlimt tekst og doser i denne fanen. Uten innlimt tekst finnes det ingenting å huske.
  useEffect(() => {
    if (!input.trim()) {
      tomOkt();
      return;
    }
    lagreOkt({
      input,
      referansedato: referansedatoInput,
      doseByVare,
      periodeByVare,
      egendagerByVare,
      egenEnhetByVare,
      doseLinjerByVare,
      varierendeGrunnByVare,
      doseEnhetByVare,
      styrkeByVare,
      sammenslaing,
      fjernede: [...fjernede],
    });
  }, [
    input,
    referansedatoInput,
    doseByVare,
    periodeByVare,
    egendagerByVare,
    egenEnhetByVare,
    doseLinjerByVare,
    varierendeGrunnByVare,
    doseEnhetByVare,
    styrkeByVare,
    sammenslaing,
    fjernede,
  ]);

  const resetAll = useCallback(() => {
    tomOkt();
    setInput("");
    setKortApen({});
    setSammenfoldet(false);
    setDoseByVare({});
    setPeriodeByVare({});
    setEgendagerByVare({});
    setEgenEnhetByVare({});
    setDoseLinjerByVare({});
    setVarierendeGrunnByVare({});
    setDoseEnhetByVare({});
    setStyrkeByVare({});
    setSammenslaing({});
    setOpenHistorikk({});
    setOpenUtregning({});
    setFjernede(new Set());
    setRedigerTekst(false);
    setAngre(null);
    setReferansedatoInput(toDateInputValue(new Date()));
  }, []);

  const endreUttak = useCallback((ids: string[], fjern: boolean) => {
    setFjernede((prev) => {
      const neste = new Set(prev);
      for (const id of ids) {
        if (fjern) neste.add(id);
        else neste.delete(id);
      }
      return neste;
    });
  }, []);

  // Tar et helt legemiddel (også slått sammen) ut av beregningen, med mulighet til å angre.
  const fjernLegemiddel = (b: VareBeregning) => {
    const ids = (grupper.get(b.key)?.uttak ?? []).map((u) => u.id).filter((id): id is string => Boolean(id));
    if (ids.length === 0) return;
    endreUttak(ids, true);
    setAngre({ ids, tekst: `${b.varenavn} er fjernet fra beregningen.` });
  };

  // Åpner en standardtekst (matchet på tittel) med preparat forhåndsutfylt. `medDato` styrer om måneden fra "dekket til" sendes med
  // (kun relevant for "Har fått nok til.." som har et DATO-token).
  const openStandardtekst = useCallback(
    async (
      b: VareBeregning,
      templateTitle: string,
      medDato: boolean,
      medlemmer?: Array<VareMedlem & { erFlytende?: boolean }>,
    ) => {
      setOpeningStandardtekstKey(`${b.key}::${templateTitle}`);

      const valgte: Array<VareMedlem & { erFlytende?: boolean }> = medlemmer?.length
        ? medlemmer
        : [{ varenr: b.varenr ?? "", varenavn: b.varenavn ?? "" }];

      const preparater = await slaaOppPreparater(
        valgte.map((m) => ({ ...m, erFlytende: m.erFlytende ?? b.erFlytende })),
      );
      const [forste, ...ekstra] = preparater;

      const payload = {
        requestId: Date.now(),
        templateTitle,
        preparat: forste.preparat,
        preparatKey: forste.preparatKey,
        // Ytterligere preparater når flere er valgt i en sammenslått gruppe.
        ekstraPreparater: ekstra,
        datoInput: medDato ? datoMndFromDate(b.dekketTil) : "",
        // Dagsforbruk (ANT) – tomt hvis dosering ikke er oppgitt.
        antall: b.dagligForbruk != null && b.dagligForbruk > 0 ? formatTall(b.dagligForbruk) : "",
        formulering: forste.formulering,
      };

      try {
        sessionStorage.setItem(
          LAGER_STANDARDTEKST_PREFILL_STORAGE_KEY,
          JSON.stringify(payload),
        );
      } catch {
        // ignore
      }

      setOpeningStandardtekstKey(null);
      // Bare malens tittel logges, aldri legemiddelnavn eller tall fra listen.
      void logItem("lagerbeholdning", "view", `standardtekst_${templateTitle}`, `Standardtekst fra lager: ${templateTitle}`);
      if (!openBeside("/standardtekster", { lagerPrefill: payload })) {
        navigate("/standardtekster", { state: { lagerPrefill: payload } });
      }
    },
    [navigate, openBeside],
  );

  // Standardtekst kan inneholde flere preparater – også ulike legemidler. Finnes det
  // mer enn ett å velge mellom (flere i gruppa, eller flere grønne legemidler),
  // får brukeren velge hvilke som skal med. Det klikkede legemidlet er forhåndsvalgt.
  const startStandardtekst = useCallback(
    (b: VareBeregning, templateTitle: string, medDato: boolean) => {
      const andreGronne = beregninger.filter((g) => g.key !== b.key && statusKind(g) === "gronn");
      if (b.members.length > 1 || andreGronne.length > 0) {
        setVelgPreparat({
          b,
          title: templateTitle,
          medDato,
          valgt: b.members.map((m) => medlemId(b, m)),
        });
      } else {
        void openStandardtekst(b, templateTitle, medDato);
      }
    },
    [beregninger, openStandardtekst],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e as any).isComposing) return;

      // Ctrl+S (Windows) / Cmd+S (Mac) -> fokuser Uttakshistorikk-feltet.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        setSammenfoldet(false);
        const el = uttakInputRef.current;
        if (el) {
          el.focus();
          el.select();
        }
        return;
      }

      if (e.key !== "Escape") return;
      e.preventDefault();
      resetAll();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [resetAll]);

  const dark = baseTheme.palette.mode === "dark";
  const harInput = input.trim().length > 0;
  const visListe = harInput && uttakAlle.length > 0 && !redigerTekst;
  const harResultat = visning.length > 0;
  // Fra tre legemidler vises de som lave rader i én oversikt, og detaljene åpnes i raden. Færre
  // vises som åpne kort.
  const visOversikt = visning.length >= 3;
  // Preparatene som kan stå i en felles tekst: samme grense som for «Svar».
  const fellesValg = beregninger.flatMap((g) =>
    statusKind(g) === "gronn" ? g.members.map((m) => ({ g, m, id: medlemId(g, m) })) : [],
  );
  const fellesPreparater: FellesPreparat[] = fellesValg.flatMap(({ g, m, id }) =>
    g.dekketTil ? [{ id, navn: m.varenavn, dekketTil: g.dekketTil }] : [],
  );
  const hentFellesNavn = async (): Promise<Record<string, string>> => {
    const treff = await slaaOppPreparater(fellesValg.map(({ g, m }) => ({ ...m, erFlytende: g.erFlytende })));
    return Object.fromEntries(fellesValg.map((v, i) => [v.id, treff[i].preparat]));
  };
  // Enter eller pil ned/opp i et dosefelt hopper til neste/forrige legemiddel, så du kan taste doser
  // nedover uten mus. Legemidler uten dosefelt (varierende dose) hoppes over.
  const hoppTilDose = (
    e: { key: string; nativeEvent: { isComposing: boolean }; preventDefault(): void; currentTarget: HTMLElement },
    key: string,
  ) => {
    const steg = e.key === "Enter" || e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!steg || e.nativeEvent.isComposing) return;
    const naa = visning.findIndex((v) => v.key === key);
    for (let i = naa + steg; i >= 0 && i < visning.length; i += steg) {
      const el = doseInputRefs.current[visning[i].key];
      if (!el) continue;
      e.preventDefault();
      el.focus();
      el.select();
      return;
    }
    if (e.key === "Enter") e.currentTarget.blur();
  };
  const panelLukket = smal && harResultat && sammenfoldet;
  useEffect(() => {
    if (!harResultat) {
      autoSammenfoldetRef.current = false;
      return;
    }
    if (smal && !autoSammenfoldetRef.current) {
      autoSammenfoldetRef.current = true;
      setSammenfoldet(true);
    }
  }, [harResultat, smal]);

  const kortErApent = (key: string) => kortApen[key] ?? !visOversikt;
  const settAlleKort = (apen: boolean) =>
    setKortApen(Object.fromEntries(visning.map((v) => [v.key, apen])));
  const byttKort = (key: string) => setKortApen((prev) => ({ ...prev, [key]: !(prev[key] ?? !visOversikt) }));

  const limInnFraUtklippstavle = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const blokk = extractUttakBlock(text);
      if (blokk) appendUttak(blokk);
      else uttakInputRef.current?.focus();
    } catch {
      uttakInputRef.current?.focus();
    }
  };

  // Teller hver gang en lagerliste blir analysert (uten å logge innholdet).
  const harLoggetAnalyseRef = useRef(typeof okt?.input === "string" && okt.input.trim().length > 0);
  useEffect(() => {
    if (!harResultat) {
      harLoggetAnalyseRef.current = false;
      return;
    }
    if (harLoggetAnalyseRef.current) return;
    harLoggetAnalyseRef.current = true;
    void logAction("lagerbeholdning", "analyse");
  }, [harResultat]);

  const doseSuffix = (b: VareBeregning, periode: PeriodeValue): string => {
    const enhet = b.erFlytende && (doseEnhetByVare[b.key] ?? "ml") === "mg" ? "mg" : b.enhet || "enheter";
    const per =
      periode === "egendefinert"
        ? "/intervall"
        : (PERIODER.find((p) => p.value === periode)?.label ?? "per dag").replace(/^per /, "/");
    return `${enhet}${per}`;
  };

  return (
    <ThemeProvider theme={tealTheme}>
      <AccentSelection />
      <Box
        sx={(theme) => ({
          position: "fixed",
          inset: 0,
          zIndex: -1,
          pointerEvents: "none",
          background:
            theme.palette.mode === "dark"
              ? "linear-gradient(160deg, rgba(14,159,142,0.10) 0%, rgba(14,159,142,0.04) 100%)"
              : "linear-gradient(160deg, rgba(14,159,142,0.08) 0%, rgba(14,159,142,0.03) 100%)",
        })}
      />
      <Container maxWidth={false} sx={pageFrameSx}>
        <Box
          sx={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            mb: 2.5,
            gap: 2,
            flexWrap: "wrap",
          }}
        >
          <Box>
            <Typography variant="h1" sx={{ m: 0 }}>
              Beregning av lagerbeholdning
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Regn ut beholdning og dekning fra uttakshistorikken til kunden.
            </Typography>
          </Box>

          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flexWrap: "wrap" }}>
            <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
              <strong>Lim inn</strong>: Ctrl + V · <strong>Nullstill</strong>: Escape
            </Typography>

            <Button
              variant="outlined"
              color="inherit"
              size="small"
              onClick={() => setShowHelp((v) => !v)}
              endIcon={showHelp ? <ExpandLessIcon /> : <ExpandMoreIcon />}
              sx={{ textTransform: "none", borderRadius: "6px", borderColor: "divider" }}
            >
              {showHelp ? "Skjul bruksanvisning" : "Bruksanvisning"}
            </Button>
          </Box>
        </Box>

        <Collapse in={showHelp} timeout="auto" unmountOnExit>
          <Paper variant="outlined" sx={{ mb: 2.5, p: 2.5, borderRadius: "10px" }}>
            <Typography variant="subtitle1" sx={{ mb: 1 }}>
              Slik bruker du lagerberegneren
            </Typography>
            <List dense disablePadding>
              {[
                "Lim inn uttakshistorikken – én linje per uttak (dager, dato, varenr, varenavn, pakker, mengde).",
                "Flere varer kan limes inn samtidig – preparater med samme virkestoff, styrke og form slås sammen (ulike merkenavn og pakningsstørrelser teller som ett).",
                "Oppgi dosering per preparat. Velg «Fast dose» for lik mengde med jevne mellomrom (f.eks. 1 per uke), eller «Annet intervall…» for skjeve intervaller (f.eks. hver 3. dag).",
                "Velg «Varierende dose» når mengden endrer seg gjennom uka eller måneden (f.eks. Marevan) – da legger du inn én linje per dosenivå. Alt regnes om til et gjennomsnittlig dagsforbruk.",
                "Beholdning = totalt hentet − dagsforbruk × dager siden første uttak.",
                "«Dekket til» = referansedato + dager igjen.",
              ].map((text) => (
                <ListItem key={text} disableGutters>
                  <ListItemIcon sx={{ minWidth: 20, color: "text.secondary" }}>
                    <FiberManualRecordIcon sx={{ fontSize: 8 }} />
                  </ListItemIcon>
                  <ListItemText
                    primary={text}
                    primaryTypographyProps={{ variant: "body2", color: "text.secondary" }}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        </Collapse>

        <Box ref={rammeRef} sx={{ containerType: "inline-size", width: "100%" }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1fr)",
            gap: 2,
            alignItems: "start",
            // To kolonner så lenge det går. Panelet til venstre vokser med bredden.
            [`@container (min-width: ${TO_KOLONNER_FRA}px)`]: {
              gridTemplateColumns: "minmax(190px, 220px) minmax(0, 1fr)",
            },
            "@container (min-width: 720px)": {
              gridTemplateColumns: "minmax(240px, 270px) minmax(0, 1fr)",
              gap: 3,
            },
            "@container (min-width: 1100px)": {
              gridTemplateColumns: "minmax(280px, 320px) minmax(0, 1fr)",
            },
          }}
        >
          {/* Venstre: innlesing */}
          <Paper
            component="aside"
            aria-label="Innlesing"
            variant="outlined"
            sx={{
              p: { xs: 2, md: 2.5 },
              borderRadius: "10px",
              display: "flex",
              flexDirection: "column",
              gap: 2,
              [`@container (min-width: ${TO_KOLONNER_FRA}px)`]: { position: "sticky", top: 16 },
            }}
          >
            <Box sx={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 1 }}>
              <Typography sx={{ fontSize: 15, fontWeight: 600, whiteSpace: "nowrap" }}>Uttakshistorikk</Typography>
              {uttakAlle.length > 0 && (
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: "nowrap" }}>
                  {fjernede.size > 0
                    ? `${uttak.length} av ${uttakAlle.length} uttak`
                    : `${uttakAlle.length} uttak`}
                </Typography>
              )}
              {smal && harResultat && (
                <Button
                  size="small"
                  variant="text"
                  color="inherit"
                  aria-expanded={!panelLukket}
                  onClick={() => setSammenfoldet((v) => !v)}
                  endIcon={panelLukket ? <ExpandMoreIcon /> : <ExpandLessIcon />}
                  sx={{ textTransform: "none", minWidth: 0, px: 0.75, fontSize: 12.5, ml: "auto" }}
                >
                  {panelLukket ? "Vis uttak" : "Skjul"}
                </Button>
              )}
            </Box>

            {limFeil && (
              <Alert severity="warning" onClose={() => setLimFeil(false)} sx={{ fontSize: 13 }}>
                Dette ser ikke ut som uttakshistorikk. Kopier uttakslinjene fra Reks (dato, varenr, navn, pakker og mengde), ikke bare varenummeret.
              </Alert>
            )}

            <Collapse in={!panelLukket} timeout="auto" sx={{ mt: panelLukket ? -2 : 0 }}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>

            {uttakAlle.length > 0 && (
              <Button
                size="small"
                variant="text"
                color="inherit"
                onClick={() => setRedigerTekst((v) => !v)}
                sx={{ textTransform: "none", alignSelf: "flex-start", mt: -1, mb: -0.5, px: 0.75, fontSize: 12.5 }}
              >
                {redigerTekst ? "Ferdig – vis liste" : "Rediger som tekst"}
              </Button>
            )}
            {visListe && (
              <>
                <UttakListe
                  grupper={grupperAlle}
                  fjernede={fjernede}
                  referansedato={referansedato}
                  onEndre={endreUttak}
                />
                <TextField
                  inputRef={uttakInputRef}
                  value=""
                  onChange={() => {}}
                  placeholder="Lim inn flere uttak her (Ctrl + V)"
                  multiline
                  minRows={2}
                  fullWidth
                  onPaste={(e) => {
                    e.preventDefault();
                    const blokk = extractUttakBlock(e.clipboardData.getData("text"));
                    if (blokk) {
                      setLimFeil(false);
                      appendUttak(blokk);
                    } else avvisInnliming();
                  }}
                  onFocus={() => setIsUttakFocused(true)}
                  onBlur={() => setIsUttakFocused(false)}
                  InputProps={{ sx: { fontSize: 12.5, borderRadius: "6px" } }}
                  inputProps={{ "aria-label": "Lim inn flere uttak" }}
                  sx={{ "& fieldset": { borderStyle: "dashed" } }}
                />
              </>
            )}
            {!visListe && (
            <TextField
              placeholder={eksempel}
              inputRef={uttakInputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onPaste={(e) => {
                if (!extractUttakBlock(e.clipboardData.getData("text"))) {
                  e.preventDefault();
                  avvisInnliming();
                  return;
                }
                setLimFeil(false);
                pendingDoseFocusRef.current = true;
              }}
              onFocus={() => setIsUttakFocused(true)}
              onBlur={() => setIsUttakFocused(false)}
              multiline
              minRows={harInput ? 6 : 8}
              maxRows={14}
              fullWidth
              InputProps={{ sx: { fontSize: 13, borderRadius: "6px" } }}
              inputProps={{ "aria-label": "Uttakshistorikk" }}
            />
            )}


            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
              <Typography sx={{ fontSize: 14, fontWeight: 500 }}>Auto-lim inn</Typography>
              <Tooltip title="Når feltet er aktivt, limes kopiert uttakshistorikk automatisk inn.">
                <Switch
                  checked={autoPasteUttak}
                  onChange={(e) => setAutoPasteUttak(e.target.checked)}
                  inputProps={{ "aria-label": "Auto-lim inn" }}
                />
              </Tooltip>
            </Box>

            <Box sx={{ height: 1, backgroundColor: "divider" }} />

            <TextField
              label="Referansedato"
              type="date"
              value={referansedatoInput}
              onChange={(e) => setReferansedatoInput(e.target.value)}
              InputLabelProps={{ shrink: true }}
              InputProps={{ sx: { borderRadius: "6px" } }}
              fullWidth
            />

            <Button
              variant="outlined"
              color="inherit"
              startIcon={<RestartAltIcon />}
              onClick={resetAll}
              sx={{ textTransform: "none", borderRadius: "6px", height: 44, fontWeight: 600, borderColor: "divider" }}
            >
              Nullstill alt
            </Button>
            <Typography variant="caption" color="text.secondary" sx={{ mt: -0.5, lineHeight: 1.4 }}>
              Uttakene og dosene huskes bare i denne fanen, i opptil 30 minutter. Nullstill alt fjerner dem med en gang.
            </Typography>
              </Box>
            </Collapse>
          </Paper>

          {/* Høyre: resultater */}
          <Box component="main" sx={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            {(avvisteLinjer.length > 0 || ufullstendige.length > 0) && (
              <Box
                role="alert"
                sx={{
                  borderRadius: "8px",
                  px: 2,
                  py: 1.25,
                  border: `1px solid ${alpha("#F5A623", 0.55)}`,
                  backgroundColor: alpha("#F5A623", dark ? 0.12 : 0.1),
                }}
              >
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
                  <Typography variant="body2" sx={{ flex: "1 1 320px" }}>
                    <strong>
                      {avvisteLinjer.length + ufullstendige.length === 1
                        ? "1 uttak er ikke med i beregningen."
                        : `${avvisteLinjer.length + ufullstendige.length} uttak er ikke med i beregningen.`}
                    </strong>{" "}
                    {avvisteLinjer.length > 0 &&
                      `${avvisteLinjer.length} kunne ikke tolkes. `}
                    {ufullstendige.length > 0 &&
                      `${ufullstendige.length} mangler dato eller mengde. `}
                    Beholdningen kan bli for høy eller lav, så sjekk linjene.
                  </Typography>
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    onClick={() => setVisAvviste((v) => !v)}
                    sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px" }}
                  >
                    {visAvviste ? "Skjul linjene" : "Vis linjene"}
                  </Button>
                </Box>
                <Collapse in={visAvviste} unmountOnExit>
                  <Box component="ul" sx={{ m: 0, mt: 1, pl: 2.5, fontSize: 12.5 }}>
                    {[...avvisteLinjer, ...ufullstendige.map((u) => u.raw)].map((linje, i) => (
                      <li key={i} style={{ overflowWrap: "anywhere" }}>
                        {linje.replace(/\s+/g, " ").trim().slice(0, 160)}
                      </li>
                    ))}
                  </Box>
                </Collapse>
              </Box>
            )}
            {!harResultat ? (
              harInput && uttakAlle.length > 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Alle uttak er fjernet fra beregningen. Ta dem med igjen i listen til venstre.
                </Typography>
              ) : harInput ? (
                <Typography variant="body2" color="error">
                  Klarte ikke å tolke noen uttakslinjer. Sjekk at hver linje har dato, varenummer og
                  mengde.
                </Typography>
              ) : (
                <Paper
                  variant="outlined"
                  sx={{
                    borderRadius: "10px",
                    px: { xs: 2, md: 4 },
                    py: { xs: 3, md: 5 },
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "stretch",
                    gap: 3,
                    textAlign: "center",
                  }}
                >
                  <Box>
                    <Typography variant="h2" sx={{ m: 0, fontSize: 22, fontWeight: 600 }}>
                      Start med å lime inn uttakshistorikken
                    </Typography>
                    <Typography
                      variant="body1"
                      color="text.secondary"
                      sx={{ mt: 1, mx: "auto", maxWidth: 640 }}
                    >
                      Preparater med samme virkestoff og styrke slås sammen automatisk, og du ser hvor
                      lenge kunden har nok.
                    </Typography>
                  </Box>
                  <Box
                    sx={{
                      width: "100%",
                      border: "2px dashed",
                      borderColor: alpha(TEAL, 0.5),
                      borderRadius: "10px",
                      py: 3.5,
                      px: 2,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 1.25,
                      backgroundColor: alpha(TEAL, dark ? 0.06 : 0.04),
                    }}
                  >
                    <ContentPasteIcon sx={{ fontSize: 30, color: dark ? "#5FD3C6" : "#0B7F72" }} />
                    <Typography sx={{ fontSize: 17, fontWeight: 600 }}>Trykk Ctrl + V her på siden</Typography>
                    <Typography variant="body2" color="text.secondary">
                      Kopier uttakshistorikken fra Reks, eller lim inn fra utklippstavlen med knappen.
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 1.5, mt: 0.5 }}>
                      <Button
                        variant="contained"
                        disableElevation
                        startIcon={<ContentPasteIcon />}
                        onClick={limInnFraUtklippstavle}
                        sx={{ textTransform: "none", borderRadius: "6px", height: 42, fontWeight: 600 }}
                      >
                        Lim inn fra utklippstavle
                      </Button>
                      <Button
                        variant="text"
                        onClick={() => {
                          setInput(eksempel);
                          pendingDoseFocusRef.current = true;
                        }}
                        sx={{ textTransform: "none", fontWeight: 600 }}
                      >
                        Sett inn eksempel
                      </Button>
                    </Box>
                  </Box>
                  <Box
                    component="ol"
                    sx={{
                      listStyle: "none",
                      m: 0,
                      p: 0,
                      width: "100%",
                      display: "grid",
                      // Tre steg ved siden av hverandre så lenge det er plass; kortene krymper heller enn å stables.
                      gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                      gap: 2,
                      textAlign: "left",
                      [`@container (max-width: ${TO_KOLONNER_FRA - 1}px)`]: { gridTemplateColumns: "minmax(0, 1fr)" },
                    }}
                  >
                    {[
                      {
                        t: "Lim inn",
                        d: "Kopier fra Reks og trykk Ctrl + V hvor som helst på siden, eller slå på auto-lim inn.",
                      },
                      {
                        t: "Oppgi dosering",
                        d: "Fast eller varierende dose per legemiddel. Ulik styrke kan slås sammen og regnes om.",
                      },
                      {
                        t: "Svar kunden",
                        d: "Ved 45 dagers dekning eller mer åpnes standardtekst med preparat og dosering utfylt.",
                      },
                    ].map((steg, i) => (
                      <Box
                        component="li"
                        key={steg.t}
                        sx={{
                          borderRadius: "8px",
                          p: { xs: 1.5, md: 2.5 },
                          display: "flex",
                          flexDirection: "column",
                          gap: 1.25,
                          backgroundColor: alpha(TEAL, dark ? 0.1 : 0.06),
                        }}
                      >
                        <Box
                          sx={{
                            width: 32,
                            height: 32,
                            borderRadius: "50%",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontWeight: 700,
                            color: dark ? "#5FD3C6" : "#0B7F72",
                            backgroundColor: alpha(TEAL, dark ? 0.22 : 0.16),
                          }}
                        >
                          {i + 1}
                        </Box>
                        <Typography sx={{ fontSize: 15, fontWeight: 600 }}>{steg.t}</Typography>
                        <Typography variant="body2" color="text.secondary">
                          {steg.d}
                        </Typography>
                      </Box>
                    ))}
                  </Box>
                </Paper>
              )
            ) : (
              <>
                <Box
                  sx={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 1.5,
                  }}
                >
                  <Typography variant="h2" sx={{ m: 0, fontSize: 18, fontWeight: 600, flex: "1 1 auto" }}>
                    {visning.length} {visning.length === 1 ? "legemiddel" : "legemidler"}
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={sortering}
                    aria-label="Sortering"
                    onChange={(_e, val) => {
                      if (val) setSortering(val);
                    }}
                    sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.75, py: 0.5 } }}
                  >
                    <ToggleButton value="navn">Navn</ToggleButton>
                    <Tooltip title="Tomme og snart tomme legemidler øverst">
                      <ToggleButton value="hastegrad">Hastegrad</ToggleButton>
                    </Tooltip>
                  </ToggleButtonGroup>
                  {visning.length > 1 && (
                    <Button
                      size="small"
                      variant="text"
                      color="inherit"
                      onClick={() => settAlleKort(!visning.every((v) => kortErApent(v.key)))}
                      sx={{ textTransform: "none", fontWeight: 600 }}
                    >
                      {visning.every((v) => kortErApent(v.key)) ? "Lukk alle" : "Åpne alle"}
                    </Button>
                  )}
                  {visning.length > 1 && (
                    <Tooltip
                      title={
                        fellesPreparater.length > 1
                          ? "Én felles tekst når preparatene er dekket til ulike datoer"
                          : `Krever minst to preparater med ${HAR_FATT_NOK_MIN_DAGER} dager eller mer`
                      }
                    >
                      <span>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<AutoAwesomeOutlinedIcon />}
                          disabled={fellesPreparater.length < 2}
                          onClick={() =>
                            setFellesTekst({ title: HAR_FATT_NOK_TITLE, valgt: fellesPreparater.map((p) => p.id) })
                          }
                          sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px" }}
                        >
                          Lag AI-prompt
                        </Button>
                      </span>
                    </Tooltip>
                  )}
                </Box>

                {/* Fra tre legemidler ligger alle i én ramme, med én lav rad hver. */}
                <Box
                  sx={
                    visOversikt
                      ? {
                          border: 1,
                          borderColor: "divider",
                          borderRadius: "10px",
                          overflow: "hidden",
                          backgroundColor: "background.paper",
                          containerType: "inline-size",
                        }
                      : { display: "contents" }
                  }
                >
                {visOversikt && (
                  <Box
                    aria-hidden
                    sx={{
                      "@container (max-width: 540px)": { display: "none" },
                      backgroundColor: dark ? alpha("#fff", 0.05) : "#F1F5F5",
                    }}
                  >
                    <Box sx={{ ...RAD_GRID, py: 0.75, fontSize: 12, fontWeight: 600, color: "text.secondary" }}>
                      <span>Igjen</span>
                      <span>Legemiddel</span>
                      <span>Dose</span>
                      <Box component="span" data-celle="beh" sx={{ textAlign: "right" }}>
                        Beholdning
                      </Box>
                      <Box component="span" sx={{ textAlign: "right" }}>
                        Dekket til
                      </Box>
                      <span />
                    </Box>
                  </Box>
                )}
                {visning.map((b) => {
                  const key = b.key;
                  const kind = statusKind(b);
                  const c = STATUS_FARGER[kind];
                  const accent = c.main;
                  const doseEnhet = b.erFlytende ? doseEnhetByVare[key] ?? "ml" : "ml";
                  const mgModus = b.erFlytende && doseEnhet === "mg";
                  const styrkeVisning =
                    styrkeByVare[key] ?? (b.styrkeMgPerMl != null ? formatTall(b.styrkeMgPerMl) : "");
                  const periode = periodeByVare[key] ?? "dag";
                  const erEgendefinert = periode === "egendefinert";
                  const erVarierende = periode === "varierende";
                  const varierendeLinjer = doseLinjerByVare[key] ?? [{ antall: "", dager: "" }];
                  const varierendeGrunn = varierendeGrunnByVare[key] ?? "uke";
                  const varierendeGrunnInfo =
                    VARIERENDE_GRUNN.find((g) => g.value === varierendeGrunn) ?? VARIERENDE_GRUNN[0];
                  const visDagsrate =
                    b.dagligForbruk != null && (mgModus || periode !== "dag");
                  const harBeholdning = b.beholdning != null;
                  const tom = kind === "tom";
                  const gruppeNavn = (k: string) =>
                    grupperAuto.get(k)?.uttak.find((u) => u.varenavn)?.varenavn ?? k;
                  const innslatt = [...grupperAuto.keys()].filter(
                    (k) => k !== key && finnGruppeMaal(grupperAuto, sammenslaing, k) === key,
                  );
                  const ulikeStyrker = finnUlikeStyrker(grupperAuto, innslatt, key, referansedato);
                  const kandidater = beregninger.filter((o) => o.key !== key);

                  // Forslag om sammenslåing: samme virkestoff (ATC). Gruppa med lavest
                  // styrke slås inn i den med høyest (10 mg inn i 20 mg), og forslaget
                  // vises på begge kortene med tydelig retning. Dosen angis da i
                  // målgruppas styrke.
                  let forslag: {
                    gjest: string;
                    vert: string;
                    tekst: string;
                    knapp: string;
                    usikker: boolean;
                    ulikStyrke: boolean;
                  } | null = null;
                  if (!b.merged) {
                    const denne = grupper.get(key);
                    const denneStyrke = denne ? gruppeStyrke(denne) : null;
                    for (const o of kandidater) {
                      if (o.merged) continue;
                      const annen = grupper.get(o.key);
                      const annenStyrke = annen ? gruppeStyrke(annen) : null;
                      // Samme ATC, eller (reserve) bare ett av kortene mangler ATC fordi FEST ikke
                      // kjenner preparatet: da kreves lik enhet og at navnet ligner virkestoffet.
                      const sammeAtc = Boolean(b.atc) && o.atc === b.atc;
                      const ukjent = b.atc && !o.atc ? o : !b.atc && o.atc ? b : null;
                      const kjent = ukjent === o ? b : o;
                      const navnetPasser =
                        !sammeAtc &&
                        ukjent != null &&
                        Boolean(kjent.virkestoff) &&
                        navnLignerVirkestoff(ukjent.varenavn, kjent.virkestoff ?? "") &&
                        denneStyrke != null &&
                        annenStyrke != null &&
                        denneStyrke.enhet === annenStyrke.enhet;
                      if (!sammeAtc && !navnetPasser) continue;
                      const denneErGjest =
                        denneStyrke && annenStyrke && denneStyrke.verdi !== annenStyrke.verdi
                          ? denneStyrke.verdi < annenStyrke.verdi
                          : key > o.key;
                      const gjestKey = denneErGjest ? key : o.key;
                      const vertKey = denneErGjest ? o.key : key;
                      const gjestG = denneErGjest ? denne : annen;
                      const vertG = denneErGjest ? annen : denne;
                      const gjestNavn = denneErGjest ? b.varenavn : o.varenavn;
                      const vertNavn = denneErGjest ? o.varenavn : b.varenavn;
                      const gS = gjestG ? gruppeStyrke(gjestG) : null;
                      const vS = vertG ? gruppeStyrke(vertG) : null;
                      const faktor = gjestG && vertG ? styrkeFaktor(gjestG, vertG) : 1;
                      const omregning =
                        faktor !== 1 && gS && vS
                          ? `1 stk à ${visStyrke(gS)} teller som ${formatTall(faktor)} stk à ${visStyrke(vS)}. Dosen angis i ${visStyrke(vS)}.`
                          : "Samme styrke og form, så forbruket ikke telles to ganger.";
                      forslag = {
                        gjest: gjestKey,
                        vert: vertKey,
                        tekst: denneErGjest
                          ? `Slå inn i ${vertNavn}. ${omregning}`
                          : `${gjestNavn} kan slås inn her. ${omregning}`,
                        knapp: denneErGjest ? "Slå inn i " + (vS ? `${visStyrke(vS)}` : "den andre") : "Slå inn her",
                        usikker: !sammeAtc,
                        ulikStyrke: faktor !== 1,
                      };
                      break;
                    }
                  }

                  const metaDeler = [
                    !b.merged && b.virkestoff ? b.virkestoff.charAt(0).toUpperCase() + b.virkestoff.slice(1) : null,
                    b.atc ? `ATC ${b.atc}` : null,
                    !b.merged && erVarenr(b.varenr) ? `Varenr ${b.varenr}` : null,
                    b.merged && varenrIGruppe(b).length > 0 ? `Varenr ${varenrIGruppe(b).join(", ")}` : null,
                    `${b.antallUttak} uttak`,
                    `${formatTall(b.totaltHentet)}${b.enhet ? ` ${b.enhet}` : ""} hentet`,
                    b.sisteUttak ? `siste ${formatDato(b.sisteUttak)}` : null,
                  ].filter(Boolean);

                  const apen = kortErApent(key);
                  const manglerUttak = b.ikkeMed.etterReferanse.length > 0 || b.ikkeMed.utenData > 0;
                  const slaaSammenOgFjern = (
                    <>
                      {kandidater.length > 0 && (
                        <Tooltip title="Slå sammen med et annet legemiddel, f.eks. samme virkestoff i annen styrke eller fra annen produsent">
                          <Button
                            variant="outlined"
                            size="small"
                            startIcon={<CallMergeIcon />}
                            aria-label={`Slå sammen ${b.varenavn} med et annet legemiddel`}
                            onClick={(e) => setFlereMeny({ anchor: e.currentTarget, key })}
                            sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px", height: 36 }}
                          >
                            Slå sammen
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip title="Fjern fra beregningen">
                        <IconButton
                          aria-label={`Fjern ${b.varenavn} fra beregningen`}
                          onClick={() => fjernLegemiddel(b)}
                          sx={{ border: 1, borderColor: "divider", borderRadius: "6px", height: 36, width: 36 }}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </>
                  );

                  return (
                    <Paper
                      key={key}
                      component="section"
                      aria-label={b.varenavn}
                      variant="outlined"
                      sx={
                        visOversikt
                          ? {
                              containerType: "inline-size",
                              border: 0,
                              borderTop: 1,
                              borderColor: "divider",
                              borderRadius: 0,
                              backgroundColor: apen ? alpha(TEAL, dark ? 0.07 : 0.035) : "transparent",
                            }
                          : {
                              p: { xs: 2, md: 3 },
                              containerType: "inline-size",
                              borderRadius: "10px",
                              borderLeft: `4px solid ${accent}`,
                              display: "flex",
                              flexDirection: "column",
                              gap: 2.5,
                            }
                      }
                    >
                      {visOversikt ? (
                        <Box
                          // Hele raden kan klikkes, utenom knappene og feltet rundt dosen. Tastatur og
                          // skjermleser bruker knappen med navnet.
                          onClick={(e) => {
                            if (!(e.target as HTMLElement).closest("button, [data-celle='dose']")) byttKort(key);
                          }}
                          sx={{
                            ...RAD_GRID,
                            py: 0.5,
                            minHeight: 42,
                            fontSize: 13,
                            fontVariantNumeric: "tabular-nums",
                            cursor: "pointer",
                            "&:hover": { backgroundColor: alpha(TEAL, dark ? 0.1 : 0.05) },
                          }}
                        >
                          <Box data-celle="status">
                            <StatusPill label={statusKort(b, kind)} title={statusTekst(b, kind)} kind={kind} dark={dark} />
                          </Box>
                          <Box data-celle="navn" sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
                            <Box
                              component="button"
                              type="button"
                              aria-expanded={apen}
                              onClick={() => byttKort(key)}
                              sx={{
                                minWidth: 0,
                                p: 0,
                                border: 0,
                                background: "none",
                                color: "text.primary",
                                font: "inherit",
                                fontWeight: 600,
                                lineHeight: 1.3,
                                textAlign: "left",
                                cursor: "pointer",
                                borderRadius: "4px",
                                "&:focus-visible": { outline: `2px solid ${TEAL}`, outlineOffset: 2 },
                              }}
                            >
                              {b.varenavn}
                            </Box>
                            {b.merged && (
                              <Tooltip
                                title={`${sammenslaattLabel(b)}${varenrIGruppe(b).length >= 2 ? `: ${varenrIGruppe(b).join(", ")}` : ""}`}
                              >
                                <Chip
                                  size="small"
                                  label={varenrIGruppe(b).length >= 2 ? `${varenrIGruppe(b).length} varenr` : "Slått sammen"}
                                  sx={{ height: 20, flex: "none", fontSize: 11, fontWeight: 600, backgroundColor: alpha(TEAL, dark ? 0.25 : 0.14) }}
                                />
                              </Tooltip>
                            )}
                            {ulikeStyrker.length > 0 && (
                              <Tooltip title={ulikeStyrker.map(ulikStyrkeTekst).join(" ")}>
                                <Chip
                                  size="small"
                                  icon={<WarningAmberIcon />}
                                  label="Ulike styrker"
                                  sx={{
                                    height: 22,
                                    flex: "none",
                                    fontWeight: 600,
                                    border: `1px solid ${alpha("#F5A623", 0.55)}`,
                                    backgroundColor: alpha("#F5A623", dark ? 0.18 : 0.16),
                                    "& .MuiChip-icon": { fontSize: 15, color: dark ? "#F5A623" : "#9A5B00" },
                                  }}
                                />
                              </Tooltip>
                            )}
                            {forslag && (
                              <Tooltip title="Kan slås sammen med et annet legemiddel. Åpne raden for å se forslaget.">
                                <CallMergeIcon
                                  aria-label="Kan slås sammen"
                                  sx={{ fontSize: 17, flex: "none", color: dark ? "#5FD3C6" : "#0B7F72" }}
                                />
                              </Tooltip>
                            )}
                            {manglerUttak && (
                              <Tooltip title={ikkeMedTekst(b)}>
                                <WarningAmberIcon aria-label={ikkeMedTekst(b)} sx={{ fontSize: 17, flex: "none", color: "#F5A623" }} />
                              </Tooltip>
                            )}
                          </Box>
                          <Box data-celle="dose" sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0, cursor: "default" }}>
                            {erVarierende ? (
                              <Box component="span" sx={{ color: "text.secondary" }}>
                                Varierende dose
                              </Box>
                            ) : (
                              <>
                                <TextField
                                  size="small"
                                  placeholder="Dose"
                                  value={doseByVare[key] ?? ""}
                                  // Bare tall, maks 100. Ugyldig tasting eller innliming ignoreres.
                                  onChange={(e) => {
                                    const verdi = e.target.value;
                                    if (!doseTabellOk(verdi)) return;
                                    setDoseByVare((prev) => ({ ...prev, [key]: verdi }));
                                  }}
                                  inputRef={(el: HTMLInputElement | null) => {
                                    doseInputRefs.current[key] = el;
                                  }}
                                  onKeyDown={(e) => hoppTilDose(e, key)}
                                  error={doseUgyldig(doseByVare[key])}
                                  title={
                                    doseUgyldig(doseByVare[key])
                                      ? "Skriv et tall fra 0 til 100, f.eks. 1, 0,5, 1x3 eller 1-0-1"
                                      : undefined
                                  }
                                  inputProps={{
                                    inputMode: "decimal",
                                    maxLength: 9,
                                    "aria-label": `Dose for ${b.varenavn}`,
                                  }}
                                  sx={{
                                    width: 60,
                                    flex: "none",
                                    "& .MuiOutlinedInput-root": { borderRadius: "6px" },
                                    "& .MuiOutlinedInput-root.Mui-error fieldset": { borderColor: "error.main" },
                                    "& input": { py: 0.5, px: 0.75, fontSize: 13, fontWeight: 600, textAlign: "center" },
                                    "& input::placeholder": { fontSize: 12, fontWeight: 400, opacity: 0.6 },
                                  }}
                                />
                                <Box
                                  component="span"
                                  title={doseSuffix(b, periode)}
                                  sx={{ color: "text.secondary", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}
                                >
                                  {doseSuffix(b, periode)}
                                </Box>
                              </>
                            )}
                          </Box>
                          <Box data-celle="beh" sx={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            {b.beholdning != null ? `${formatTall(b.beholdning)}${b.enhet ? ` ${b.enhet}` : ""}` : "–"}
                          </Box>
                          <Box data-celle="dekk" title="Dekket til" sx={{ textAlign: "right", whiteSpace: "nowrap" }}>
                            {b.dekketTil ? formatDato(b.dekketTil) : "–"}
                          </Box>
                          <Box data-celle="akt" sx={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 0.5 }}>
                            {kind === "gronn" && (
                              <Button
                                size="small"
                                variant="outlined"
                                endIcon={<KeyboardArrowDownIcon />}
                                aria-label={`Svar til kunde om ${b.varenavn}`}
                                onClick={(e) => setSvarMeny({ anchor: e.currentTarget, b })}
                                sx={{
                                  textTransform: "none",
                                  fontWeight: 600,
                                  borderRadius: "6px",
                                  py: 0.125,
                                  px: 1,
                                  minWidth: 0,
                                  "& .MuiButton-endIcon": { ml: 0.25, mr: -0.5 },
                                  borderColor: alpha(STATUS_FARGER.gronn.main, 0.5),
                                  color: dark ? STATUS_FARGER.gronn.dark : STATUS_FARGER.gronn.light,
                                }}
                              >
                                Svar
                              </Button>
                            )}
                            <ExpandMoreIcon
                              aria-hidden
                              sx={{
                                fontSize: 22,
                                color: "text.secondary",
                                transition: "transform 0.2s",
                                transform: apen ? "rotate(180deg)" : "none",
                              }}
                            />
                          </Box>
                        </Box>
                      ) : (
                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          alignItems: "flex-start",
                          justifyContent: "space-between",
                          gap: 1.5,
                        }}
                      >
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1.75, minWidth: 0 }}>
                          <Box
                            sx={{
                              width: 44,
                              height: 44,
                              flex: "none",
                              borderRadius: "8px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: dark ? c.dark : c.light,
                              backgroundColor: alpha(accent, dark ? 0.18 : 0.12),
                            }}
                          >
                            <Inventory2OutlinedIcon />
                          </Box>
                          <Box sx={{ minWidth: 0 }}>
                            <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                              <Typography variant="h3" sx={{ m: 0, fontSize: 19, lineHeight: "24px", fontWeight: 600 }}>
                                {b.varenavn}
                              </Typography>
                              {b.merged ? (
                                <Chip
                                  size="small"
                                  label={sammenslaattLabel(b)}
                                  sx={{
                                    height: 22,
                                    fontWeight: 600,
                                    color: dark ? c.dark : c.light,
                                    backgroundColor: alpha(accent, dark ? 0.18 : 0.12),
                                  }}
                                />
                              ) : null}
                              {ulikeStyrker.length > 0 && (
                                <Chip
                                  size="small"
                                  icon={<WarningAmberIcon />}
                                  label="Ulike styrker"
                                  sx={{
                                    height: 22,
                                    flex: "none",
                                    fontWeight: 600,
                                    border: `1px solid ${alpha("#F5A623", 0.55)}`,
                                    backgroundColor: alpha("#F5A623", dark ? 0.18 : 0.16),
                                    "& .MuiChip-icon": { fontSize: 15, color: dark ? "#F5A623" : "#9A5B00" },
                                  }}
                                />
                              )}
                            </Box>
                            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, fontSize: 13 }}>
                              {metaDeler.join(" · ")}
                            </Typography>
                            {!kortErApent(key) && (
                              <Typography variant="body2" sx={{ mt: 0.5, fontSize: 13, fontWeight: 600 }}>
                                {b.beholdning != null
                                  ? `Beholdning ${formatTall(b.beholdning)}${b.enhet ? ` ${b.enhet}` : ""}${b.dekketTil ? ` · dekket til ${formatDato(b.dekketTil)}` : ""}`
                                  : "Mangler dosering"}
                                {forslag ? " · kan slås sammen" : ""}
                              </Typography>
                            )}
                          </Box>
                        </Box>
                        <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                          <Tooltip title={kortErApent(key) ? "Lukk kortet" : "Åpne kortet"}>
                            <IconButton
                              aria-label={kortErApent(key) ? `Lukk ${b.varenavn}` : `Åpne ${b.varenavn}`}
                              aria-expanded={kortErApent(key)}
                              onClick={() => setKortApen((prev) => ({ ...prev, [key]: !kortErApent(key) }))}
                              sx={{ border: 1, borderColor: "divider", borderRadius: "6px", height: 36, width: 36 }}
                            >
                              <ExpandMoreIcon
                                sx={{
                                  transition: "transform 0.2s",
                                  transform: kortErApent(key) ? "rotate(180deg)" : "none",
                                }}
                              />
                            </IconButton>
                          </Tooltip>
                          <StatusPill label={statusTekst(b, kind)} kind={kind} dark={dark} />
                          {slaaSammenOgFjern}
                        </Box>
                      </Box>
                      )}

                      <Collapse in={apen} timeout="auto" unmountOnExit={visOversikt}>
                      <Box
                        sx={{ display: "flex", flexDirection: "column", gap: 2.5, ...(visOversikt ? { px: 2, pt: 1, pb: 2.5 } : {}) }}
                      >
                      {visOversikt && (
                        <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1, mb: -1 }}>
                          <Typography variant="body2" color="text.secondary" sx={{ flex: "1 1 240px", minWidth: 0, fontSize: 13 }}>
                            {metaDeler.join(" · ")}
                          </Typography>
                          {slaaSammenOgFjern}
                        </Box>
                      )}
                      {ulikeStyrker.length > 0 && (
                        <Alert
                          severity="warning"
                          role="status"
                          sx={{ borderRadius: "8px", border: `1px solid ${alpha("#F5A623", 0.55)}`, "& .MuiAlert-message": { flex: 1 } }}
                        >
                          <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.25 }}>
                            <Box sx={{ flex: "1 1 260px" }}>
                              <strong>Ulike styrker er slått sammen.</strong>
                              {ulikeStyrker.map((u) => (
                                <Box key={u.key}>{ulikStyrkeTekst(u)}</Box>
                              ))}
                              <Box>Dosen gjelder {visStyrke(ulikeStyrker[0].til)}.</Box>
                            </Box>
                            <Button
                              variant="outlined"
                              color="inherit"
                              size="small"
                              onClick={() =>
                                setSammenslaing((prev) => {
                                  const next = { ...prev };
                                  for (const u of ulikeStyrker) delete next[u.key];
                                  return next;
                                })
                              }
                              sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px", height: 36 }}
                            >
                              Del opp igjen
                            </Button>
                          </Box>
                        </Alert>
                      )}
                      {kind === "gronn" && (
                        <Box
                          sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 1.25,
                            borderRadius: "8px",
                            px: 1.75,
                            py: 1.25,
                            border: `1px solid ${alpha(TEAL, 0.3)}`,
                            backgroundColor: alpha(TEAL, dark ? 0.12 : 0.07),
                          }}
                        >
                          <Typography
                            sx={{ fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", color: dark ? "#5FD3C6" : "#0B6B60" }}
                          >
                            Svar til kunde
                          </Typography>
                          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                            {STANDARDTEKSTER.map(({ title, label, medDato }) => {
                              const busyAny = Boolean(openingStandardtekstKey?.startsWith(`${key}::`));
                              const busy = openingStandardtekstKey === `${key}::${title}`;
                              return (
                                <Button
                                  key={title}
                                  variant="outlined"
                                  size="small"
                                  onClick={() => startStandardtekst(b, title, medDato)}
                                  disabled={busyAny}
                                  startIcon={
                                    busy ? (
                                      <CircularProgress size={16} color="inherit" />
                                    ) : (
                                      <DescriptionOutlinedIcon />
                                    )
                                  }
                                  sx={{
                                    textTransform: "none",
                                    fontWeight: 600,
                                    borderRadius: "6px",
                                    height: 36,
                                    backgroundColor: "background.paper",
                                    borderColor: alpha(TEAL, 0.45),
                                    color: dark ? "#5FD3C6" : "#0B6B60",
                                    "&:hover": { borderColor: TEAL },
                                  }}
                                >
                                  {label}
                                </Button>
                              );
                            })}
                          </Box>
                        </Box>
                      )}

                      {b.merged ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                          <Typography variant="caption" color="text.secondary">
                            Slått sammen ({b.members.length}):
                          </Typography>
                          {b.members.map((m) => (
                            <Chip
                              key={m.varenr || m.varenavn}
                              size="small"
                              variant="outlined"
                              label={
                                erVarenr(m.varenr) ? `${m.varenavn} · ${m.varenr}` : m.varenavn
                              }
                              sx={{ maxWidth: "100%" }}
                            />
                          ))}
                        </Box>
                      ) : null}

                      {innslatt.length > 0 ? (
                        <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
                          {innslatt.map((k) => (
                            <Chip
                              key={k}
                              size="small"
                              variant="outlined"
                              label={`Manuelt slått inn: ${gruppeNavn(k)}`}
                              onDelete={() =>
                                setSammenslaing((prev) => {
                                  const next = { ...prev };
                                  delete next[k];
                                  return next;
                                })
                              }
                              sx={{ maxWidth: "100%" }}
                            />
                          ))}
                        </Box>
                      ) : null}

                      {forslag && (
                        <Box
                          role="note"
                          sx={{
                            display: "flex",
                            flexWrap: "wrap",
                            alignItems: "center",
                            gap: 1.5,
                            borderRadius: "8px",
                            px: 2,
                            py: 1.25,
                            border: `1px solid ${alpha(TEAL, 0.3)}`,
                            backgroundColor: alpha(TEAL, dark ? 0.12 : 0.07),
                          }}
                        >
                          <CallMergeIcon sx={{ color: dark ? "#5FD3C6" : "#0B7F72" }} />
                          <Typography variant="body2" sx={{ flex: "1 1 260px" }}>
                            <strong>
                              {`${forslag.usikker ? "Ser ut til å være samme virkestoff" : "Samme virkestoff"}${forslag.ulikStyrke ? ", men ulik styrke" : ""}.`}
                            </strong>{" "}
                            {forslag.tekst}
                            {forslag.usikker ? " Navnet ligner virkestoffet, men preparatet finnes ikke i FEST. Kontroller før du slår sammen." : ""}
                          </Typography>
                          <Button
                            variant="contained"
                            disableElevation
                            size="small"
                            onClick={() =>
                              setSammenslaing((prev) => ({ ...prev, [forslag!.gjest]: forslag!.vert }))
                            }
                            sx={{ textTransform: "none", fontWeight: 600, borderRadius: "6px", height: 36 }}
                          >
                            {forslag.knapp}
                          </Button>
                        </Box>
                      )}

                      {manglerUttak && (
                        <Box
                          role="status"
                          sx={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 1,
                            borderRadius: "8px",
                            px: 1.75,
                            py: 1,
                            border: `1px solid ${alpha("#F5A623", 0.55)}`,
                            backgroundColor: alpha("#F5A623", dark ? 0.12 : 0.1),
                          }}
                        >
                          <WarningAmberIcon sx={{ fontSize: 18, mt: "1px", color: "#F5A623" }} />
                          <Typography variant="body2">{ikkeMedTekst(b)}</Typography>
                        </Box>
                      )}

                      {harBeholdning && <Tidslinje b={b} kind={kind} dark={dark} />}

                      <Box
                        sx={{
                          display: "flex",
                          flexWrap: "wrap",
                          gap: 2.5,
                          alignItems: "stretch",
                        }}
                      >
                        <Box
                          sx={{
                            flex: "1 1 260px",
                            borderRadius: "8px",
                            p: 2,
                            backgroundColor: dark ? alpha("#fff", 0.04) : "#F6F9F9",
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1, mb: 1.5 }}>
                            <Typography sx={{ fontSize: 14, fontWeight: 600 }}>Dosering</Typography>
                        <ToggleButtonGroup
                                              size="small"
                                              exclusive
                                              value={erVarierende ? "varierende" : "fast"}
                                              onChange={(_e, val) => {
                                                if (!val) return;
                                                setPeriodeByVare((prev) => ({
                                                  ...prev,
                                                  [key]: val === "varierende" ? "varierende" : "dag",
                                                }));
                                              }}
                                              sx={{ "& .MuiToggleButton-root": { textTransform: "none", py: 0.25, px: 1.25, fontSize: 13 } }}
                                            >
                                              <ToggleButton value="fast">
                                                <Tooltip title="Samme mengde med jevne mellomrom – f.eks. 1 tablett hver dag eller 2 per uke.">
                                                  <span>Fast</span>
                                                </Tooltip>
                                              </ToggleButton>
                                              <ToggleButton value="varierende">
                                                <Tooltip title="Ulik mengde gjennom uka eller måneden – f.eks. Marevan 1 tablett 5 dager + ½ tablett 2 dager i uka.">
                                                  <span>Varierende</span>
                                                </Tooltip>
                                              </ToggleButton>
                                            </ToggleButtonGroup>
                          </Box>
                  <Box>
                    {b.erFlytende && (
                      <ToggleButtonGroup
                        size="small"
                        exclusive
                        value={doseEnhet}
                        onChange={(_e, val) => {
                          if (!val) return;
                          setDoseEnhetByVare((prev) => ({ ...prev, [key]: val as "ml" | "mg" }));
                        }}
                        sx={{ mb: 1, "& .MuiToggleButton-root": { textTransform: "none", py: 0.25 } }}
                      >
                        <ToggleButton value="ml">Dose i ml</ToggleButton>
                        <ToggleButton value="mg">Dose i mg</ToggleButton>
                      </ToggleButtonGroup>
                    )}

                    {/* Dosering-modus: gjør de to prinsipielt ulike inntastingene
                        tydelige – fast dose vs. varierende dose gjennom perioden. */}

                    {mgModus && (
                      <Stack direction="row" sx={{ flexWrap: "wrap", gap: 1, mb: 1 }}>
                        <TextField
                          label="Styrke"
                          placeholder="f.eks. 10"
                          value={styrkeVisning}
                          onChange={(e) =>
                            setStyrkeByVare((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          size="small"
                          inputProps={{ inputMode: "decimal" }}
                          InputProps={{
                            endAdornment: <InputAdornment position="end">mg/ml</InputAdornment>,
                          }}
                          helperText={
                            b.styrkeMgPerMl != null && styrkeByVare[key] == null
                              ? "Hentet fra preparatnavn"
                              : " "
                          }
                          sx={{ width: 150 }}
                        />
                      </Stack>
                    )}

                    {!erVarierende ? (
                      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1 }}>
                        <TextField
                          label="Dose"
                          placeholder="f.eks. 1"
                          value={doseByVare[key] ?? ""}
                          onChange={(e) =>
                            setDoseByVare((prev) => ({ ...prev, [key]: e.target.value }))
                          }
                          size="small"
                          inputRef={(el: HTMLInputElement | null) => {
                            if (!visOversikt) doseInputRefs.current[key] = el;
                          }}
                          onKeyDown={(e) => {
                            if (!visOversikt) hoppTilDose(e, key);
                          }}
                          error={doseUgyldig(doseByVare[key])}
                          helperText={
                            doseUgyldig(doseByVare[key]) ? "Skriv et tall, f.eks. 1, 0,5, 1/2, ½, 1x3 eller 1-0-1" : undefined
                          }
                          inputProps={{ inputMode: "decimal" }}
                          InputProps={{
                            endAdornment: (
                              <InputAdornment position="end">
                                {mgModus ? "mg" : b.enhet ? b.enhet : "enheter"}
                              </InputAdornment>
                            ),
                          }}
                          sx={{ flex: "1 1 120px", minWidth: 0 }}
                        />
                        <TextField
                          select
                          label="Intervall"
                          value={periode}
                          onChange={(e) =>
                            setPeriodeByVare((prev) => ({
                              ...prev,
                              [key]: e.target.value as PeriodeValue,
                            }))
                          }
                          size="small"
                          sx={{ flex: "1 1 130px", minWidth: 0 }}
                        >
                          {FAST_PERIODER.map((p) => (
                            <MenuItem key={p.value} value={p.value}>
                              {p.label}
                            </MenuItem>
                          ))}
                        </TextField>
                        {erEgendefinert && (
                          <>
                            <TextField
                              label="Hvor ofte"
                              placeholder="f.eks. 3"
                              value={egendagerByVare[key] ?? ""}
                              onChange={(e) =>
                                setEgendagerByVare((prev) => ({ ...prev, [key]: e.target.value }))
                              }
                              size="small"
                              inputProps={{ inputMode: "numeric" }}
                              InputProps={{
                                startAdornment: <InputAdornment position="start">hver</InputAdornment>,
                                endAdornment: <InputAdornment position="end">.</InputAdornment>,
                              }}
                              sx={{ flex: "1 1 100px", minWidth: 0 }}
                            />
                            <TextField
                              select
                              label="Enhet"
                              value={egenEnhetByVare[key] ?? "dag"}
                              onChange={(e) =>
                                setEgenEnhetByVare((prev) => ({
                                  ...prev,
                                  [key]: e.target.value as EgenEnhet,
                                }))
                              }
                              size="small"
                              sx={{ flex: "1 1 100px", minWidth: 0 }}
                            >
                              {EGEN_ENHETER.map((enh) => (
                                <MenuItem key={enh.value} value={enh.value}>
                                  {enh.label}
                                </MenuItem>
                              ))}
                            </TextField>
                          </>
                        )}
                      </Box>
                    ) : (
                      <Box sx={{ mt: 0.25 }}>
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
                          Én linje per dosenivå. Summen regnes om til snitt-dagsforbruk over{" "}
                          {varierendeGrunnInfo.iLabel}.
                        </Typography>
                        <TextField
                          select
                          label="Grunnperiode"
                          value={varierendeGrunn}
                          onChange={(e) =>
                            setVarierendeGrunnByVare((prev) => ({
                              ...prev,
                              [key]: e.target.value as VarierendeGrunn,
                            }))
                          }
                          size="small"
                          sx={{ width: "100%", mb: 1.5 }}
                        >
                          {VARIERENDE_GRUNN.map((g) => (
                            <MenuItem key={g.value} value={g.value}>
                              {g.selectLabel}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Box>
                    )}

                    {erVarierende && (
                      <Box sx={{ mt: 0.5 }}>
                        <Stack spacing={1}>
                          {varierendeLinjer.map((linje, i) => (
                            <Box
                              key={i}
                              sx={{
                                display: "grid",
                                gridTemplateColumns: "minmax(0, 1fr) auto minmax(0, 1fr) auto",
                                alignItems: "center",
                                gap: 1,
                              }}
                            >
                              <TextField
                                label="Antall"
                                placeholder="f.eks. 1"
                                value={linje.antall}
                                onChange={(e) =>
                                  setDoseLinjerByVare((prev) => {
                                    const next = [...(prev[key] ?? [{ antall: "", dager: "" }])];
                                    next[i] = { ...next[i], antall: e.target.value };
                                    return { ...prev, [key]: next };
                                  })
                                }
                                size="small"
                                inputProps={{ inputMode: "decimal" }}
                                InputProps={{
                                  endAdornment: (
                                    <InputAdornment position="end">
                                      {mgModus ? "mg" : b.enhet ? b.enhet : "enheter"}
                                    </InputAdornment>
                                  ),
                                }}
                              />
                              <Typography variant="body2" color="text.secondary">
                                ×
                              </Typography>
                              <TextField
                                label="Dager"
                                placeholder="f.eks. 5"
                                value={linje.dager}
                                onChange={(e) =>
                                  setDoseLinjerByVare((prev) => {
                                    const next = [...(prev[key] ?? [{ antall: "", dager: "" }])];
                                    next[i] = { ...next[i], dager: e.target.value };
                                    return { ...prev, [key]: next };
                                  })
                                }
                                size="small"
                                inputProps={{ inputMode: "numeric" }}
                                InputProps={{
                                  endAdornment: (
                                    <InputAdornment position="end">
                                      dager
                                    </InputAdornment>
                                  ),
                                }}
                              />
                              <Tooltip title="Fjern linje">
                                <span>
                                  <IconButton
                                    size="small"
                                    aria-label="Fjern doseringslinje"
                                    disabled={varierendeLinjer.length <= 1}
                                    onClick={() =>
                                      setDoseLinjerByVare((prev) => {
                                        const cur = prev[key] ?? [{ antall: "", dager: "" }];
                                        const next = cur.filter((_, idx) => idx !== i);
                                        return { ...prev, [key]: next.length ? next : [{ antall: "", dager: "" }] };
                                      })
                                    }
                                  >
                                    <CloseIcon fontSize="small" />
                                  </IconButton>
                                </span>
                              </Tooltip>
                            </Box>
                          ))}
                        </Stack>
                        <Button
                          size="small"
                          startIcon={<AddIcon />}
                          onClick={() =>
                            setDoseLinjerByVare((prev) => ({
                              ...prev,
                              [key]: [...(prev[key] ?? [{ antall: "", dager: "" }]), { antall: "", dager: "" }],
                            }))
                          }
                          sx={{ textTransform: "none", mt: 0.5 }}
                        >
                          Legg til dosering
                        </Button>
                      </Box>
                    )}
                    {visDagsrate && (
                      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: "block" }}>
                        = {formatTall(b.dagligForbruk as number)} {b.enhet ? b.enhet : "enheter"}/dag i snitt
                      </Typography>
                    )}
                    {mgModus && styrkeVisning.trim() === "" && (
                      <Typography variant="caption" color="warning.main" sx={{ mt: 0.5, display: "block" }}>
                        Oppgi styrke (mg/ml) for å regne om dosen.
                      </Typography>
                    )}
                    {erEgendefinert && (egendagerByVare[key] ?? "").trim() === "" && (
                      <Typography variant="caption" color="warning.main" sx={{ mt: 0.5, display: "block" }}>
                        Oppgi intervall (hver N. dag/uke/måned).
                      </Typography>
                    )}
                    {erVarierende && sumVarierendeDoser(varierendeLinjer) == null && (
                      <Typography variant="caption" color="warning.main" sx={{ mt: 0.5, display: "block" }}>
                        Oppgi minst én doseringslinje (antall × dager i {varierendeGrunnInfo.iLabel}).
                      </Typography>
                    )}
                  </Box>
                        </Box>

                        <Box sx={{ flex: "1.3 1 280px" }}>
                          {harBeholdning ? (
                            <Box
                              sx={{
                                display: "grid",
                                gridTemplateColumns: "repeat(auto-fit, minmax(112px, 1fr))",
                                gap: 1.5,
                              }}
                            >
                              <ResultTile
                                label="Beholdning nå"
                                value={formatTall(b.beholdning as number)}
                                suffix={b.enhet || undefined}
                                kind={kind}
                                dark={dark}
                              />
                              <ResultTile
                                label="Dager igjen"
                                value={tom ? "Tom" : String(heleDager(b.dagerIgjen as number))}
                                suffix={tom ? undefined : "dager"}
                                kind={kind}
                                dark={dark}
                              />
                              <ResultTile
                                label={tom ? "Tom siden" : "Dekket til"}
                                value={formatDato(b.dekketTil)}
                                kind={kind}
                                dark={dark}
                                small
                              />
                            </Box>
                          ) : (
                            <Box
                              sx={{
                                height: "100%",
                                display: "flex",
                                alignItems: "center",
                                borderRadius: "8px",
                                p: 2,
                                border: "1.5px dashed",
                                borderColor: "divider",
                              }}
                            >
                              <Typography variant="body2" color="text.secondary">
                                <strong>Oppgi dosering</strong> for å se beholdning, dager igjen og dekning.
                              </Typography>
                            </Box>
                          )}
                        </Box>
                      </Box>


                      {harBeholdning && kind !== "gronn" && (
                        <Typography variant="caption" color="text.secondary">
                          Standardtekster vises når dekningen er {HAR_FATT_NOK_MIN_DAGER} dager eller mer.
                        </Typography>
                      )}

                  <Box sx={{ mt: 1 }}>
                    <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1 }}>
                      {harBeholdning && (
                        <Button
                          variant="text"
                          size="small"
                          aria-expanded={Boolean(openUtregning[key])}
                          onClick={() => setOpenUtregning((prev) => ({ ...prev, [key]: !prev[key] }))}
                          endIcon={openUtregning[key] ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                          sx={{ textTransform: "none" }}
                        >
                          {openUtregning[key] ? "Skjul utregning" : "Vis utregning"}
                        </Button>
                      )}
                      <Button
                        variant="text"
                        size="small"
                        aria-expanded={Boolean(openHistorikk[key])}
                        onClick={() =>
                          setOpenHistorikk((prev) => ({ ...prev, [key]: !prev[key] }))
                        }
                        endIcon={openHistorikk[key] ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                        sx={{ textTransform: "none" }}
                      >
                        {openHistorikk[key] ? "Skjul historikk" : "Vis historikk"}
                      </Button>
                    </Box>
                    {harBeholdning && (
                      <Collapse in={Boolean(openUtregning[key])} timeout="auto" unmountOnExit>
                        <Box sx={{ mt: 1, mb: 0.5 }}>
                          <Utregning b={b} kind={kind} dark={dark} referansedato={referansedato} />
                        </Box>
                      </Collapse>
                    )}
                    <Collapse in={openHistorikk[key]} timeout="auto" unmountOnExit>
                      <TableContainer sx={{ mt: 1 }}>
                        <Table size="small">
                          <TableHead>
                            <TableRow>
                              <TableCell>Dato</TableCell>
                              <TableCell align="right">Pakker</TableCell>
                              <TableCell align="right">Mengde</TableCell>
                              <TableCell align="right">Dager</TableCell>
                            </TableRow>
                          </TableHead>
                          <TableBody>
                            {b.uttak.map((u, i) => (
                              <TableRow
                                key={`${u.raw}-${i}`}
                                sx={{ opacity: u.annullert ? 0.5 : 1 }}
                              >
                                <TableCell>
                                  {formatDato(u.dato)}
                                  {u.annullert && (
                                    <Chip
                                      size="small"
                                      label="Annullert"
                                      color="error"
                                      variant="outlined"
                                      sx={{ ml: 1, height: 18, "& .MuiChip-label": { px: 0.75, fontSize: "0.65rem" } }}
                                    />
                                  )}
                                </TableCell>
                                <TableCell align="right">{u.antallPakker ?? "–"}</TableCell>
                                <TableCell
                                  align="right"
                                  sx={{ textDecoration: u.annullert ? "line-through" : "none" }}
                                >
                                  {u.mengde != null ? `${formatTall(u.mengde)}${u.enhet ? ` ${u.enhet}` : ""}${u.omregningsfaktor ? ` (×${formatTall(u.omregningsfaktor)})` : ""}` : "–"}
                                </TableCell>
                                <TableCell align="right">{u.dager ?? "–"}</TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </TableContainer>
                    </Collapse>
                  </Box>
                      </Box>
                      </Collapse>
                    </Paper>
                  );
                })}
                </Box>
                {visOversikt && (
                  <Typography variant="caption" color="text.secondary">
                    Klikk på en rad for utregning og uttak. «Svar» vises ved {HAR_FATT_NOK_MIN_DAGER} dager eller mer.
                  </Typography>
                )}
              </>
            )}
          </Box>
        </Box>
        </Box>

        {/* Valg av preparater: fra flere preparater i gruppa og fra andre legemidler */}
        {(() => {
          const v = velgPreparat;
          const grupperValg = v
            ? [
                v.b,
                ...beregninger.filter((g) => g.key !== v.b.key && statusKind(g) === "gronn"),
              ]
            : [];
          const alle = grupperValg.flatMap((g) =>
            g.members.map((m) => ({ g, m, id: medlemId(g, m) })),
          );
          // Standardteksten har plass til én dato. Er de valgte dekket til ulike måneder, tilbys AI-prompten.
          const ulikeDatoer =
            Boolean(v?.medDato) &&
            new Set(
              alle.flatMap((x) => (v?.valgt.includes(x.id) && x.g.dekketTil ? [maanedOgAar(x.g.dekketTil)] : [])),
            ).size > 1;
          return (
            <Dialog open={Boolean(v)} onClose={() => setVelgPreparat(null)} fullWidth maxWidth="xs">
              <DialogTitle sx={{ pb: 0.5 }}>Hvilke preparater skal med i teksten?</DialogTitle>
              <DialogContent sx={{ px: 1, pb: 1 }}>
                <Typography variant="body2" color="text.secondary" sx={{ px: 2, pb: 1 }}>
                  Du kan velge flere, også fra ulike legemidler. Dosering og dato hentes fra{" "}
                  {v?.b.varenavn}.
                </Typography>
                {grupperValg.map((g, gi) => (
                  <Box key={g.key} sx={{ mb: 1 }}>
                    <Typography
                      variant="caption"
                      color="text.secondary"
                      sx={{ display: "block", px: 2, pt: gi === 0 ? 0 : 1, fontWeight: 600 }}
                    >
                      {g.varenavn}
                      {gi === 0 ? " · valgt" : ""}
                    </Typography>
                    <List disablePadding>
                      {g.members.map((m) => {
                        const id = medlemId(g, m);
                        const valgt = Boolean(v?.valgt.includes(id));
                        return (
                          <ListItemButton
                            key={id}
                            onClick={() =>
                              setVelgPreparat((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      valgt: valgt
                                        ? prev.valgt.filter((x) => x !== id)
                                        : [...prev.valgt, id],
                                    }
                                  : prev,
                              )
                            }
                            sx={{ borderRadius: "6px", py: 0.25 }}
                          >
                            <Checkbox edge="start" checked={valgt} tabIndex={-1} disableRipple sx={{ mr: 1 }} />
                            <ListItemText
                              primary={m.varenavn}
                              secondary={erVarenr(m.varenr) ? `Varenr ${m.varenr}` : undefined}
                              primaryTypographyProps={{ fontWeight: 600 }}
                            />
                          </ListItemButton>
                        );
                      })}
                    </List>
                  </Box>
                ))}
                {ulikeDatoer && v && (
                  <Alert
                    severity="info"
                    sx={{ mx: 1, mt: 1, alignItems: "center" }}
                    action={
                      <Button
                        color="inherit"
                        size="small"
                        onClick={() => {
                          setVelgPreparat(null);
                          setFellesTekst({ title: v.title, valgt: v.valgt });
                        }}
                        sx={{ textTransform: "none", fontWeight: 600, whiteSpace: "nowrap" }}
                      >
                        Lag AI-prompt
                      </Button>
                    }
                  >
                    Preparatene er dekket til ulike datoer, men standardteksten har plass til én.
                  </Alert>
                )}
              </DialogContent>
              <DialogActions sx={{ px: 2.5, pb: 2 }}>
                <Button onClick={() => setVelgPreparat(null)} sx={{ textTransform: "none" }}>
                  Avbryt
                </Button>
                <Button
                  variant="contained"
                  disableElevation
                  disabled={!v || v.valgt.length === 0}
                  onClick={() => {
                    if (!v) return;
                    setVelgPreparat(null);
                    const medlemmer = alle
                      .filter((x) => v.valgt.includes(x.id))
                      .map((x) => ({ ...x.m, erFlytende: x.g.erFlytende }));
                    void openStandardtekst(v.b, v.title, v.medDato, medlemmer);
                  }}
                  sx={{ textTransform: "none", fontWeight: 600 }}
                >
                  Åpne standardtekst
                </Button>
              </DialogActions>
            </Dialog>
          );
        })()}

        {fellesTekst && (
          <FellesTekstDialog
            maler={STANDARDTEKSTER}
            startMal={fellesTekst.title}
            startValgt={fellesTekst.valgt}
            preparater={fellesPreparater}
            hentNavn={hentFellesNavn}
            onClose={() => setFellesTekst(null)}
          />
        )}

        {/* «Svar»-meny fra oversikten */}
        <Menu
          anchorEl={svarMeny?.anchor ?? null}
          open={Boolean(svarMeny)}
          onClose={() => setSvarMeny(null)}
        >
          <ListSubheader sx={{ lineHeight: "32px" }}>Svar til kunde</ListSubheader>
          {STANDARDTEKSTER.map(({ title, label, medDato }) => (
            <MenuItem
              key={title}
              onClick={() => {
                const valgt = svarMeny?.b;
                setSvarMeny(null);
                if (valgt) startStandardtekst(valgt, title, medDato);
              }}
            >
              {label}
            </MenuItem>
          ))}
        </Menu>

        {/* «Slå sammen» på kortene: manuell sammenslåing */}
        <Menu
          anchorEl={flereMeny?.anchor ?? null}
          open={Boolean(flereMeny)}
          onClose={() => setFlereMeny(null)}
        >
          {(() => {
            const mk = flereMeny?.key;
            if (!mk) return null;
            const kand = beregninger.filter((o) => o.key !== mk);
            if (kand.length === 0) {
              return (
                <MenuItem disabled>Ingen andre legemidler å slå sammen med</MenuItem>
              );
            }
            const items = [
              <ListSubheader key="hdr" sx={{ lineHeight: "32px" }}>
                Slå sammen med…
              </ListSubheader>,
              ...kand.map((o) => {
                const fra = grupper.get(o.key);
                const til = grupper.get(mk);
                const faktor = fra && til ? styrkeFaktor(fra, til) : 1;
                const fraStyrke = fra ? gruppeStyrke(fra) : null;
                const tilStyrke = til ? gruppeStyrke(til) : null;
                return (
                  <MenuItem
                    key={o.key}
                    onClick={() => {
                      setSammenslaing((prev) => ({ ...prev, [o.key]: mk }));
                      setFlereMeny(null);
                    }}
                    sx={{ whiteSpace: "normal", maxWidth: 420 }}
                  >
                    <Box>
                      {o.varenavn}
                      {faktor !== 1 && fraStyrke && tilStyrke ? (
                        <Typography
                          variant="caption"
                          sx={{ display: "block", fontWeight: 600, color: (t) => (t.palette.mode === "dark" ? "#F5A623" : "#9A5B00") }}
                        >
                          {`Ulik styrke: 1 stk à ${visStyrke(fraStyrke)} teller som ${formatTall(faktor)} stk à ${visStyrke(tilStyrke)}`}
                        </Typography>
                      ) : null}
                    </Box>
                  </MenuItem>
                );
              }),
            ];
            return items;
          })()}
        </Menu>

        <Snackbar
          open={Boolean(angre)}
          autoHideDuration={8000}
          onClose={(_e, reason) => {
            if (reason !== "clickaway") setAngre(null);
          }}
          message={angre?.tekst}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() => {
                if (angre) endreUttak(angre.ids, false);
                setAngre(null);
              }}
            >
              Angre
            </Button>
          }
        />
      </Container>
    </ThemeProvider>
  );

}
