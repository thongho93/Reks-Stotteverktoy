import { useState } from "react";
import type { FocusEvent, KeyboardEvent, MouseEvent } from "react";
import { Autocomplete, Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
  /** Token-navnet, f.eks. FORMULERING eller FORMULERING1. */
  label: string;
  /** Verdien brukeren selv har valgt eller skrevet (ubøyd). */
  value: string;
  /** Det som havner i teksten: bøyd verdi, eller formuleringen fra valgt preparat. */
  resolvedValue: string;
  options: string[];
  onChange: (value: string) => void;
  sx: SxProps<Theme>;
};

/**
 * FORMULERING-token som kan velges fra liste eller skrives rett i teksten.
 *
 * Utenfor fokus vises den bøyde verdien. I fokus vises det brukeren redigerer,
 * ellers ville bøyingen (tablett → tabletter) endret teksten mens man skriver.
 */
export default function FormuleringTokenInput({
  label,
  value,
  resolvedValue,
  options,
  onChange,
  sx,
}: Props) {
  // null = ikke i fokus.
  const [draft, setDraft] = useState<string | null>(null);
  // Hele listen vises når feltet åpnes. Filtrering starter først når man skriver.
  const [typed, setTyped] = useState(false);

  const shown = draft ?? resolvedValue;
  const chars = Math.max(shown.length, label.length);

  return (
    <Box
      component="span"
      sx={{ display: "inline-block", verticalAlign: "baseline", maxWidth: "100%" }}
      // Feltet og listen skal ikke trigge klikk-for-kopi på kortet. Listen ligger i
      // en portal, men React-hendelsene bobler likevel hit.
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onMouseDown={(e: MouseEvent) => e.stopPropagation()}
      // Mellomrom og Enter skal ikke slå av en avkryssbar setning rundt feltet.
      // Escape slippes gjennom, så hurtigtasten for å tømme virker som før.
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") e.stopPropagation();
      }}
    >
      <Autocomplete
        freeSolo
        disableClearable
        openOnFocus
        options={options}
        value={undefined}
        inputValue={shown}
        filterOptions={(all) => {
          const query = (draft ?? "").trim().toLowerCase();
          if (!typed || !query) return all;
          return all.filter((option) => option.toLowerCase().includes(query));
        }}
        onInputChange={(_, next, reason) => {
          // «reset» kommer fra komponenten selv og skal ikke overskrive verdien.
          if (reason === "reset" || reason === "blur") return;
          setDraft(next);
          setTyped(true);
          onChange(next);
        }}
        onChange={(_, next) => {
          if (typeof next !== "string") return;
          setDraft(next);
          setTyped(false);
          onChange(next);
        }}
        // Listen er bredere enn tokenet og starter ved venstre kant av det.
        slotProps={{ popper: { placement: "bottom-start", style: { width: 260 } } }}
        renderInput={(params) => (
          <span ref={params.InputProps.ref} style={{ display: "inline-block" }}>
            <Box
              component="input"
              {...params.inputProps}
              className=""
              type="text"
              placeholder={label}
              aria-label={label}
              onFocus={(e: FocusEvent<HTMLInputElement>) => {
                params.inputProps.onFocus?.(e);
                setDraft(value || resolvedValue);
                setTyped(false);
                const input = e.currentTarget;
                requestAnimationFrame(() => input.select());
              }}
              onBlur={(e: FocusEvent<HTMLInputElement>) => {
                params.inputProps.onBlur?.(e);
                setDraft(null);
              }}
              sx={sx}
              style={{ width: `calc(${chars}ch + 1.6em)`, maxWidth: "100%" }}
            />
          </span>
        )}
      />
    </Box>
  );
}
