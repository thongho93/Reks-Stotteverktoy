import * as React from "react";
import { Button, Popover, Stack, Typography } from "@mui/material";
import CalendarMonthRoundedIcon from "@mui/icons-material/CalendarMonthRounded";
import CalendarMonth from "../../../shared/components/CalendarMonth";
import { addDays, pad, parseKey, startOfDay, toKey, weekdayIndex } from "../../../shared/lib/calendarDates";

type Props = {
  /** yyyy-mm-dd */
  from: string;
  /** yyyy-mm-dd */
  to: string;
  onChange: (from: string, to: string) => void;
  disabled?: boolean;
};

function formatNor(key: string) {
  const d = parseKey(key);
  return d ? `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}` : key;
}

function formatLabel(from: string, to: string) {
  if (!from || !to) return "Velg periode";
  return from === to ? formatNor(from) : `${formatNor(from)}–${formatNor(to)}`;
}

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

          <CalendarMonth
            month={viewMonth}
            onMonthChange={setViewMonth}
            rangeStart={rangeA}
            rangeEnd={rangeB}
            maxKey={todayKey}
            onPick={pick}
            onHoverKey={(key) => pendingStart && setHoverKey(key)}
            onLeave={() => pendingStart && setHoverKey(pendingStart)}
          />

          <Typography variant="caption" color="text.secondary">
            {pendingStart ? "Velg siste dag i perioden." : "Velg første og siste dag, eller et hurtigvalg."}
          </Typography>
        </Stack>
      </Popover>
    </>
  );
}
