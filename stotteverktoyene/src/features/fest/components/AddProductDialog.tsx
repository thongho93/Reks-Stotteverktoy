import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  TextField,
  Typography,
} from "@mui/material";
import type { CustomProduct } from "../services/customProductsApi";
import { formatPreparatForTemplate, packSizeFromName } from "../../standardtekster/utils/preparat";

// Det dialogen trenger å vite om et katalogtreff. Med-typen i MedicationSearch er strukturelt kompatibel.
type CatalogItem = {
  id: string;
  source: "FEST" | "PIM" | "HV";
  varenavn: string | null;
  navnFormStyrke: string | null;
  atc: string | null;
  virkestoff: string | null;
  produsent: string | null;
  reseptgruppe: string | null;
  farmaloggNumber?: string | null;
};

type Props = {
  open: boolean;
  initialVnr: string;
  catalog: CatalogItem[];
  onClose: () => void;
  onCreate: (product: CustomProduct) => Promise<void>;
};

const RESEPTGRUPPER = [
  { value: "", label: "Ikke oppgitt" },
  { value: "A", label: "A – narkotiske (reseptbelagt)" },
  { value: "B", label: "B – vanedannende (reseptbelagt)" },
  { value: "C", label: "C – reseptbelagt" },
  { value: "F", label: "F – reseptfritt, kun apotek" },
];

// Samme oppbygging som i PIM: «Ventoline inhpulv 0,2mg diskus 60».
const NAME_EXAMPLE = "Ventoline inhpulv 0,2mg diskus 60";
const ATC_PATTERN = /^[A-Z]\d{2}[A-Z]{2}\d{2}$/;

const stripZeros = (value: string) => value.replace(/^0+/, "") || "0";

