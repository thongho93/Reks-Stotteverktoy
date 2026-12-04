import * as React from "react";
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  IconButton,
  LinearProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
} from "@mui/material";
import ChevronLeftRoundedIcon from "@mui/icons-material/ChevronLeftRounded";
import ChevronRightRoundedIcon from "@mui/icons-material/ChevronRightRounded";
import { collection, getDocs } from "firebase/firestore";
import { auth, db } from "../../../firebase/firebase";
import { DEV_ADMIN } from "../../../app/auth/useAuthUser";
import { buildMockUsageDay } from "../lib/devMockUsage";
import { PAGE_GUTTER_X, PAGE_GUTTER_Y, PAGE_MAX_WIDTH } from "../../../app/pageLayout";

type ViewMode = "day" | "week" | "month";

type TotalsRow = {
  key: string;
  label: string;
  pageViews: number;
  copies: number;
};

type UserAggRow = {
  uid: string;
  firstName?: string;
  email?: string;
  displayName?: string;
  pageViews: number;
  copies: number;
  lastPage?: string;
  updatedAt?: { toMillis: () => number };
};

type PathUsageRow = {
  pathKey: string;
  path: string;
  views: number;
  uniqueUsers: number;
};

type ItemRow = {
  key: string;
  feature: string;
  label: string;
  views: number;
  copies: number;
  users: number;
  copyUsers: number;
};

type ActionRow = { feature: string; action: string; count: number };

type DetailStats = {
  items: ItemRow[];
  actions: ActionRow[];
  copyPages: { path: string; count: number }[];
};

const EMPTY_DETAIL: DetailStats = { items: [], actions: [], copyPages: [] };

const FEATURE_NAMES: Record<string, string> = {
  home: "Forsiden",
  omeq: "OMEQ-beregning",
  lagerbeholdning: "Lagerbeholdning",
  standardtekster: "Standardtekster",
  interaksjoner: "Interaksjonssøk",
  produktograd: "Produkt og råd",
  anbrudd: "Innkjøp og anbrudd",
  produktskjema: "Produktskjema",
  tilbakemelding: "Notater",
  profil: "Profil",
  statistikk: "Statistikk",
  rekspert: "Rekspert",
  other: "Annet",
};

const ACTION_NAMES: Record<string, string> = {
  view: "Sett på",
  copy: "Kopiert",
  search: "Søkt",
  analyse: "Lagerliste analysert",
  kopiert_med_tittel: "Notat kopiert med tittel",
  kopiert_uten_tittel: "Notat kopiert uten tittel",
};

type PeriodTotals = {
  pageViews: number;
  copies: number;
  activeUsers: number;
  sessions: number;
};

const EMPTY_PERIOD_TOTALS: PeriodTotals = {
  pageViews: 0,
  copies: 0,
  activeUsers: 0,
  sessions: 0,
};


function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toDateKey(d: Date) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDays(date: Date, days: number) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

function atStartOfDay(date: Date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function getRangeForAnchor(anchorInput: Date, mode: ViewMode) {
  const anchor = atStartOfDay(anchorInput);
  const today = atStartOfDay(new Date());

  if (mode === "day") {
    return { from: anchor, to: anchor };
  }

  if (mode === "week") {
    const weekStart = startOfIsoWeekMonday(anchor);
    return { from: weekStart, to: anchor };
  }

  const monthStart = startOfMonth(anchor);
  const monthEnd = endOfMonth(anchor);
  return { from: monthStart, to: isSameYearMonth(anchor, today) ? today : monthEnd };
}

function shiftAnchorByMode(anchorInput: Date, mode: ViewMode, direction: -1 | 1) {
  const anchor = atStartOfDay(anchorInput);

  if (mode === "day") return addDays(anchor, direction);
  if (mode === "week") return addDays(anchor, direction * 7);
  return new Date(anchor.getFullYear(), anchor.getMonth() + direction, 1);
}

function parseDateKey(input: string) {
  const s = String(input || "").trim();

  const iso = /^\d{4}-\d{2}-\d{2}$/;
  const nor = /^\d{2}\.\d{2}\.\d{4}$/;

  if (iso.test(s)) {
    const [y, m, d] = s.split("-").map((x) => Number(x));
    return new Date(y, (m ?? 1) - 1, d ?? 1);
  }

  if (nor.test(s)) {
    const [d, m, y] = s.split(".").map((x) => Number(x));
    return new Date(y, (m ?? 1) - 1, d ?? 1);
  }

  return new Date(NaN);
}

function isValidDate(d: Date) {
  return !Number.isNaN(d.getTime());
}

function listDateKeysInclusive(fromKey: string, toKey: string) {
  const start = parseDateKey(fromKey);
  const end = parseDateKey(toKey);

  if (!isValidDate(start) || !isValidDate(end)) {
    return [];
  }

  const keys: string[] = [];
  const cur = new Date(start);
  while (cur <= end) {
    keys.push(toDateKey(cur));
    cur.setDate(cur.getDate() + 1);
  }
  return keys;
}

function startOfIsoWeekMonday(date: Date) {
  const d = new Date(date);
  const day = (d.getDay() + 6) % 7;
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - day);
  return d;
}

