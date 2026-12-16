import { useState } from "react";
import type { ChangeEvent, FocusEvent, KeyboardEvent, MouseEvent } from "react";
import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
  /** Teksten som står i preparatfeltet nå (valgt preparat, evt. allerede redigert). */
  value: string;
  /** Kalles med ny tekst, også tom. Varenummeret på raden beholdes. */
  onChange: (value: string) => void;
  /** Vises mens feltet er tomt, f.eks. PREPARAT1. */
  placeholder?: string;
  /** Utseendet til merkelappen (oransje/grønn). */
  sx: SxProps<Theme>;
  ariaLabel: string;
};

/**
 * Preparatnavnet i teksten, som kan rettes rett på merkelappen.
 *
 * Det er bare teksten som endres. Raden i preparatsøket beholder varenummeret, så
 * dosering, formulering, anbefalinger og virkestoff fortsatt hører til preparatet.
 * Tømmer man feltet, beholdes forrige tekst når man forlater det, siden et tomt
 * preparat ville fjernet merkelappen.
 */
export default function PreparatTokenInput({ value, onChange, sx, ariaLabel, placeholder }: Props) {
  // null = ikke i fokus, da vises verdien fra raden.
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? value;

  return (
    <Box
      component="input"
      type="text"
      value={shown}
      placeholder={placeholder}
      aria-label={ariaLabel}
      title="Klikk for å rette teksten. Varenummeret beholdes."
      size={Math.max(shown.length, placeholder?.length ?? 0, 4)}
      onFocus={(e: FocusEvent<HTMLInputElement>) => {
        setDraft(value);
        const input = e.currentTarget;
        requestAnimationFrame(() => input.select());
      }}
      onBlur={() => setDraft(null)}
      onChange={(e: ChangeEvent<HTMLInputElement>) => {
        setDraft(e.target.value);
        onChange(e.target.value);
      }}
      // Ikke la klikk, markering eller mellomrom i feltet slå av en setning rundt
      // eller trigge klikk-for-kopi på kortet. Escape slippes gjennom.
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onMouseDown={(e: MouseEvent) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === "Enter") {
          e.stopPropagation();
          e.currentTarget.blur();
        } else if (e.key === " ") {
          e.stopPropagation();
        }
      }}
      sx={sx}
    />
  );
}
