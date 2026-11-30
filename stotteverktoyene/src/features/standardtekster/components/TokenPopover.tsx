import { useRef, useState } from "react";
import type { KeyboardEvent, MouseEvent, ReactNode, RefObject } from "react";
import { Box, Popover } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
  /** Token-navnet, f.eks. DATO eller KLOKKESLETT_DAG. */
  label: string;
  /** Teksten som havner i meldingen. Tom til noe er valgt. */
  value: string;
  sx: SxProps<Theme>;
  children: (close: () => void, focusRef: RefObject<HTMLElement | null>) => ReactNode;
};

/** Et token i teksten som åpner en velger når man klikker på det. */
export default function TokenPopover({ label, value, sx, children }: Props) {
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
          // Popover tar selv fokus ved åpning, så velgeren får det etterpå.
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
        {children(close, focusRef)}
      </Popover>
    </Box>
  );
}