function endOfIsoWeekSunday(date: Date) {
  const start = startOfIsoWeekMonday(date);
  const end = new Date(start);
  end.setDate(start.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function startOfMonth(date: Date) {
  const d = new Date(date);
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfMonth(date: Date) {
  const d = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isSameYearMonth(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();
}

function getIsoWeekKey(date: Date) {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const isoYear = utc.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${pad2(weekNo)}`;
}

function formatNorDate(d: Date) {
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()}`;
}

function formatDashDateKey(dateKey: string) {
  const d = parseDateKey(dateKey);
  if (!isValidDate(d)) return dateKey;
  return `${pad2(d.getDate())}-${pad2(d.getMonth() + 1)}-${d.getFullYear()}`;
}

function groupByIsoWeeks(dayRows: TotalsRow[]) {
  const map = new Map<
    string,
    {
      weekStart: Date;
      weekEnd: Date;
      pageViews: number;
      copies: number;
    }
  >();

  for (const r of dayRows) {
    const d = parseDateKey(r.key);
    if (!isValidDate(d)) continue;

    const weekKey = getIsoWeekKey(d);
    const weekStart = startOfIsoWeekMonday(d);

    const prev = map.get(weekKey);
    if (!prev) {
      map.set(weekKey, {
        weekStart,
        weekEnd: endOfIsoWeekSunday(d),
        pageViews: r.pageViews,
        copies: r.copies,
      });
    } else {
      prev.pageViews += r.pageViews;
      prev.copies += r.copies;
    }
  }

  return [...map.entries()]
    .sort((a, b) => a[1].weekStart.getTime() - b[1].weekStart.getTime())
    .map(([weekKey, v]) => {
      const label = `${formatNorDate(v.weekStart)}–${formatNorDate(v.weekEnd)}`;
      return {
        key: weekKey,
        label,
        pageViews: v.pageViews,
        copies: v.copies,
      } satisfies TotalsRow;
    });
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

function getMonthLabel(date: Date) {
  return date.toLocaleDateString("nb-NO", { month: "long", year: "numeric" });
}

function groupByMonths(dayRows: TotalsRow[]) {
  const map = new Map<
    string,
    {
      monthStart: Date;
      pageViews: number;
      copies: number;
    }
  >();

  for (const r of dayRows) {
    const d = parseDateKey(r.key);
    if (!isValidDate(d)) continue;

    const monthKey = getMonthKey(d);
    const monthStart = startOfMonth(d);
    const prev = map.get(monthKey);

    if (!prev) {
      map.set(monthKey, {
        monthStart,
        pageViews: r.pageViews,
        copies: r.copies,
      });
    } else {
      prev.pageViews += r.pageViews;
      prev.copies += r.copies;
    }
  }

  return [...map.entries()]
    .sort((a, b) => a[1].monthStart.getTime() - b[1].monthStart.getTime())
    .map(([monthKey, v]) => ({
      key: monthKey,
      label: getMonthLabel(v.monthStart),
      pageViews: v.pageViews,
      copies: v.copies,
    }));
}

function asCount(value: unknown): number {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}


function parsePathCounterMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object") return {};

  const entries = raw as Record<string, unknown>;
  const out: Record<string, number> = {};

  for (const [key, value] of Object.entries(entries)) {
    const count = asCount(value);
    if (!count) continue;
    out[key] = (out[key] ?? 0) + count;
  }

  return out;
}

function parsePathLabelMap(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};

  const entries = raw as Record<string, unknown>;
  const out: Record<string, string> = {};

  for (const [key, value] of Object.entries(entries)) {
    if (typeof value !== "string") continue;
    const label = value.trim();
    if (!label) continue;
    out[key] = label;
  }

  return out;
}

// Eldre dokumenter har feltene lagret med punktum i navnet ("pageViewsByPath.omeq") fordi
// logUsage tidligere brukte setDoc med dotted nøkler. Nye dokumenter har nøstede kart.
// Vi leser begge formene, slik at historikken ikke forsvinner.
function collectDottedFields(data: Record<string, unknown>, prefix: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (key.startsWith(prefix) && key.length > prefix.length) {
      out[key.slice(prefix.length)] = value;
    }
  }
  return out;
}

function readPathCounters(data: Record<string, unknown>): Record<string, number> {
  const nested = parsePathCounterMap(data.pageViewsByPath);
  const legacy = parsePathCounterMap(collectDottedFields(data, "pageViewsByPath."));
  const out: Record<string, number> = { ...legacy };
  for (const [key, count] of Object.entries(nested)) {
    out[key] = (out[key] ?? 0) + count;
  }
  return out;
}

function readPathLabels(data: Record<string, unknown>): Record<string, string> {
  return {
    ...parsePathLabelMap(collectDottedFields(data, "pathLabels.")),
    ...parsePathLabelMap(data.pathLabels),
  };
}

// items.<funksjon>__<id> = { feature, label, view, copy } og actionCounts.<funksjon>.<handling>,
// skrevet av logItem/logAction i shared/services/usage.ts.
function parseItems(raw: unknown): { key: string; feature: string; label: string; views: number; copies: number }[] {
  if (!raw || typeof raw !== "object") return [];
  const out: { key: string; feature: string; label: string; views: number; copies: number }[] = [];
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!value || typeof value !== "object") continue;
    const v = value as Record<string, unknown>;
    const feature = typeof v.feature === "string" ? v.feature : key.split("__")[0];
    const label = typeof v.label === "string" && v.label.trim() ? v.label.trim() : key.split("__").slice(1).join("__") || key;
    const views = asCount(v.view);
    const copies = asCount(v.copy);
    if (views || copies) out.push({ key, feature, label, views, copies });
  }
  return out;
}

function parseActionCounts(raw: unknown): ActionRow[] {
  if (!raw || typeof raw !== "object") return [];
  const out: ActionRow[] = [];
  for (const [feature, actions] of Object.entries(raw as Record<string, unknown>)) {
    if (!actions || typeof actions !== "object") continue;
    for (const [action, value] of Object.entries(actions as Record<string, unknown>)) {
      const count = asCount(value);
      if (count) out.push({ feature, action, count });
    }
  }
  return out;
}

function pathFromCounterKey(pathKey: string): string {
  if (!pathKey || pathKey === "root") return "/";
  const reconstructed = pathKey.replace(/__/g, "/").replace(/_/g, "-");
  return reconstructed.startsWith("/") ? reconstructed : `/${reconstructed}`;
}

function featureName(feature: string) {
  return FEATURE_NAMES[feature] ?? feature;
}

// Farger for de to målene som går igjen i hele siden: sett på og kopiert.
const VIEW_COLOR = "#338ced";
const COPY_COLOR = "#e76624";
// Kategorifarger i fast rekkefølge, validert mot mørk flate. Resten samles i «Andre».
const CATEGORY_COLORS = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b"];
const OTHER_COLOR = "#6b7686";

type ShareRow = { key: string; label: string; count: number; color: string; share: number };

