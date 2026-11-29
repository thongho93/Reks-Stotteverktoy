import { useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { Box, Popover } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import DatePickerPanel from "./DatePickerPanel";

type Props = {
  /** Token-navnet, DATO eller DATO_MND. */
  label: string;
  /** Teksten som havner i meldingen. Tom til noe er valgt. */
  value: string;
  /** yyyy-mm-dd for datofeltet. Utelates når tokenet bare tar måned. */
  dateIso?: string;
  /** yyyy-mm for månedsfeltet. */
  monthIso: string;
  onPickDate?: (iso: string) => void;
  onPickMonth: (iso: string) => void;
  sx: SxProps<Theme>;
};

/** DATO- og DATO_MND-token: klikk på tokenet i teksten for å velge. */
export default function DateTokenInput({
  label,
  value,
  dateIso,
  monthIso,
  onPickDate,
  onPickMonth,
  sx,
}: Props) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const focusRef = useRef<HTMLElement | null>(null);
  const close = () => setAnchor(null);

  return (
    <Box
      component="span"
      // Token og velger skal ikke trigge klikk-for-kopi på kortet, eller slå av en
      // avkryssbar setning rundt. Velgeren ligger i en portal, men hendelsene
      // bobler likevel hit. Escape slippes gjennom.
      onClick={(e: MouseEvent) => e.stopPropagation()}
      onMouseDown={(e: MouseEvent) => e.stopPropagation()}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") e.stopPropagation();
      }}
    >
      <Box
        component="button"
        type="button"
        aria-label={value ? `${label}: ${value}` : `Velg ${label}`}
        aria-haspopup="dialog"
        aria-expanded={Boolean(anchor)}
        onClick={(e: MouseEvent<HTMLButtonElement>) => setAnchor(e.currentTarget)}
        sx={sx}
      >
        {value || label}
      </Box>

      <Popover
        open={Boolean(anchor)}
        anchorEl={anchor}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        transformOrigin={{ vertical: "top", horizontal: "left" }}
        slotProps={{
          // Popover tar selv fokus ved åpning, så første felt får det etterpå.
          transition: { onEntered: () => focusRef.current?.focus() },
          paper: {
            sx: {
              mt: 0.75,
              p: 1.5,
              borderRadius: "16px",
              border: "1px solid",
              borderColor: "divider",
              backgroundImage: "none",
              boxShadow: "0 18px 48px rgba(0, 0, 0, 0.35)",
            },
          },
        }}
      >
        <DatePickerPanel
          dateIso={dateIso}
          monthIso={monthIso}
          onPickDate={onPickDate}
          onPickMonth={onPickMonth}
          onDone={close}
          focusRef={focusRef}
        />
      </Popover>
    </Box>
  );
}
