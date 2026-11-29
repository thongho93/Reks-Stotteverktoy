import { useLayoutEffect, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent, RefObject } from "react";
import { Box, IconButton } from "@mui/material";
import { alpha } from "@mui/material/styles";
import type { Theme } from "@mui/material/styles";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";

type Props = {
  /** yyyy-mm-dd. Utelates når bare måned kan velges. */
  dateIso?: string;
  /** yyyy-mm. */
  monthIso: string;
  onPickDate?: (iso: string) => void;
  onPickMonth: (iso: string) => void;
  onDone: () => void;
  /** Settes på elementet som skal ha fokus når velgeren åpnes. */
  focusRef: RefObject<HTMLElement | null>;
};

const MONTHS = [
  "januar",
  "februar",
  "mars",
  "april",
  "mai",
  "juni",
  "juli",
  "august",
  "september",
  "oktober",
  "november",
  "desember",
];
const WEEKDAYS = ["ma", "ti", "on", "to", "fr", "lø", "sø"];

const pad = (n: number) => String(n).padStart(2, "0");
const toIso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (d: Date, days: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);

// 31. januar + 1 måned skal bli 28./29. februar, ikke begynnelsen av mars.
const addMonths = (d: Date, months: number) => {
  const lastDay = new Date(d.getFullYear(), d.getMonth() + months + 1, 0).getDate();
  return new Date(d.getFullYear(), d.getMonth() + months, Math.min(d.getDate(), lastDay));
};

const parseIso = (iso: string): Date | null => {
  const m = iso.match(/^(\d{4})-(\d{2})(?:-(\d{2}))?$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3] ?? 1)) : null;
};

/** Godtar 24.12, 24.12.26, 24.12.2026, 2412, 241226 og 24122026. */
function parseTypedDate(text: string, fallbackYear: number): Date | null {
  const trimmed = text.trim();
  const parts = /^\d+$/.test(trimmed)
    ? [trimmed.slice(0, 2), trimmed.slice(2, 4), trimmed.slice(4)].filter(Boolean)
    : trimmed.split(/[./\s-]+/).filter(Boolean);
  if (parts.length < 2 || parts.length > 3) return null;

  const [day, month] = [Number(parts[0]), Number(parts[1])];
  const rawYear = parts[2] ?? String(fallbackYear);
  if (rawYear.length !== 2 && rawYear.length !== 4) return null;
  const year = rawYear.length === 2 ? 2000 + Number(rawYear) : Number(rawYear);

  const date = new Date(year, month - 1, day);
  const isReal = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return isReal ? date : null;
}

const accent = (theme: Theme) => (theme.palette.mode === "dark" ? "#6fcf97" : "#2c7d53");
const onAccent = (theme: Theme) => (theme.palette.mode === "dark" ? "#06140c" : "#ffffff");

const buttonReset = {
  font: "inherit",
  color: "inherit",
  background: "transparent",
  border: "1px solid transparent",
  cursor: "pointer",
  "&:focus-visible": { outline: "2px solid", outlineColor: accent, outlineOffset: "1px" },
} as const;

const cellSx = (selected: boolean, current: boolean) =>
  ({
    ...buttonReset,
    borderRadius: "10px",
    fontSize: "0.85rem",
    fontWeight: selected || current ? 700 : 500,
    fontVariantNumeric: "tabular-nums",
    borderColor: current && !selected ? accent : "transparent",
    bgcolor: selected ? accent : "transparent",
    color: selected ? onAccent : "inherit",
    "&:hover": { bgcolor: selected ? accent : (theme: Theme) => alpha(accent(theme), 0.16) },
  }) as const;

const chipSx = {
  ...buttonReset,
  flex: 1,
  minHeight: 32,
  borderRadius: "999px",
  borderColor: "divider",
  fontSize: "0.78rem",
  fontWeight: 600,
  whiteSpace: "nowrap",
  "&:hover": { borderColor: accent, bgcolor: (theme: Theme) => alpha(accent(theme), 0.12) },
} as const;