function toShareRows(entries: { key: string; label: string; count: number }[], maxNamed = 5): ShareRow[] {
  const sorted = entries.filter((e) => e.count > 0).sort((a, b) => b.count - a.count);
  const total = sorted.reduce((sum, e) => sum + e.count, 0);
  if (total === 0) return [];
  const named = sorted.slice(0, maxNamed);
  const restCount = sorted.slice(maxNamed).reduce((sum, e) => sum + e.count, 0);
  const rows = named.map((e, i) => ({ ...e, color: CATEGORY_COLORS[i] }));
  if (restCount > 0) rows.push({ key: "__andre", label: "Andre", count: restCount, color: OTHER_COLOR });
  return rows.map((r) => ({ ...r, share: (r.count / total) * 100 }));
}

function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  const pct = max > 0 ? Math.max(value > 0 ? 2 : 0, Math.round((value / max) * 100)) : 0;
  return (
    <Box sx={{ flex: 1, height: 8, borderRadius: 4, bgcolor: "action.hover" }}>
      <Box sx={{ width: `${pct}%`, height: 8, borderRadius: 4, bgcolor: color }} />
    </Box>
  );
}

function CountText({ children, minWidth = 44 }: { children: React.ReactNode; minWidth?: number }) {
  return (
    <Typography
      component="strong"
      sx={{ minWidth, textAlign: "right", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}
    >
      {children}
    </Typography>
  );
}

function ListRow({ columns, children }: { columns: string; children: React.ReactNode }) {
  return (
    <Box
      sx={{
        display: "grid",
        gridTemplateColumns: columns,
        columnGap: 2,
        alignItems: "center",
        py: 1.5,
        borderTop: "1px solid",
        borderColor: "divider",
      }}
    >
      {children}
    </Box>
  );
}

function SeriesLegend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <Stack direction="row" spacing={2} sx={{ flexWrap: "wrap" }}>
      {items.map((i) => (
        <Stack key={i.label} direction="row" spacing={0.875} alignItems="center">
          <Box sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: i.color }} />
          <Typography variant="body2" color="text.secondary">
            {i.label}
          </Typography>
        </Stack>
      ))}
    </Stack>
  );
}

function StatSection({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Box component="section" sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-end" sx={{ flexWrap: "wrap", gap: 1.5 }}>
        <Box>
          <Typography variant="h5" component="h2" sx={{ fontWeight: 600 }}>
            {title}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {subtitle}
          </Typography>
        </Box>
        {action}
      </Stack>
      {children}
    </Box>
  );
}

function ShareList({ rows, unit, mono }: { rows: ShareRow[]; unit: string; mono?: boolean }) {
  return (
    <>
      <Box
        role="img"
        aria-label={`Fordeling av ${unit}`}
        sx={{ display: "flex", gap: "2px", height: 8, borderRadius: 4, overflow: "hidden" }}
      >
        {rows.map((r) => (
          <Box key={r.key} sx={{ width: `${r.share}%`, bgcolor: r.color }} />
        ))}
      </Box>
      <Box>
        {rows.map((r) => (
          <ListRow key={r.key} columns="minmax(150px, 1.6fr) 1fr 56px">
            <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
              <Box sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: r.color, flex: "none" }} />
              <Typography noWrap sx={mono ? { fontFamily: "monospace", fontSize: 13.5 } : undefined}>
                {r.label}
              </Typography>
            </Stack>
            <Typography sx={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
              <strong>{r.count.toLocaleString("nb-NO")}</strong>{" "}
              <Box component="span" sx={{ color: "text.secondary" }}>
                {unit}
              </Box>
            </Typography>
            <Typography sx={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
              {Math.round(r.share)} %
            </Typography>
          </ListRow>
        ))}
      </Box>
    </>
  );
}

