import * as React from "react";
import { Box, Tab, Tabs, Typography } from "@mui/material";
import { alpha, createTheme, ThemeProvider, useTheme } from "@mui/material/styles";
import { pageFrameSx } from "../../app/pageLayout";
import { NAV_COLORS } from "../../app/navIcons";
import { AccentSelection } from "../../styles/AccentSelection";

const SPREADSHEET_IFRAME_SRC = import.meta.env.VITE_REKSPERT_SPREADSHEET_IFRAME_SRC as
  | string
  | undefined;

const hasSpreadsheet = Boolean(SPREADSHEET_IFRAME_SRC);

/** Arkene i regnearket. gid står i adressen når du bytter ark i Google Regneark. */
const SHEETS = [
  { label: "PDD", gid: "0" },
  { label: "FMD", gid: "2001868313" },
  { label: "Løsning til diverse problemer", gid: "2112021658" },
  { label: "Reks-forbedringer", gid: "395422266" },
  { label: "Reks-veileder", gid: "38661497" },
  { label: "Diverse problemer", gid: "679663346" },
  { label: "Instruksjoner", gid: "852673606" },
] as const;

/** Samme regneark, men åpnet på valgt ark. Faller tilbake til adressen som er satt. */
function sheetSrc(base: string, gid: string): string {
  try {
    const url = new URL(base);
    url.searchParams.set("gid", gid);
    url.hash = `gid=${gid}`;
    return url.toString();
  } catch {
    return base;
  }
}

/** Siden har samme farge som Rekspert i menyen: tittel, faner, markering og bakgrunn. */
export default function RekspertPage() {
  const baseTheme = useTheme();
  const isDark = baseTheme.palette.mode === "dark";
  const rekspertTheme = React.useMemo(
    () =>
      createTheme(baseTheme, {
        palette: { primary: baseTheme.palette.augmentColor({ color: { main: NAV_COLORS.rekspert.color } }) },
      }),
    [baseTheme],
  );
  return (
    <ThemeProvider theme={rekspertTheme}>
      <AccentSelection />
      <Box
        aria-hidden
        sx={{
          position: "fixed",
          inset: 0,
          zIndex: -1,
          pointerEvents: "none",
          bgcolor: isDark ? "#070E14" : "#F2FAFD",
          backgroundImage: isDark
            ? "radial-gradient(circle at 8% -12%, rgba(0,163,215,0.13) 0%, rgba(0,163,215,0) 40%), radial-gradient(circle at 94% -4%, rgba(7,130,168,0.10) 0%, rgba(7,130,168,0) 34%)"
            : "radial-gradient(circle at 8% -12%, rgba(0,163,215,0.14) 0%, rgba(0,163,215,0) 40%), radial-gradient(circle at 94% -4%, rgba(7,130,168,0.10) 0%, rgba(7,130,168,0) 34%)",
        }}
      />
      <RekspertContent />
    </ThemeProvider>
  );
}

function RekspertContent() {
  const [gid, setGid] = React.useState<string>(SHEETS[0].gid);

  return (
    <Box sx={pageFrameSx}>
      <Box
        sx={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          columnGap: 3,
          rowGap: 0.5,
          pb: 1.25,
          mb: 1.5,
          borderBottom: "1px solid",
          borderColor: "divider",
        }}
      >
        <Typography component="h1" sx={{ fontSize: "1.25rem", fontWeight: 600, lineHeight: 1.2, color: "primary.light" }}>
          Rekspert
        </Typography>
        {hasSpreadsheet && (
          <Tabs
            value={gid}
            onChange={(_, next: string) => setGid(next)}
            variant="scrollable"
            scrollButtons="auto"
            aria-label="Ark i regnearket"
            sx={{ minHeight: 36, flex: 1, minWidth: 0, "& .MuiTab-root": { minHeight: 36, textTransform: "none", fontWeight: 600 } }}
          >
            {SHEETS.map((sheet) => (
              <Tab key={sheet.gid} value={sheet.gid} label={sheet.label} />
            ))}
          </Tabs>
        )}
      </Box>

      {hasSpreadsheet ? (
        <Box
          sx={{
            width: "100%",
            height: "calc(100dvh - 160px)",
            minHeight: 420,
            display: "flex",
            flexDirection: "column",
            borderRadius: 2,
            overflow: "hidden",
            border: "1px solid",
            borderColor: (theme) => alpha(theme.palette.primary.main, 0.35),
            bgcolor: "background.paper",
          }}
        >
          <iframe
            title="Rekspert spreadsheet"
            src={sheetSrc(SPREADSHEET_IFRAME_SRC as string, gid)}
            style={{ width: "100%", flex: 1, border: 0 }}
          />
        </Box>
      ) : (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
          Spreadsheet er ikke konfigurert. Sett VITE_REKSPERT_SPREADSHEET_IFRAME_SRC i
          miljøvariablene.
        </Typography>
      )}
    </Box>
  );
}
