import { useState } from "react";
import type { ChangeEvent, KeyboardEvent, RefObject } from "react";
import { Box } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import TokenPopover from "./TokenPopover";
import { accent, buttonReset, cellSx, chipSx, onAccent, textInputSx } from "./pickerStyles";

export type ClockDay = "today" | "tomorrow" | "sunday";

export type ClockChoice = {
  /** "HH:MM", eller phraseValue for «i løpet av dagen». */
  time: string;
  day: ClockDay;
  times: readonly string[];
  phraseValue: string;
  onPickTime: (time: string) => void;
  onPickDay: (day: ClockDay) => void;
};

const DAYS: Array<[ClockDay, string]> = [
  ["today", "I dag"],
  ["tomorrow", "I morgen"],
  ["sunday", "Søndag"],
];

/** Godtar 9, 14, 930, 0930, 9:30 og 9.30. */
function parseTypedTime(text: string): string | null {
  const m = text.trim().match(/^(\d{1,2})(?:[:.]?(\d{2}))?$/);
  if (!m) return null;
  const hours = Number(m[1]);
  const minutes = Number(m[2] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

const headingSx = {
  fontSize: "0.7rem",
  fontWeight: 700,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  color: "text.secondary",
} as const;

function ClockPanel({
  time,
  day,
  times,
  phraseValue,
  onPickTime,
  onPickDay,
  onDone,
  focusRef,
}: ClockChoice & { onDone: () => void; focusRef: RefObject<HTMLElement | null> }) {
  const isPhrase = time === phraseValue;
  const isPreset = times.includes(time);
  // null = ikke rørt, da vises et eget (ikke forhåndsvalgt) klokkeslett.
  const [typed, setTyped] = useState<string | null>(null);
  const [invalid, setInvalid] = useState(false);
  const shown = typed ?? (isPreset || isPhrase ? "" : time);

  const applyTyped = () => {
    if (typed === null) return;
    if (!typed.trim()) {
      setTyped(null);
      return;
    }
    const parsed = parseTypedTime(typed);
    if (!parsed) {
      setInvalid(true);
      return;
    }
    onPickTime(parsed);
    setTyped(null);
  };

  return (
    <Box sx={{ width: 264, display: "flex", flexDirection: "column", gap: 1 }}>
      <Box sx={headingSx}>Klokkeslett</Box>
      <Box
        role="group"
        aria-label="Klokkeslett"
        sx={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: "4px" }}
      >
        {times.map((option, i) => (
          <Box
            key={option}
            component="button"
            type="button"
            ref={option === time || (!isPreset && i === 0) ? focusRef : undefined}
            aria-label={`kl. ${option.slice(0, 2)}`}
            aria-pressed={option === time}
            onClick={() => {
              setTyped(null);
              setInvalid(false);
              onPickTime(option);
            }}
            sx={{
              ...cellSx(option === time),
              height: 40,
              p: 0,
              borderColor: option === time ? "transparent" : "divider",
            }}
          >
            {option.slice(0, 2)}
          </Box>
        ))}
      </Box>

      <Box
        component="button"
        type="button"
        aria-pressed={isPhrase}
        // Frasen har ingen dag, så det er ikke mer å velge.
        onClick={() => {
          onPickTime(phraseValue);
          onDone();
        }}
        sx={{
          ...chipSx,
          flex: "none",
          minHeight: 36,
          ...(isPhrase ? { bgcolor: accent, color: onAccent, borderColor: "transparent" } : {}),
          "&:hover": isPhrase ? { bgcolor: accent } : chipSx["&:hover"],
        }}
      >
        I løpet av dagen
      </Box>

      <Box
        component="input"
        type="text"
        inputMode="numeric"
        aria-label="Eget klokkeslett"
        aria-invalid={invalid}
        placeholder="Eget klokkeslett, f.eks. 09:30"
        value={shown}
        onChange={(e: ChangeEvent<HTMLInputElement>) => {
          setTyped(e.target.value);
          setInvalid(false);
        }}
        onBlur={applyTyped}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          applyTyped();
        }}
        sx={textInputSx(invalid)}
      />
      {invalid && (
        <Box role="alert" sx={{ fontSize: "0.75rem", color: "error.main" }}>
          Det er ikke et gyldig klokkeslett.
        </Box>
      )}

      <Box sx={{ ...headingSx, mt: 0.5 }}>Dag</Box>
      <Box
        role="group"
        aria-label="Dag"
        sx={{ display: "flex", gap: 0.5, p: 0.5, borderRadius: "12px", bgcolor: "action.hover" }}
      >
        {DAYS.map(([value, label]) => {
          const selected = !isPhrase && day === value;
          return (
            <Box
              key={value}
              component="button"
              type="button"
              disabled={isPhrase}
              aria-pressed={selected}
              onClick={() => onPickDay(value)}
              sx={{
                ...buttonReset,
                flex: 1,
                minHeight: 32,
                borderRadius: "9px",
                fontSize: "0.8rem",
                fontWeight: 700,
                bgcolor: selected ? "background.paper" : "transparent",
                color: selected ? accent : "text.secondary",
                "&:disabled": { cursor: "default", opacity: 0.45 },
              }}
            >
              {label}
            </Box>
          );
        })}
      </Box>

      <Box
        component="button"
        type="button"
        onClick={onDone}
        sx={{
          ...buttonReset,
          mt: 0.5,
          minHeight: 38,
          borderRadius: "12px",
          fontWeight: 700,
          fontSize: "0.85rem",
          bgcolor: accent,
          color: onAccent,
        }}
      >
        Ferdig
      </Box>
    </Box>
  );
}

/** KLOKKESLETT_DAG-token: klikk på tokenet i teksten for å velge tid og dag. */
export default function ClockTokenInput({
  value,
  sx,
  ...choice
}: ClockChoice & { value: string; sx: SxProps<Theme> }) {
  return (
    <TokenPopover label="KLOKKESLETT_DAG" value={value} sx={sx}>
      {(close, focusRef) => <ClockPanel {...choice} onDone={close} focusRef={focusRef} />}
    </TokenPopover>
  );
}