export default function DatePickerPanel({
  dateIso,
  monthIso,
  onPickDate,
  onPickMonth,
  onDone,
  focusRef,
}: Props) {
  const today = new Date();
  const selectedDay = parseIso(dateIso ?? "");
  const selectedMonth = parseIso(monthIso);
  const canPickDay = Boolean(onPickDate);

  const [mode, setMode] = useState<"day" | "month">(
    canPickDay && !(selectedMonth && !selectedDay) ? "day" : "month",
  );
  // Dagen tastaturet står på. Måneden og året som vises følger den.
  const [cursor, setCursor] = useState<Date>(selectedDay ?? selectedMonth ?? today);
  const [typed, setTyped] = useState("");
  const [invalid, setInvalid] = useState(false);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const moveFocus = useRef(false);

  useLayoutEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
  }, [cursor]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();

  const pickDay = (d: Date) => {
    onPickDate?.(toIso(d));
    onDone();
  };
  const pickMonth = (y: number, m: number) => {
    onPickMonth(`${y}-${pad(m + 1)}`);
    onDone();
  };

  const onGridKeyDown = (e: KeyboardEvent) => {
    const steps: Record<string, () => Date> =
      mode === "day"
        ? {
            ArrowLeft: () => addDays(cursor, -1),
            ArrowRight: () => addDays(cursor, 1),
            ArrowUp: () => addDays(cursor, -7),
            ArrowDown: () => addDays(cursor, 7),
            PageUp: () => addMonths(cursor, -1),
            PageDown: () => addMonths(cursor, 1),
          }
        : {
            ArrowLeft: () => addMonths(cursor, -1),
            ArrowRight: () => addMonths(cursor, 1),
            ArrowUp: () => addMonths(cursor, -3),
            ArrowDown: () => addMonths(cursor, 3),
            PageUp: () => addMonths(cursor, -12),
            PageDown: () => addMonths(cursor, 12),
          };
    const step = steps[e.key];
    if (!step) return;
    e.preventDefault();
    moveFocus.current = true;
    setCursor(step());
  };

  // Seks hele uker fra mandagen før den første, så høyden ikke hopper mellom måneder.
  const firstOfMonth = new Date(year, month, 1);
  const gridStart = addDays(firstOfMonth, -((firstOfMonth.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));

  const shortcuts =
    mode === "day"
      ? [
          { label: "I dag", pick: () => pickDay(today) },
          { label: "I morgen", pick: () => pickDay(addDays(today, 1)) },
          { label: "Om 1 uke", pick: () => pickDay(addDays(today, 7)) },
        ]
      : [
          { label: "Denne måneden", pick: () => pickMonth(today.getFullYear(), today.getMonth()) },
          {
            label: "Neste måned",
            pick: () => {
              const next = addMonths(today, 1);
              pickMonth(next.getFullYear(), next.getMonth());
            },
          },
        ];

  return (
    <Box sx={{ width: 280, display: "flex", flexDirection: "column", gap: 1.25 }}>
      {canPickDay && (
        <Box
          role="group"
          aria-label="Hva vil du velge"
          sx={{ display: "flex", gap: 0.5, p: 0.5, borderRadius: "12px", bgcolor: "action.hover" }}
        >
          {(
            [
              ["day", "Dato"],
              ["month", "Bare måned"],
            ] as const
          ).map(([value, label]) => (
            <Box
              key={value}
              component="button"
              type="button"
              aria-pressed={mode === value}
              onClick={() => setMode(value)}
              sx={{
                ...buttonReset,
                flex: 1,
                minHeight: 30,
                borderRadius: "9px",
                fontSize: "0.8rem",
                fontWeight: 700,
                bgcolor: mode === value ? "background.paper" : "transparent",
                color: mode === value ? accent : "text.secondary",
              }}
            >
              {label}
            </Box>
          ))}
        </Box>
      )}

      {mode === "day" && (
        <Box>
          <Box
            component="input"
            ref={focusRef}
            type="text"
            inputMode="numeric"
            aria-label="Skriv dato"
            aria-invalid={invalid}
            placeholder="Skriv dato, f.eks. 24.12"
            value={typed}
            onChange={(e: ChangeEvent<HTMLInputElement>) => {
              setTyped(e.target.value);
              setInvalid(false);
              const parsed = parseTypedDate(e.target.value, today.getFullYear());
              if (parsed) setCursor(parsed);
            }}
            onKeyDown={(e: KeyboardEvent) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                gridRef.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
                return;
              }
              if (e.key !== "Enter") return;
              e.preventDefault();
              const parsed = parseTypedDate(typed, today.getFullYear());
              if (parsed) pickDay(parsed);
              else setInvalid(Boolean(typed.trim()));
            }}
            sx={{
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
            }}
          />
          {invalid && (
            <Box role="alert" sx={{ mt: 0.5, fontSize: "0.75rem", color: "error.main" }}>
              Det er ikke en gyldig dato.
            </Box>
          )}
        </Box>
      )}

      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <IconButton
          size="small"
          aria-label={mode === "day" ? "Forrige måned" : "Forrige år"}
          onClick={() => setCursor(addMonths(cursor, mode === "day" ? -1 : -12))}
        >
          <ChevronLeftIcon fontSize="small" />
        </IconButton>
        <Box aria-live="polite" sx={{ fontSize: "0.9rem", fontWeight: 700 }}>
          {mode === "day" ? `${MONTHS[month][0].toUpperCase()}${MONTHS[month].slice(1)} ${year}` : year}
        </Box>
        <IconButton
          size="small"
          aria-label={mode === "day" ? "Neste måned" : "Neste år"}
          onClick={() => setCursor(addMonths(cursor, mode === "day" ? 1 : 12))}
        >
          <ChevronRightIcon fontSize="small" />
        </IconButton>
      </Box>

      {mode === "day" ? (
        <Box
          ref={gridRef}
          onKeyDown={onGridKeyDown}
          sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "2px" }}
        >
          {WEEKDAYS.map((day) => (
            <Box
              key={day}
              aria-hidden
              sx={{
                textAlign: "center",
                pb: 0.5,
                fontSize: "0.7rem",
                fontWeight: 700,
                textTransform: "uppercase",
                color: "text.secondary",
              }}
            >
              {day}
            </Box>
          ))}
          {days.map((d) => {
            const iso = toIso(d);
            const selected = iso === dateIso;
            return (
              <Box
                key={iso}
                component="button"
                type="button"
                tabIndex={iso === toIso(cursor) ? 0 : -1}
                aria-label={`${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`}
                aria-pressed={selected}
                aria-current={iso === toIso(today) ? "date" : undefined}
                onClick={() => pickDay(d)}
                sx={{
                  ...cellSx(selected, iso === toIso(today)),
                  height: 34,
                  p: 0,
                  opacity: d.getMonth() === month || selected ? 1 : 0.38,
                }}
              >
                {d.getDate()}
              </Box>
            );
          })}
        </Box>
      ) : (
        <Box
          ref={gridRef}
          onKeyDown={onGridKeyDown}
          sx={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "4px" }}
        >
          {MONTHS.map((name, m) => {
            const selected = `${year}-${pad(m + 1)}` === monthIso;
            return (
              <Box
                key={name}
                component="button"
                type="button"
                // Uten datofeltet er det valgte måneden som får fokus ved åpning.
                ref={!canPickDay && m === month ? focusRef : undefined}
                tabIndex={m === month ? 0 : -1}
                aria-label={`${name} ${year}`}
                aria-pressed={selected}
                onClick={() => pickMonth(year, m)}
                sx={{
                  ...cellSx(selected, year === today.getFullYear() && m === today.getMonth()),
                  height: 44,
                  textTransform: "capitalize",
                }}
              >
                {name.slice(0, 3)}
              </Box>
            );
          })}
        </Box>
      )}

      <Box sx={{ display: "flex", gap: 0.75, pt: 1.25, borderTop: "1px solid", borderColor: "divider" }}>
        {shortcuts.map((s) => (
          <Box key={s.label} component="button" type="button" onClick={s.pick} sx={chipSx}>
            {s.label}
          </Box>
        ))}
      </Box>

      {(selectedDay || selectedMonth) && (
        <Box
          component="button"
          type="button"
          onClick={() => {
            onPickMonth("");
            onDone();
          }}
          sx={{ ...buttonReset, fontSize: "0.78rem", color: "text.secondary", textDecoration: "underline" }}
        >
          Fjern valget
        </Box>
      )}
    </Box>
  );
}