export default function AddProductDialog({ open, initialVnr, catalog, onClose, onCreate }: Props) {
  const [vnr, setVnr] = useState("");
  const [name, setName] = useState("");
  const [nameFormStrength, setNameFormStrength] = useState("");
  const [produsent, setProdusent] = useState("");
  const [virkestoff, setVirkestoff] = useState("");
  const [atc, setAtc] = useState("");
  const [reseptgruppe, setReseptgruppe] = useState("");
  const [festPick, setFestPick] = useState<CatalogItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setVnr(/^\d+$/.test(initialVnr) ? initialVnr : "");
    setName("");
    setNameFormStrength("");
    setProdusent("");
    setVirkestoff("");
    setAtc("");
    setReseptgruppe("");
    setFestPick(null);
    setError(null);
    setSaving(false);
    // Skjemaet nullstilles bare når dialogen åpnes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const festItems = useMemo(() => catalog.filter((m) => m.source === "FEST"), [catalog]);

  const existing = useMemo(() => {
    // Under lagring finnes varen allerede i katalogen; det er ikke en duplikatfeil.
    if (!vnr || saving) return null;
    const key = stripZeros(vnr);
    return (
      catalog.find((m) => m.source !== "FEST" && m.farmaloggNumber && stripZeros(String(m.farmaloggNumber)) === key) ?? null
    );
  }, [catalog, vnr, saving]);

  const vnrError =
    vnr && !/^\d{4,9}$/.test(vnr)
      ? "Varenummer er 4–9 siffer."
      : existing
        ? `Finnes allerede i katalogen: ${existing.navnFormStyrke ?? existing.varenavn ?? existing.farmaloggNumber}`
        : null;

  const atcValue = atc.trim().toUpperCase();
  const atcWarning = atcValue && !ATC_PATTERN.test(atcValue) ? "ATC-koder har formen A01AB02 (bokstav, 2 siffer, 2 bokstaver, 2 siffer)." : null;

  const pack = packSizeFromName(name);
  const preview = name.trim()
    ? `${formatPreparatForTemplate(
        { varenavn: name.trim(), navnFormStyrke: nameFormStrength.trim() || name.trim() },
        { includeManufacturer: false },
      )}${pack ? ` · ${pack}` : ""} (${vnr || "varenr"})`
    : "";

  const canSave = Boolean(vnr) && !vnrError && Boolean(name.trim()) && !saving;

  const applyFest = (item: CatalogItem | null) => {
    setFestPick(item);
    if (!item) return;
    setVirkestoff(item.virkestoff ?? "");
    setAtc(item.atc ?? "");
    setReseptgruppe(item.reseptgruppe ?? "");
    if (!produsent.trim()) setProdusent(item.produsent ?? "");
    if (!nameFormStrength.trim()) setNameFormStrength(item.navnFormStyrke ?? "");
  };

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        farmaloggNumber: vnr,
        name: name.trim().replace(/\s+/g, " "),
        nameFormStrength: nameFormStrength.trim().replace(/\s+/g, " "),
        atc: atcValue,
        virkestoff: virkestoff.trim(),
        produsent: produsent.trim(),
        reseptgruppe,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Kunne ikke legge til varenummeret.");
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Legg varenummer til i katalogen</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Varenummeret finnes ikke i PIM, FEST eller regnearket. Fyll ut slik PIM bygger opp en vare, så det finnes
          og oppfører seg som de andre. Det gjelder for alle brukere med en gang.
        </Typography>

        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField
            label="Varenummer"
            required
            size="small"
            value={vnr}
            onChange={(e) => setVnr(e.target.value.replace(/\D/g, ""))}
            error={Boolean(vnrError)}
            helperText={vnrError ?? "Farmalogg-varenummer, kun siffer."}
            slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 9 } }}
          />

          <Autocomplete
            size="small"
            options={festItems}
            value={festPick}
            onChange={(_e, value) => applyFest(value)}
            filterOptions={(options, state) => {
              const q = state.inputValue.trim().toLowerCase();
              if (q.length < 2) return [];
              return options
                .filter((o) => `${o.navnFormStyrke ?? ""} ${o.varenavn ?? ""} ${o.virkestoff ?? ""}`.toLowerCase().includes(q))
                .slice(0, 30);
            }}
            getOptionLabel={(o) => o.navnFormStyrke ?? o.varenavn ?? ""}
            isOptionEqualToValue={(a, b) => a.id === b.id}
            noOptionsText="Skriv minst to tegn"
            renderOption={(props, o) => {
              const { key, ...rest } = props as typeof props & { key: string };
              return (
                <li key={key} {...rest}>
                  <Box>
                    <Typography variant="body2">{o.navnFormStyrke ?? o.varenavn}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {[o.virkestoff, o.atc, o.produsent].filter(Boolean).join(" • ")}
                    </Typography>
                  </Box>
                </li>
              );
            }}
            renderInput={(params) => (
              <TextField
                {...params}
                label="Fyll ut fra lignende preparat i FEST (valgfritt)"
                helperText="Henter virkestoff, ATC, reseptgruppe og produsent fra et preparat som ligner. Du kan rette alt under."
              />
            )}
          />

          <TextField
            label="Varenavn (som i PIM)"
            required
            size="small"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={NAME_EXAMPLE}
            helperText={
              name.trim()
                ? pack
                  ? `Pakningsstørrelse oppfattet: ${pack}`
                  : "Navnet slutter ikke med pakningsstørrelse (f.eks. «60» eller «3x56»). Legg den sist, som i PIM."
                : `Navn, form, styrke og pakningsstørrelse sist, f.eks. «${NAME_EXAMPLE}».`
            }
            error={Boolean(name.trim()) && !pack}
          />

          <TextField
            label="Navn med form og styrke (valgfritt)"
            size="small"
            value={nameFormStrength}
            onChange={(e) => setNameFormStrength(e.target.value)}
            placeholder="Ventoline inh pulv, disp 0,2 mg/dose"
            helperText="Som PIM og FEST skriver det med form og styrke. Brukes i standardtekster; tomt betyr at varenavnet brukes."
          />

          <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" }, gap: 2 }}>
            <TextField label="Produsent" size="small" value={produsent} onChange={(e) => setProdusent(e.target.value)} />
            <TextField label="Virkestoff" size="small" value={virkestoff} onChange={(e) => setVirkestoff(e.target.value)} />
            <TextField
              label="ATC-kode"
              size="small"
              value={atc}
              onChange={(e) => setAtc(e.target.value)}
              error={Boolean(atcWarning)}
              helperText={atcWarning ?? "F.eks. R03AC02"}
            />
            <TextField
              select
              label="Reseptgruppe"
              size="small"
              value={reseptgruppe}
              onChange={(e) => setReseptgruppe(e.target.value)}
            >
              {RESEPTGRUPPER.map((g) => (
                <MenuItem key={g.value || "none"} value={g.value}>
                  {g.label}
                </MenuItem>
              ))}
            </TextField>
          </Box>

          {preview ? (
            <Alert severity="info" icon={false} sx={{ py: 0.25 }}>
              <Typography variant="caption" color="text.secondary" component="div">
                Slik vises det i søket
              </Typography>
              {preview}
            </Alert>
          ) : null}

          {error ? <Alert severity="error">{error}</Alert> : null}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>
          Avbryt
        </Button>
        <Button variant="contained" onClick={save} disabled={!canSave}>
          {saving ? "Lagrer..." : "Legg til i katalogen"}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