export default function StatistikkPage() {
  const [from, setFrom] = React.useState(() =>
    toDateKey(getRangeForAnchor(new Date(), "day").from)
  );
  const [to, setTo] = React.useState(() => toDateKey(getRangeForAnchor(new Date(), "day").to));
  const [viewMode, setViewMode] = React.useState<ViewMode>("day");
  const [showAllUsers, setShowAllUsers] = React.useState(false);

  const [rows, setRows] = React.useState<TotalsRow[]>([]);
  const [pathRows, setPathRows] = React.useState<PathUsageRow[]>([]);
  const [detail, setDetail] = React.useState<DetailStats>(EMPTY_DETAIL);
  const [aggregatedUsers, setAggregatedUsers] = React.useState<UserAggRow[]>([]);
  const [periodTotals, setPeriodTotals] = React.useState<PeriodTotals>(EMPTY_PERIOD_TOTALS);

  const [loadingTotals, setLoadingTotals] = React.useState(false);
  const [loadingUsers, setLoadingUsers] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);


  const numberFormatter = React.useMemo(() => new Intl.NumberFormat("nb-NO"), []);

  const applyPresetRangeForMode = React.useCallback((mode: ViewMode) => {
    const range = getRangeForAnchor(new Date(), mode);
    setFrom(toDateKey(range.from));
    setTo(toDateKey(range.to));
  }, []);

  const navigatePeriod = React.useCallback(
    (direction: -1 | 1) => {
      const toDate = parseDateKey(to);
      if (!isValidDate(toDate)) return;

      const shiftedAnchor = shiftAnchorByMode(toDate, viewMode, direction);
      const today = atStartOfDay(new Date());
      if (direction > 0 && shiftedAnchor > today) return;

      const range = getRangeForAnchor(shiftedAnchor, viewMode);
      setFrom(toDateKey(range.from));
      setTo(toDateKey(range.to));
    },
    [to, viewMode]
  );

  const getSelectedRange = React.useCallback(() => {
    const fromDate = parseDateKey(from);
    const toDate = parseDateKey(to);

    if (!isValidDate(fromDate) || !isValidDate(toDate)) return null;
    if (fromDate > toDate) return null;

    const rangeStart = fromDate;
    const rangeEnd = toDate;
    const dateKeys = listDateKeysInclusive(toDateKey(rangeStart), toDateKey(rangeEnd));

    return {
      fromDate,
      toDate,
      rangeStart,
      rangeEnd,
      dateKeys,
    };
  }, [from, to]);

  const fetchStats = React.useCallback(async () => {
    setLoadingTotals(true);
    setLoadingUsers(true);
    setError(null);

    try {
      if (!from || !to) {
        setRows([]);
        setPathRows([]);
        setDetail(EMPTY_DETAIL);
        setAggregatedUsers([]);
        setPeriodTotals(EMPTY_PERIOD_TOTALS);
        setLoadingTotals(false);
        setLoadingUsers(false);
        return;
      }

      const fromDate = parseDateKey(from);
      const toDate = parseDateKey(to);

      if (!isValidDate(fromDate) || !isValidDate(toDate)) {
        setRows([]);
        setPathRows([]);
        setDetail(EMPTY_DETAIL);
        setAggregatedUsers([]);
        setPeriodTotals(EMPTY_PERIOD_TOTALS);
        setError("Ugyldig datoformat. Bruk dato-velgeren (yyyy-mm-dd).");
        setLoadingTotals(false);
        setLoadingUsers(false);
        return;
      }

      if (fromDate > toDate) {
        setRows([]);
        setPathRows([]);
        setDetail(EMPTY_DETAIL);
        setAggregatedUsers([]);
        setPeriodTotals(EMPTY_PERIOD_TOTALS);
        setError("Fra-dato kan ikke være etter til-dato.");
        setLoadingTotals(false);
        setLoadingUsers(false);
        return;
      }

      const range = getSelectedRange();
      if (!range) {
        setRows([]);
        setPathRows([]);
        setDetail(EMPTY_DETAIL);
        setAggregatedUsers([]);
        setPeriodTotals(EMPTY_PERIOD_TOTALS);
        setError("Ingen gyldig periode valgt.");
        setLoadingTotals(false);
        setLoadingUsers(false);
        return;
      }

      const { dateKeys } = range;

      // Kun dev: med fake admin finnes det ingen Firebase-bruker, så vi bruker mock-data.
      const useMock = DEV_ADMIN && !auth.currentUser;

      const ownerUids = new Set<string>();
      if (!useMock) {
        const ownerSnap = await getDocs(collection(db, "owners"));
        ownerSnap.forEach((d) => ownerUids.add(d.id));
      }

      // Hver dag leses én gang og deles mellom totalene og brukertabellen.
      const dayUsersCache = new Map<string, Promise<{ id: string; data: Record<string, unknown> }[]>>();
      const loadDayUsers = (dateKey: string) => {
        let cached = dayUsersCache.get(dateKey);
        if (!cached) {
          cached = useMock
            ? Promise.resolve(buildMockUsageDay(dateKey))
            : getDocs(collection(db, "usage_daily", dateKey, "users")).then((snap) =>
                snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
              );
          dayUsersCache.set(dateKey, cached);
        }
        return cached;
      };

      const userDateKeys = dateKeys;
      const dayTotals = new Map<string, TotalsRow>();
      const userAgg = new Map<string, UserAggRow>();

      const activeUsers = new Set<string>();
      const periodAccumulator: PeriodTotals = {
        pageViews: 0,
        copies: 0,
        activeUsers: 0,
        sessions: 0,
      };

      const itemAgg = new Map<string, ItemRow & { userSet: Set<string>; copyUserSet: Set<string> }>();
      const actionAgg = new Map<string, ActionRow>();
      const copiesByPath = new Map<string, number>();

      const pageViewsByPath = new Map<string, number>();
      const uniqueUsersByPath = new Map<string, Set<string>>();
      const pathLabelsByKey = new Map<string, string>();

      await Promise.all(
        dateKeys.map(async (dateKey) => {
          const dayUsers = await loadDayUsers(dateKey);

          const dayRow: TotalsRow = {
            key: dateKey,
            label: formatDashDateKey(dateKey),
            pageViews: 0,
            copies: 0,
          };

          dayUsers.forEach((d) => {
            const uid = d.id;
            if (ownerUids.has(uid)) return;

            const data = d.data;
            const pageViews = asCount(data.pageViews);
            const copies = asCount(data.copies);
            const sessions = asCount(data.sessions);

            dayRow.pageViews += pageViews;
            dayRow.copies += copies;

            periodAccumulator.pageViews += pageViews;
            periodAccumulator.copies += copies;
            periodAccumulator.sessions += sessions;
            activeUsers.add(uid);

            const pathMap = readPathCounters(data);
            const pathLabels = readPathLabels(data);
            for (const [pathKey, count] of Object.entries(pathMap)) {
              pageViewsByPath.set(pathKey, (pageViewsByPath.get(pathKey) ?? 0) + count);
              const usersForPath = uniqueUsersByPath.get(pathKey) ?? new Set<string>();
              usersForPath.add(uid);
              uniqueUsersByPath.set(pathKey, usersForPath);
              if (pathLabels[pathKey]) pathLabelsByKey.set(pathKey, pathLabels[pathKey]);
            }

            for (const it of parseItems(data.items)) {
              const prev = itemAgg.get(it.key) ?? { ...it, views: 0, copies: 0, users: 0, copyUsers: 0, userSet: new Set<string>(), copyUserSet: new Set<string>() };
              prev.views += it.views;
              prev.copies += it.copies;
              if (it.views > 0) prev.userSet.add(uid);
              if (it.copies > 0) prev.copyUserSet.add(uid);
              if (it.label) prev.label = it.label;
              itemAgg.set(it.key, prev);
            }

            for (const a of parseActionCounts(data.actionCounts)) {
              const key = `${a.feature}:${a.action}`;
              const prev = actionAgg.get(key) ?? { ...a, count: 0 };
              prev.count += a.count;
              actionAgg.set(key, prev);
            }

            for (const [pathKey, count] of Object.entries(parsePathCounterMap(data.copiesByPath))) {
              copiesByPath.set(pathKey, (copiesByPath.get(pathKey) ?? 0) + count);
              if (pathLabels[pathKey]) pathLabelsByKey.set(pathKey, pathLabels[pathKey]);
            }

          });

          dayTotals.set(dateKey, dayRow);
        })
      );
      setLoadingTotals(false);

      await Promise.all(
        userDateKeys.map(async (dateKey) => {
          const dayUsers = await loadDayUsers(dateKey);

          dayUsers.forEach((d) => {
            const uid = d.id;
            if (ownerUids.has(uid)) return;

            const data = d.data;

            const prev = userAgg.get(uid) ?? {
              uid,
              pageViews: 0,
              copies: 0,
            };

            prev.pageViews += asCount(data.pageViews);
            prev.copies += asCount(data.copies);

            const updatedAt = data.updatedAt;
            const firstName = typeof data.firstName === "string" ? data.firstName.trim() : "";
            const email = typeof data.email === "string" ? data.email.trim() : "";
            const displayName = firstName || email || `${uid.slice(0, 6)}…${uid.slice(-4)}`;
            prev.displayName = displayName;

            const prevUpdatedAt = prev.updatedAt;
            const currentTs =
              updatedAt &&
              typeof updatedAt === "object" &&
              "toMillis" in updatedAt &&
              typeof (updatedAt as { toMillis?: unknown }).toMillis === "function"
                ? (updatedAt as { toMillis: () => number })
                : undefined;

            if (
              !prevUpdatedAt ||
              (currentTs &&
                typeof prevUpdatedAt.toMillis === "function" &&
                currentTs.toMillis() > prevUpdatedAt.toMillis())
            ) {
              prev.updatedAt = currentTs;
              if (typeof data.lastPage === "string") prev.lastPage = data.lastPage;
              if (firstName) prev.firstName = firstName;
              if (email) prev.email = email;
            } else {
              if (!prev.lastPage && typeof data.lastPage === "string") prev.lastPage = data.lastPage;
              if (!prev.firstName && firstName) prev.firstName = firstName;
              if (!prev.email && email) prev.email = email;
            }

            userAgg.set(uid, prev);
          });
        })
      );
      setLoadingUsers(false);

      const existingDayRows = dateKeys
        .map((key) => dayTotals.get(key))
        .filter((r): r is TotalsRow => Boolean(r))
        .filter((r) => r.pageViews !== 0 || r.copies !== 0);

      const viewRows =
        viewMode === "week"
          ? groupByIsoWeeks(existingDayRows)
          : viewMode === "month"
          ? groupByMonths(existingDayRows)
          : existingDayRows;
      setRows(viewRows);

      const users = [...userAgg.values()]
        .filter((u) => u.pageViews || u.copies)
        .sort((a, b) => b.pageViews + b.copies - (a.pageViews + a.copies));

      setAggregatedUsers(users);

      periodAccumulator.activeUsers = activeUsers.size;
      setPeriodTotals(periodAccumulator);

      const pathUsageRows = [...pageViewsByPath.entries()]
        .map(([pathKey, views]) => {
          const uniqueUsers = uniqueUsersByPath.get(pathKey)?.size ?? 0;
          const path = pathLabelsByKey.get(pathKey) ?? pathFromCounterKey(pathKey);
          return {
            pathKey,
            path,
            views,
            uniqueUsers,
          } satisfies PathUsageRow;
        })
        .filter((r) => r.views > 0)
        .sort((a, b) => b.views - a.views || b.uniqueUsers - a.uniqueUsers)
        .slice(0, 15);

      setPathRows(pathUsageRows);

      setDetail({
        items: [...itemAgg.values()].map(({ userSet, copyUserSet, ...row }) => ({ ...row, users: userSet.size, copyUsers: copyUserSet.size })),
        actions: [...actionAgg.values()].sort((a, b) => b.count - a.count),
        copyPages: [...copiesByPath.entries()]
          .map(([pathKey, count]) => ({ path: pathLabelsByKey.get(pathKey) ?? pathFromCounterKey(pathKey), count }))
          .sort((a, b) => b.count - a.count),
      });

      return;
    } catch (e: unknown) {
      const message =
        typeof e === "object" && e && "message" in e && typeof e.message === "string"
          ? e.message
          : "Kunne ikke hente statistikk.";
      setError(message);
      setRows([]);
      setPathRows([]);
      setDetail(EMPTY_DETAIL);
      setAggregatedUsers([]);
      setPeriodTotals(EMPTY_PERIOD_TOTALS);
      setLoadingTotals(false);
      setLoadingUsers(false);
    } finally {
      setLoadingTotals(false);
      setLoadingUsers(false);
    }
  }, [from, to, getSelectedRange, viewMode]);

  React.useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const [itemTab, setItemTab] = React.useState<"views" | "copies">("views");

  const rankedItems = React.useMemo(() => {
    const pick = (i: ItemRow) => (itemTab === "views" ? i.views : i.copies);
    return detail.items
      .filter((i) => pick(i) > 0)
      .sort((a, b) => pick(b) - pick(a))
      .slice(0, 10);
  }, [detail.items, itemTab]);

  const topViewedItem = React.useMemo(
    () => [...detail.items].sort((a, b) => b.views - a.views).find((i) => i.views > 0),
    [detail.items]
  );
  const topCopiedItem = React.useMemo(
    () => [...detail.items].sort((a, b) => b.copies - a.copies).find((i) => i.copies > 0),
    [detail.items]
  );

  const featureRows = React.useMemo(() => {
    const byFeature = new Map<string, { feature: string; views: number; copies: number }>();
    for (const a of detail.actions) {
      if (a.action !== "view" && a.action !== "copy") continue;
      const row = byFeature.get(a.feature) ?? { feature: a.feature, views: 0, copies: 0 };
      if (a.action === "view") row.views += a.count;
      else row.copies += a.count;
      byFeature.set(a.feature, row);
    }
    return [...byFeature.values()].sort((a, b) => b.views + b.copies - (a.views + a.copies));
  }, [detail.actions]);

  const otherActions = React.useMemo(
    () => detail.actions.filter((a) => a.action !== "view" && a.action !== "copy"),
    [detail.actions]
  );

  const copyPageRows = React.useMemo(
    () => toShareRows(detail.copyPages.map((p) => ({ key: p.path, label: p.path, count: p.count }))),
    [detail.copyPages]
  );
  const pathShareRows = React.useMemo(
    () => toShareRows(pathRows.map((p) => ({ key: p.pathKey, label: p.path, count: p.views }))),
    [pathRows]
  );
  const pathUsers = React.useMemo(() => new Map(pathRows.map((p) => [p.pathKey, p.uniqueUsers])), [pathRows]);

  const visibleUsers = React.useMemo(() => {
    return showAllUsers ? aggregatedUsers : aggregatedUsers.slice(0, 5);
  }, [showAllUsers, aggregatedUsers]);

  const isLoading = loadingTotals || loadingUsers;
  const parsedFrom = parseDateKey(from);
  const parsedTo = parseDateKey(to);
  const hasValidHeaderRange = isValidDate(parsedFrom) && isValidDate(parsedTo);
  const periodRangeLabel = hasValidHeaderRange
    ? `${formatNorDate(parsedFrom)}–${formatNorDate(parsedTo)}`
    : "Ugyldig periode";
  const canNavigateForward = hasValidHeaderRange && parsedTo < atStartOfDay(new Date());

  const { pageViews, copies, activeUsers, sessions } = periodTotals;
  const copiesPer100 = pageViews > 0 ? (copies / pageViews) * 100 : 0;
  const hasData = pageViews > 0 || copies > 0;
  const nf = numberFormatter;
  const periodName = viewMode === "week" ? "uke" : viewMode === "month" ? "måned" : "dag";
  const maxRowValue = Math.max(1, ...rows.map((r) => Math.max(r.pageViews, r.copies)));
  const maxFeatureValue = Math.max(1, ...featureRows.map((f) => Math.max(f.views, f.copies)));
  const maxItemValue = Math.max(
    1,
    ...rankedItems.map((i) => (itemTab === "views" ? i.views : i.copies))
  );
  const maxUserViews = Math.max(1, ...visibleUsers.map((u) => u.pageViews));

  const lede = !hasData
    ? "Ingen aktivitet i valgt periode."
    : `${nf.format(activeUsers)} ${activeUsers === 1 ? "bruker" : "brukere"} åpnet appen i ${nf.format(
        sessions
      )} ${sessions === 1 ? "økt" : "økter"}, og tekst ble kopiert ${nf.format(copies)} ${
        copies === 1 ? "gang" : "ganger"
      }.${
        copies > 0
          ? ` Omtrent hver ${Math.max(1, Math.round(pageViews / copies))}. sidevisning ender med at tekst blir kopiert.`
          : ""
      }`;

  const itemLede =
    topViewedItem || topCopiedItem
      ? [
          topViewedItem ? `${topViewedItem.label} er det som oftest åpnes` : null,
          topCopiedItem ? `${topCopiedItem.label} er det som oftest kopieres` : null,
        ]
          .filter(Boolean)
          .join(", mens ") + "."
      : "Ingen enkeltelementer er registrert i valgt periode.";

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
      <Box
        sx={{
          width: "100%",
          flex: "1 1 auto",
          display: "flex",
          overflow: "hidden",
          maxWidth: PAGE_MAX_WIDTH,
          mx: "auto",
          px: PAGE_GUTTER_X,
          py: PAGE_GUTTER_Y,
        }}
      >
        <Paper
          sx={{
            width: "100%",
            p: { xs: 2, sm: 3 },
            borderRadius: 3,
            flex: "1 1 auto",
            minHeight: 0,
            overflow: "hidden",
            display: "flex",
            flexDirection: "column",
          }}
        >
          {isLoading && <LinearProgress sx={{ mb: 2, borderRadius: 999 }} />}

          <Box sx={{ flex: "1 1 auto", minHeight: 0, overflow: "auto" }}>
            <Box sx={{ maxWidth: 880, mx: "auto", display: "flex", flexDirection: "column", gap: 5.5, pb: 2 }}>
              <Box>
                <Stack
                  direction="row"
                  alignItems="flex-end"
                  justifyContent="space-between"
                  sx={{ flexWrap: "wrap", gap: 2, borderBottom: "1px solid", borderColor: "divider" }}
                >
                  <Box sx={{ pb: 1.75 }}>
                    <Typography
                      component="h1"
                      sx={{
                        fontSize: 12,
                        fontWeight: 600,
                        letterSpacing: "0.12em",
                        textTransform: "uppercase",
                        color: "primary.main",
                      }}
                    >
                      Statistikk
                    </Typography>
                    <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mt: 0.5, ml: -0.75 }}>
                      <IconButton
                        aria-label="Forrige periode"
                        size="small"
                        onClick={() => navigatePeriod(-1)}
                        disabled={isLoading}
                      >
                        <ChevronLeftRoundedIcon fontSize="small" />
                      </IconButton>
                      <Typography color="text.secondary" sx={{ minWidth: 150, textAlign: "center" }}>
                        {periodRangeLabel}
                      </Typography>
                      <IconButton
                        aria-label="Neste periode"
                        size="small"
                        onClick={() => navigatePeriod(1)}
                        disabled={isLoading || !canNavigateForward}
                      >
                        <ChevronRightRoundedIcon fontSize="small" />
                      </IconButton>
                    </Stack>
                  </Box>
                  <Stack direction="row" spacing={3} role="group" aria-label="Periode">
                    {(
                      [
                        ["day", "Dag"],
                        ["week", "Uke"],
                        ["month", "Måned"],
                      ] as const
                    ).map(([mode, label]) => (
                      <Box
                        key={mode}
                        component="button"
                        type="button"
                        aria-pressed={viewMode === mode}
                        onClick={() => {
                          setViewMode(mode);
                          applyPresetRangeForMode(mode);
                        }}
                        sx={{
                          border: 0,
                          background: "none",
                          cursor: "pointer",
                          font: "inherit",
                          fontWeight: 600,
                          px: 0.25,
                          pb: 1.75,
                          mb: "-1px",
                          color: viewMode === mode ? "text.primary" : "text.secondary",
                          borderBottom: "2px solid",
                          borderColor: viewMode === mode ? "primary.main" : "transparent",
                          "&:hover": { color: "text.primary" },
                        }}
                      >
                        {label}
                      </Box>
                    ))}
                  </Stack>
                </Stack>

                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1.5}
                  alignItems={{ xs: "stretch", sm: "center" }}
                  sx={{ mt: 2 }}
                >
                  <TextField
                    label="Fra"
                    type="date"
                    size="small"
                    value={from}
                    onChange={(e) => setFrom(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={{ minWidth: 160 }}
                  />
                  <TextField
                    label="Til"
                    type="date"
                    size="small"
                    value={to}
                    onChange={(e) => setTo(e.target.value)}
                    InputLabelProps={{ shrink: true }}
                    sx={{ minWidth: 160 }}
                  />
                  <Button variant="outlined" onClick={fetchStats} disabled={isLoading}>
                    Oppdater
                  </Button>
                </Stack>
              </Box>

              {error && <Typography color="error">{error}</Typography>}

              {!error && (
                <>
                  <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75 }}>
                    <Typography color="text.secondary">
                      {viewMode === "day" ? "Valgt dag" : viewMode === "week" ? "Valgt uke" : "Valgt måned"}
                    </Typography>
                    <Stack direction="row" alignItems="baseline" sx={{ flexWrap: "wrap", columnGap: 2.5, rowGap: 1 }}>
                      <Typography
                        component="div"
                        sx={{ fontSize: { xs: 56, sm: 84 }, fontWeight: 700, lineHeight: 1, letterSpacing: "-0.035em" }}
                      >
                        {nf.format(pageViews)}
                      </Typography>
                      <Typography sx={{ fontSize: 20, fontWeight: 500, color: "text.secondary" }}>
                        sidevisninger
                      </Typography>
                    </Stack>
                    <Typography sx={{ maxWidth: 640, fontSize: 17, lineHeight: 1.55 }}>{lede}</Typography>
                  </Box>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "repeat(3, minmax(0, 1fr))" },
                      borderTop: "1px solid",
                      borderColor: "divider",
                    }}
                  >
                    <Box sx={{ pt: 2.5, pr: 3 }}>
                      <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>
                        Kopieringer
                      </Typography>
                      <Typography sx={{ mt: 0.75, fontSize: 36, fontWeight: 700, letterSpacing: "-0.02em" }}>
                        {nf.format(copies)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        Tekst kopiert fra appen
                      </Typography>
                    </Box>
                    <Box sx={{ pt: 2.5, px: { sm: 3 }, borderLeft: { sm: "1px solid" }, borderColor: "divider" }}>
                      <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>
                        Kopiert per 100 visninger
                      </Typography>
                      <Typography sx={{ mt: 0.75, fontSize: 36, fontWeight: 700, letterSpacing: "-0.02em" }}>
                        {copiesPer100.toLocaleString("nb-NO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </Typography>
                      <Box sx={{ display: "flex", mt: 1.25 }}>
                        <Meter value={Math.min(100, copiesPer100 * 4)} max={100} color={COPY_COLOR} />
                      </Box>
                    </Box>
                    <Box sx={{ pt: 2.5, pl: { sm: 3 }, borderLeft: { sm: "1px solid" }, borderColor: "divider" }}>
                      <Typography variant="overline" color="text.secondary" sx={{ display: "block", lineHeight: 1.4 }}>
                        Aktive brukere
                      </Typography>
                      <Typography sx={{ mt: 0.75, fontSize: 36, fontWeight: 700, letterSpacing: "-0.02em" }}>
                        {nf.format(activeUsers)}
                      </Typography>
                      <Typography variant="body2" color="text.secondary">
                        {nf.format(sessions)} {sessions === 1 ? "økt" : "økter"}
                      </Typography>
                    </Box>
                  </Box>

                  <StatSection
                    title={`Aktivitet per ${periodName}`}
                    subtitle="Sidevisninger og kopieringer i valgt periode"
                    action={
                      <SeriesLegend
                        items={[
                          { label: "Sidevisninger", color: VIEW_COLOR },
                          { label: "Kopieringer", color: COPY_COLOR },
                        ]}
                      />
                    }
                  >
                    <Box>
                      {rows.map((r) => (
                        <ListRow key={r.key} columns="minmax(110px, 1fr) 3fr">
                          <Typography>{r.label}</Typography>
                          <Stack spacing={0.75}>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <Meter value={r.pageViews} max={maxRowValue} color={VIEW_COLOR} />
                              <CountText>{nf.format(r.pageViews)}</CountText>
                            </Stack>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <Meter value={r.copies} max={maxRowValue} color={COPY_COLOR} />
                              <CountText>{nf.format(r.copies)}</CountText>
                            </Stack>
                          </Stack>
                        </ListRow>
                      ))}
                      {!loadingTotals && rows.length === 0 && (
                        <Typography color="text.secondary" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 1.5 }}>
                          Ingen data i valgt periode.
                        </Typography>
                      )}
                    </Box>
                  </StatSection>

                  <StatSection
                    title="Hva ser de på og kopierer"
                    subtitle="Enkeltelementer: produkter, råd, faner og interaksjoner"
                    action={
                      <ToggleButtonGroup
                        size="small"
                        exclusive
                        value={itemTab}
                        aria-label="Velg liste"
                        onChange={(_, next) => {
                          if (next) setItemTab(next);
                        }}
                      >
                        <ToggleButton value="views">Sett på</ToggleButton>
                        <ToggleButton value="copies">Kopiert</ToggleButton>
                      </ToggleButtonGroup>
                    }
                  >
                    <Typography sx={{ maxWidth: 640, fontSize: 16, lineHeight: 1.55 }}>{itemLede}</Typography>
                    <Box>
                      {rankedItems.map((i, n) => {
                        const value = itemTab === "views" ? i.views : i.copies;
                        const users = itemTab === "views" ? i.users : i.copyUsers;
                        return (
                          <ListRow key={i.key} columns="24px minmax(160px, 1.5fr) 2fr 110px">
                            <Typography color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                              {n + 1}
                            </Typography>
                            <Box sx={{ minWidth: 0 }}>
                              <Typography noWrap>{i.label}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                {featureName(i.feature)}
                              </Typography>
                            </Box>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <Meter
                                value={value}
                                max={maxItemValue}
                                color={itemTab === "views" ? VIEW_COLOR : COPY_COLOR}
                              />
                              <CountText minWidth={34}>{nf.format(value)}</CountText>
                            </Stack>
                            <Typography color="text.secondary" sx={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>
                              {nf.format(users)} {users === 1 ? "bruker" : "brukere"}
                            </Typography>
                          </ListRow>
                        );
                      })}
                      {!loadingTotals && rankedItems.length === 0 && (
                        <Typography color="text.secondary" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 1.5 }}>
                          Ingen data i valgt periode.
                        </Typography>
                      )}
                    </Box>
                  </StatSection>

                  <StatSection
                    title="Hva brukes appen til"
                    subtitle="Handlinger per funksjon"
                    action={
                      <SeriesLegend
                        items={[
                          { label: "Sett på", color: VIEW_COLOR },
                          { label: "Kopiert", color: COPY_COLOR },
                        ]}
                      />
                    }
                  >
                    <Box>
                      {featureRows.map((f) => (
                        <ListRow key={f.feature} columns="minmax(130px, 1fr) 3fr">
                          <Typography>{featureName(f.feature)}</Typography>
                          <Stack spacing={0.75}>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <Meter value={f.views} max={maxFeatureValue} color={VIEW_COLOR} />
                              <CountText>{nf.format(f.views)}</CountText>
                            </Stack>
                            <Stack direction="row" spacing={1.25} alignItems="center">
                              <Meter value={f.copies} max={maxFeatureValue} color={COPY_COLOR} />
                              <CountText>{nf.format(f.copies)}</CountText>
                            </Stack>
                          </Stack>
                        </ListRow>
                      ))}
                      {!loadingTotals && featureRows.length === 0 && (
                        <Typography color="text.secondary" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 1.5 }}>
                          Ingen data i valgt periode.
                        </Typography>
                      )}
                    </Box>
                    {otherActions.length > 0 && (
                      <Typography variant="body2" color="text.secondary">
                        Andre handlinger:{" "}
                        {otherActions
                          .map((a) => `${featureName(a.feature)}: ${ACTION_NAMES[a.action] ?? a.action} ${nf.format(a.count)}`)
                          .join(" · ")}
                      </Typography>
                    )}
                  </StatSection>

                  <StatSection title="Hvor kopieres det" subtitle="Kopieringer per side, uten innhold">
                    {copyPageRows.length > 0 ? (
                      <ShareList rows={copyPageRows} unit="kopieringer" mono />
                    ) : (
                      !loadingTotals && <Typography color="text.secondary">Ingen data i valgt periode.</Typography>
                    )}
                  </StatSection>

                  <StatSection title="Hva brukes mest" subtitle="Fordeling av sidevisninger på sider">
                    {pathShareRows.length > 0 ? (
                      <ShareList
                        rows={pathShareRows.map((r) => ({
                          ...r,
                          label: r.key === "__andre" ? "Andre sider" : r.label,
                        }))}
                        unit="visninger"
                        mono
                      />
                    ) : (
                      !loadingTotals && <Typography color="text.secondary">Ingen path-data i valgt periode.</Typography>
                    )}
                    {pathUsers.size > 0 && (
                      <Typography variant="body2" color="text.secondary">
                        Flest unike brukere:{" "}
                        {[...pathRows]
                          .sort((a, b) => b.uniqueUsers - a.uniqueUsers)
                          .slice(0, 3)
                          .map((p) => `${p.path} (${nf.format(p.uniqueUsers)})`)
                          .join(", ")}
                      </Typography>
                    )}
                  </StatSection>

                  <StatSection
                    title="Hvem bruker appen"
                    subtitle="Sett på og kopiert, per bruker"
                    action={
                      <Button size="small" variant="outlined" onClick={() => setShowAllUsers((v) => !v)}>
                        {showAllUsers ? "Vis topp 5" : "Vis alle"}
                      </Button>
                    }
                  >
                    <Box>
                      {visibleUsers.map((u) => (
                        <ListRow key={u.uid} columns="minmax(120px, 1fr) 2fr 130px">
                          <Stack direction="row" spacing={1.25} alignItems="center" sx={{ minWidth: 0 }}>
                            <Box
                              aria-hidden
                              sx={{
                                width: 30,
                                height: 30,
                                borderRadius: "50%",
                                display: "inline-flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontSize: 12,
                                fontWeight: 700,
                                flex: "none",
                                bgcolor: "action.selected",
                                color: "primary.main",
                              }}
                            >
                              {(u.displayName ?? "?").charAt(0).toUpperCase()}
                            </Box>
                            <Typography noWrap>{u.displayName}</Typography>
                          </Stack>
                          <Stack direction="row" spacing={1.25} alignItems="center">
                            <Meter value={u.pageViews} max={maxUserViews} color={VIEW_COLOR} />
                            <CountText minWidth={34}>{nf.format(u.pageViews)}</CountText>
                          </Stack>
                          <Stack direction="row" spacing={1} alignItems="center" justifyContent="flex-end">
                            <Box sx={{ width: 10, height: 10, borderRadius: "2px", bgcolor: COPY_COLOR }} />
                            <Typography sx={{ fontVariantNumeric: "tabular-nums" }}>
                              <strong>{nf.format(u.copies)}</strong>{" "}
                              <Box component="span" sx={{ color: "text.secondary" }}>
                                kopiert
                              </Box>
                            </Typography>
                          </Stack>
                        </ListRow>
                      ))}
                      {!loadingUsers && visibleUsers.length === 0 && (
                        <Typography color="text.secondary" sx={{ borderTop: "1px solid", borderColor: "divider", pt: 1.5 }}>
                          Ingen brukerdata i valgt periode.
                        </Typography>
                      )}
                    </Box>
                    <SeriesLegend
                      items={[
                        { label: "Sidevisninger", color: VIEW_COLOR },
                        { label: "Kopieringer", color: COPY_COLOR },
                      ]}
                    />
                  </StatSection>
                </>
              )}

              <Typography variant="body2" color="text.secondary">
                Kun administratorer kan lese disse dataene.
              </Typography>
            </Box>
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
