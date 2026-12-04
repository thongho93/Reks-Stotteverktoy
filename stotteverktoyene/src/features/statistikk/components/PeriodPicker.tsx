import * as React from "react";
import { Box, Button, IconButton, Popover, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";

type Props = {
  /** yyyy-mm-dd */
  from: string;
  /** yyyy-mm-dd */
  to: string;
  onChange: (from: string, to: string) => void;
  disabled?: boolean;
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
const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function parseKey(key: string): Date | null {
  const m = key.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatNor(key: string) {
  const d = parseKey(key);
  return d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : key;
}

function formatLabel(from: string, to: string) {
  if (!from || !to) return "Velg periode";
  return from === to ? formatNor(from) : `${formatNor(from)}–${formatNor(to)}`;
}

function longDate(d: Date) {
  return `${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** Mandag = 0. */
const weekdayIndex = (d: Date) => (d.getDay() + 6) % 7;

function presets(today: Date): { label: string; range: [string, string] }[] {
  const monday = addDays(today, -weekdayIndex(today));
  const prevMonday = addDays(monday, -7);
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const prevMonthStart = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevMonthEnd = new Date(today.getFullYear(), today.getMonth(), 0);
  return [
    { label: "I dag", range: [toKey(today), toKey(today)] },
    { label: "I går", range: [toKey(addDays(today, -1)), toKey(addDays(today, -1))] },
    { label: "Siste 7 dager", range: [toKey(addDays(today, -6)), toKey(today)] },
    { label: "Siste 30 dager", range: [toKey(addDays(today, -29)), toKey(today)] },
    { label: "Denne uka", range: [toKey(monday), toKey(today)] },
    { label: "Forrige uke", range: [toKey(prevMonday), toKey(addDays(prevMonday, 6))] },
    { label: "Denne måneden", range: [toKey(monthStart), toKey(today)] },
    { label: "Forrige måned", range: [toKey(prevMonthStart), toKey(prevMonthEnd)] },
  ];
}

/**
 * Egen kalender for å velge periode: klikk først og siste dag, eller bruk en hurtigvalg.
 * Fremtidige dager kan ikke velges, siden det ikke finnes statistikk for dem.
 */
export default function PeriodPicker({ from, to, onChange, disabled }: Props) {
  const [anchorEl, setAnchorEl] = React.useState<HTMLElement | null>(null);
  const [viewMonth, setViewMonth] = React.useState(() => new Date());
  const [pendingStart, setPendingStart] = React.useState<string | null>(null);
  const [hoverKey, setHoverKey] = React.useState<string | null>(null);

  const today = startOfDay(new Date());
  const todayKey = toKey(today);
  const open = Boolean(anchorEl);

  const openPicker = (el: HTMLElement) => {
    const end = parseKey(to) ?? today;
    setViewMonth(new Date(end.getFullYear(), end.getMonth(), 1));
    setPendingStart(null);
    setHoverKey(null);
    setAnchorEl(el);
  };

  const close = () => {
    setAnchorEl(null);
    setPendingStart(null);
    setHoverKey(null);
  };

  const pick = (key: string) => {
    if (!pendingStart) {
      setPendingStart(key);
      setHoverKey(key);
      return;
    }
    const [a, b] = pendingStart <= key ? [pendingStart, key] : [key, pendingStart];
    onChange(a, b);
    close();
  };

  // Området som tegnes: det som er i ferd med å velges, ellers gjeldende periode.
  const [rangeA, rangeB] = pendingStart
    ? (() => {
        const other = hoverKey ?? pendingStart;
        return pendingStart <= other ? [pendingStart, other] : [other, pendingStart];
      })()
    : [from, to];

  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const offset = weekdayIndex(new Date(year, month, 1));
  const canGoForward = new Date(year, month + 1, 1) <= today;

  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <>
      <Button
        variant="outlined"
        color="inherit"
        disabled={disabled}
        onClick={(e) => openPicker(e.currentTarget)}
        startIcon={<CalendarMonthRoundedIcon />}
        aria-haspopup="dialog"
        aria-expanded={open}
        sx={{
          minWidth: 230,
          justifyContent: "flex-start",
          textTransform: "none",
          fontWeight: 500,
          fontVariantNumeric: "tabular-nums",
          borderColor: "divider",
        }}
      >
        {formatLabel(from, to)}
      </Button>

      <Popover
        open={open}
        anchorEl={anchorEl}
        onClose={close}
        anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        slotProps={{ paper: { sx: { mt: 1, p: 2, borderRadius: 3, width: 320 } } }}
      >
        <Stack spacing={1.5} role="dialog" aria-label="Velg periode">
          <Stack direction="row" sx={{ flexWrap: "wrap", gap: 0.75 }}>
            {presets(today).map((p) => {
              const active = !pendingStart && p.range[0] === from && p.range[1] === to;
              return (
              <Button
                key={p.label}
                size="small"
                variant={active ? "contained" : "outlined"}
                color={active ? "primary" : "inherit"}
                onClick={() => {
                  onChange(p.range[0], p.range[1]);
                  close();
                }}
                sx={{ textTransform: "none", borderRadius: 999, py: 0.25, px: 1.25, fontSize: 12.5, borderColor: "divider" }}
              >
                {p.label}
              </Button>
              );
            })}
          </Stack>

          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <IconButton
              size="small"
              aria-label="Forrige måned"
              onClick={() => setViewMonth(new Date(year, month - 1, 1))}
            >
              <ChevronLeftRoundedIcon fontSize="small" />
            </IconButton>
            <Typography sx={{ fontWeight: 600, textTransform: "capitalize" }} aria-live="polite">
              {MONTHS[month]} {year}
            </Typography>
            <IconButton
              size="small"
              aria-label="Neste måned"
              disabled={!canGoForward}
              onClick={() => setViewMonth(new Date(year, month + 1, 1))}
            >
              <ChevronRightRoundedIcon fontSize="small" />
            </IconButton>
          </Stack>

          <Box
            sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 0.25 }}
            onMouseLeave={() => pendingStart && setHoverKey(pendingStart)}
          >
            {WEEKDAYS.map((w) => (
              <Typography
                key={w}
                variant="caption"
                color="text.secondary"
                sx={{ textAlign: "center", py: 0.5, fontWeight: 600 }}
              >
                {w}
              </Typography>
            ))}
            {cells.map((day, i) => {
              if (day === null) return <Box key={`e${i}`} />;
              const date = new Date(year, month, day);
              const key = toKey(date);
              const future = key > todayKey;
              const isStart = key === rangeA;
              const isEnd = key === rangeB;
              const inRange = key >= rangeA && key <= rangeB;
              const col = (offset + day - 1) % 7;
              const edgeStart = isStart || col === 0 || day === 1;
              const edgeEnd = isEnd || col === 6 || day === daysInMonth;
              return (
                <Box
                  key={key}
                  sx={(theme) => ({
                    bgcolor: inRange ? alpha(theme.palette.primary.main, 0.2) : "transparent",
                    borderTopLeftRadius: inRange && edgeStart ? 999 : 0,
                    borderBottomLeftRadius: inRange && edgeStart ? 999 : 0,
                    borderTopRightRadius: inRange && edgeEnd ? 999 : 0,
                    borderBottomRightRadius: inRange && edgeEnd ? 999 : 0,
                    display: "flex",
                    justifyContent: "center",
                  })}
                >
                  <Box
                    component="button"
                    type="button"
                    disabled={future}
                    aria-label={longDate(date)}
                    aria-pressed={isStart || isEnd}
                    onClick={() => pick(key)}
                    onMouseEnter={() => pendingStart && setHoverKey(key)}
                    onFocus={() => pendingStart && setHoverKey(key)}
                    sx={(theme) => ({
                      width: 36,
                      height: 36,
                      border: key === todayKey && !(isStart || isEnd) ? "1px solid" : 0,
                      borderColor: "primary.main",
                      borderRadius: "50%",
                      font: "inherit",
                      fontSize: 13.5,
                      fontVariantNumeric: "tabular-nums",
                      cursor: future ? "default" : "pointer",
                      background: isStart || isEnd ? theme.palette.primary.main : "none",
                      color: isStart || isEnd ? theme.palette.primary.contrastText : future ? "text.disabled" : "text.primary",
                      fontWeight: isStart || isEnd ? 700 : 400,
                      "&:hover:not(:disabled)": {
                        background:
                          isStart || isEnd ? theme.palette.primary.main : alpha(theme.palette.text.primary, 0.12),
                      },
                      "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                    })}
                  >
                    {day}
                  </Box>
                </Box>
              );
            })}
          </Box>

          <Typography variant="caption" color="text.secondary">
            {pendingStart ? "Velg siste dag i perioden." : "Velg første og siste dag, eller et hurtigvalg."}
          </Typography>
        </Stack>
      </Popover>
    </>
  );
}
