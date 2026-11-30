import { alpha } from "@mui/material/styles";
import type { Theme } from "@mui/material/styles";

// Felles utseende for velgerne som åpnes fra tokens i teksten. De ligger i en portal
// utenfor siden, så sidens CSS-variabler gjelder ikke her.
export const accent = (theme: Theme) => (theme.palette.mode === "dark" ? "#6fcf97" : "#2c7d53");
export const onAccent = (theme: Theme) => (theme.palette.mode === "dark" ? "#06140c" : "#ffffff");
export const accentTint = (opacity: number) => (theme: Theme) => alpha(accent(theme), opacity);

export const buttonReset = {
  font: "inherit",
  color: "inherit",
  background: "transparent",
  border: "1px solid transparent",
  cursor: "pointer",
  "&:focus-visible": { outline: "2px solid", outlineColor: accent, outlineOffset: "1px" },
} as const;

export const cellSx = (selected: boolean, current = false) =>
  ({
    ...buttonReset,
    borderRadius: "10px",
    fontSize: "0.85rem",
    fontWeight: selected || current ? 700 : 500,
    fontVariantNumeric: "tabular-nums",
    borderColor: current && !selected ? accent : "transparent",
    bgcolor: selected ? accent : "transparent",
    color: selected ? onAccent : "inherit",
    "&:hover": { bgcolor: selected ? accent : accentTint(0.16) },
  }) as const;

export const chipSx = {
  ...buttonReset,
  flex: 1,
  minHeight: 32,
  borderRadius: "999px",
  borderColor: "divider",
  fontSize: "0.78rem",
  fontWeight: 600,
  whiteSpace: "nowrap",
  "&:hover": { borderColor: accent, bgcolor: accentTint(0.12) },
} as const;

export const textInputSx = (invalid: boolean) =>
  ({
    width: "100%",
    boxSizing: "border-box",
    height: 36,
    px: 1.25,
    font: "inherit",
    fontSize: "0.85rem",
    color: "inherit",
    bgcolor: "transparent",
    border: "1px solid",
    borderColor: invalid ? "error.main" : "divider",
    borderRadius: "10px",
    outline: "none",
    "&:focus": { borderColor: invalid ? "error.main" : accent },
  }) as const;
