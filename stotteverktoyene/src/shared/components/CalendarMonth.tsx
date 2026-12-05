import { Box, IconButton, Stack, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { MONTHS, WEEKDAYS, longDate, parseKey, startOfDay, toKey, weekdayIndex } from "../lib/calendarDates";

type Props = {
  /** Første dag i måneden som vises. */
  month: Date;
  onMonthChange: (month: Date) => void;
  /** Valgt dag, eller start på valgt område (yyyy-mm-dd). Tom streng = ingen valgt. */
  rangeStart?: string;
  /** Slutt på valgt område. Samme som rangeStart for én dag. */
  rangeEnd?: string;
  /** Tidligste dag som kan velges (yyyy-mm-dd). */
  minKey?: string;
  /** Seneste dag som kan velges (yyyy-mm-dd). */
  maxKey?: string;
  onPick: (key: string) => void;
  /** Musen eller tastaturfokus er over en dag, brukt til å forhåndsvise et område. */
  onHoverKey?: (key: string) => void;
  onLeave?: () => void;
};

/**
 * Appens egen månedskalender: mandag som første ukedag, norske måneder, valgt dag eller område
 * og ugyldige dager (før minKey / etter maxKey) som er deaktivert.
 */
export default function CalendarMonth({
  month,
  onMonthChange,
  rangeStart = "",
  rangeEnd = "",
  minKey,
  maxKey,
  onPick,
  onHoverKey,
  onLeave,
}: Props) {
  const todayKey = toKey(startOfDay(new Date()));
  const year = month.getFullYear();
  const m = month.getMonth();
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const offset = weekdayIndex(new Date(year, m, 1));

  const minDate = minKey ? parseKey(minKey) : null;
  const maxDate = maxKey ? parseKey(maxKey) : null;
  const canGoBack = !minDate || new Date(year, m, 0) >= minDate;
  const canGoForward = !maxDate || new Date(year, m + 1, 1) <= maxDate;

  const cells: (number | null)[] = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  return (
    <Stack spacing={1.5}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <IconButton
          size="small"
          aria-label="Forrige måned"
          disabled={!canGoBack}
          onClick={() => onMonthChange(new Date(year, m - 1, 1))}
        >
          <ChevronLeftRoundedIcon fontSize="small" />
        </IconButton>
        <Typography sx={{ fontWeight: 600, textTransform: "capitalize" }} aria-live="polite">
          {MONTHS[m]} {year}
        </Typography>
        <IconButton
          size="small"
          aria-label="Neste måned"
          disabled={!canGoForward}
          onClick={() => onMonthChange(new Date(year, m + 1, 1))}
        >
          <ChevronRightRoundedIcon fontSize="small" />
        </IconButton>
      </Stack>

      <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", rowGap: 0.25 }} onMouseLeave={onLeave}>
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
          const date = new Date(year, m, day);
          const key = toKey(date);
          const disabled = (minKey !== undefined && key < minKey) || (maxKey !== undefined && key > maxKey);
          const hasSelection = rangeStart !== "" && rangeEnd !== "";
          const isStart = hasSelection && key === rangeStart;
          const isEnd = hasSelection && key === rangeEnd;
          const inRange = hasSelection && key >= rangeStart && key <= rangeEnd;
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
                disabled={disabled}
                aria-label={longDate(date)}
                aria-pressed={isStart || isEnd}
                onClick={() => onPick(key)}
                onMouseEnter={() => onHoverKey?.(key)}
                onFocus={() => onHoverKey?.(key)}
                sx={(theme) => ({
                  width: 36,
                  height: 36,
                  border: key === todayKey && !(isStart || isEnd) ? "1px solid" : 0,
                  borderColor: "primary.main",
                  borderRadius: "50%",
                  font: "inherit",
                  fontSize: 13.5,
                  fontVariantNumeric: "tabular-nums",
                  cursor: disabled ? "default" : "pointer",
                  background: isStart || isEnd ? theme.palette.primary.main : "none",
                  color:
                    isStart || isEnd ? theme.palette.primary.contrastText : disabled ? "text.disabled" : "text.primary",
                  fontWeight: isStart || isEnd ? 700 : 400,
                  "&:hover:not(:disabled)": {
                    background: isStart || isEnd ? theme.palette.primary.main : alpha(theme.palette.text.primary, 0.12),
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
    </Stack>
  );
}
