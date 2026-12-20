import React, { Suspense } from "react";
import {
  Box,
  CircularProgress,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  ListItemButton,
  ListItemIcon,
  Menu,
  MenuItem,
  Paper,
  Popper,
  Tooltip,
  Typography,
} from "@mui/material";
import { alpha, type Theme } from "@mui/material/styles";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import AppUpdater from "./AppUpdater";
import { RequireAuth } from "./auth/RequireAuth";
import { installCopyTracking, logUsage, type UsagePage } from "../shared/services/usage";
import { useAuthUser } from "./auth/useAuthUser";
import { GlobalSearch } from "../features/commandpalette/GlobalSearch";
import { useGlobalSearchHotkey } from "../features/commandpalette/useGlobalSearchHotkey";
import RequireRekspert from "./auth/RequireRekspert";
import RequireAdmin from "./auth/RequireAdmin";
import RequireOwner from "./auth/RequireOwner";
import { ProfileMenu } from "./auth/ProfileMenu";
import {
  CalculatorIcon,
  ChartColumnIcon,
  ChevronDownIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronUpIcon,
  InboxIcon,
  MessageSquareTextIcon,
  NAV_COLORS,
  PackageXIcon,
  PillIcon,
  ShieldAlertIcon,
  SquarePenIcon,
  WarehouseIcon,
  WrenchIcon,
} from "./navIcons";
import {
  FAGLIG_DOC_QUERY_KEY,
  ROUTINE_TAB_QUERY_KEY,
  ROUTINE_DOC_QUERY_KEY,
  NUTRITION_TAB_ID,
  LEGEMIDDEL_TAB_VALUE,
} from "../features/produktograd/queryKeys";
import {
  PRODUCT_TAB_ID,
  VIRTUAL_TAB_LABELS,
  orderTabIds,
  readSavedTabOrder,
  useFagligDocTitles,
  type FagligDocTitle,
} from "../features/produktograd/fagligTabs";
import {
  NavigationGuardProvider,
  useGuardedNavigate,
  useNavigationGuard,
} from "../shared/hooks/useNavigationGuard";
import { PaneAction, PaneHeader, SplitDivider, SplitPane } from "./splitView";
import { SplitBridgeProvider, pageTitleFor, type OpenBeside } from "./splitBridge";
import {
  isSplitEmbedded,
  SPLIT_FOCUS_MESSAGE,
  SPLIT_NAVIGATE_MESSAGE,
  SPLIT_OPEN_MAIN_MESSAGE,
  SPLIT_READY_MESSAGE,
  SPLIT_PATH_MESSAGE,
  SPLIT_SWITCH_MESSAGE,
  useSplitView,
} from "./useSplitView";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import VerticalSplitRoundedIcon from "@mui/icons-material/VerticalSplitRounded";
import HorizontalSplitRoundedIcon from "@mui/icons-material/HorizontalSplitRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import SwapHorizRoundedIcon from "@mui/icons-material/SwapHorizRounded";
import SwapVertRoundedIcon from "@mui/icons-material/SwapVertRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";


const HomePage = React.lazy(() => import("./HomePage"));
const OMEQPage = React.lazy(() => import("../features/omeq/pages/OMEQPage"));
const LagerbeholdningPage = React.lazy(
  () => import("../features/lagerbeholdning/pages/LagerbeholdningPage")
);
const StandardTekstPage = React.lazy(
  () => import("../features/standardtekster/pages/StandardTekstPage")
);
const InteraksjonerPage = React.lazy(
  () => import("../features/interaksjoner/pages/InteraksjonerPage")
);
const ProduktOgRadPage = React.lazy(
  () => import("../features/produktograd/pages/ProduktOgRadPage")
);
const ProfilePage = React.lazy(() =>
  import("./auth/ProfilePage").then((module) => ({ default: module.ProfilePage }))
);
const StatistikkPage = React.lazy(() => import("../features/statistikk/pages/StatistikkPage"));
const AndbruddPage = React.lazy(() => import("../features/anbrudd/andbruddPage"));
const NotesPage = React.lazy(
  () => import("../features/notater/pages/NotesPage")
);
const RekspertPage = React.lazy(() => import("../features/rekspert/RekspertPage"));
const StandardtekstStatistikkPage = React.lazy(
  () => import("../features/statistikk/pages/StandardtekstStatistikkPage")
);
const FeedbackPage = React.lazy(() => import("../features/feedback/pages/FeedbackPage"));
const InnspillPage = React.lazy(() => import("../features/feedback/pages/InnspillPage"));
const HvaErNyttPage = React.lazy(() => import("../features/hvaernytt/pages/HvaErNyttPage"));
const FeedbackLauncher = React.lazy(
  () => import("../features/feedback/components/FeedbackLauncher")
);
const NoteReminderLauncher = React.lazy(
  () => import("../features/notater/components/NoteReminderLauncher")
);
const LoginPage = React.lazy(() =>
  import("./auth/LoginPage").then((module) => ({ default: module.LoginPage }))
);
const PendingApprovalPage = React.lazy(() => import("./auth/PendingApprovalPage"));
const ANBRUDD_FORM_URL = "https://forms.office.com/e/CC67JNYpcr?embed=true";
const ANBRUDD_SHAREPOINT_URL = (import.meta.env.VITE_ANBRUDD_SHAREPOINT_EMBED_URL ??
  import.meta.env.VITE_ANBRUDD_SHAREPOINT_URL) as string | undefined;

const SIDEBAR_WIDTH_EXPANDED = 260;
const SIDEBAR_WIDTH_COLLAPSED = 72;

function getIsoWeekNumber(date: Date): number {
  const utc = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  return Math.ceil((((utc.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
}

// `id` er fane-id-en i Produkt og råd (brukes til å finne aktiv undermeny).
type SidebarSubItem = { label: string; search: string; id?: string };

type SidebarItem = {
  label: string;
  path: string;
  Icon: React.ElementType;
  color: string; // toning av flis og hover
  strong: string; // fylt flis (valgt side) og ikonfarge i lys modus
  subItems?: SidebarSubItem[];
};

const MAIN_ITEMS: SidebarItem[] = [
  { label: "OMEQ-beregning", path: "/omeq", Icon: CalculatorIcon, ...NAV_COLORS.omeq },
  { label: "Lagerbeholdning", path: "/lagerbeholdning", Icon: WarehouseIcon, ...NAV_COLORS.lager },
  {
    label: "Standardtekster",
    path: "/standardtekster",
    Icon: MessageSquareTextIcon,
    ...NAV_COLORS.standardtekster,
  },
  { label: "Interaksjonssøk", path: "/interaksjoner", Icon: ShieldAlertIcon, ...NAV_COLORS.interaksjoner },
  {
    label: "Produkt og råd",
    path: "/produkt-og-rad",
    Icon: PillIcon,
    ...NAV_COLORS.produkt,
    // Dokumentfanene hentes dynamisk i Sidebar (se produktSubItems).
    subItems: [
      { label: "Oversikt", search: "" },
      { label: "Rutiner", search: "?tab=rutiner" },
      { label: "Legemiddelråd", search: `?${ROUTINE_TAB_QUERY_KEY}=${LEGEMIDDEL_TAB_VALUE}` },
    ],
  },
  {
    label: "Innkjøp og anbrudd",
    path: "/anbrudd",
    Icon: PackageXIcon,
    ...NAV_COLORS.anbrudd,
    subItems: [
      { label: "Produktskjema", search: "" },
      { label: "Anbruddsoversikt", search: "?tab=oversikt" },
    ],
  },
  { label: "Notater", path: "/tilbakemelding", Icon: SquarePenIcon, ...NAV_COLORS.notater },
];

// Undermenyen til Produkt og råd speiler fanelinjen på siden: Oversikt og Rutiner først, så
// Legemiddelråd og alle dokumentfaner (faste og egne, i brukerens rekkefølge).
function produktSubItems(docs: FagligDocTitle[]): SidebarSubItem[] {
  const titles = new Map(docs.map((doc) => [doc.id, doc.title]));
  const tabs = orderTabIds(
    docs.map((doc) => doc.id),
    readSavedTabOrder()
  ).map((id) => ({
    id,
    label: VIRTUAL_TAB_LABELS[id] ?? titles.get(id) ?? "Dokument",
    search:
      id === PRODUCT_TAB_ID
        ? `?${ROUTINE_TAB_QUERY_KEY}=${LEGEMIDDEL_TAB_VALUE}`
        : `?${FAGLIG_DOC_QUERY_KEY}=${encodeURIComponent(id)}`,
  }));
  return [{ label: "Oversikt", search: "" }, { label: "Rutiner", search: "?tab=rutiner" }, ...tabs];
}

function pathToUsagePage(pathname: string): UsagePage {
  if (pathname === "/") return "home";
  if (pathname.startsWith("/omeq")) return "omeq";
  if (pathname.startsWith("/lagerbeholdning")) return "lagerbeholdning";
  if (pathname.startsWith("/standardtekster")) return "standardtekster";
  if (pathname.startsWith("/interaksjoner")) return "interaksjoner";
  if (pathname.startsWith("/produkt-og-rad")) return "produktograd";
  if (pathname.startsWith("/profil")) return "profil";
  if (pathname.startsWith("/statistikk")) return "statistikk";
  if (pathname.startsWith("/produktskjema")) return "produktskjema";
  if (pathname.startsWith("/tilbakemelding")) return "tilbakemelding";
  if (pathname.startsWith("/anbrudd")) return "anbrudd";
  if (pathname.startsWith("/rekspert")) return "rekspert";
  return "other";
}

function warmConnection(url?: string) {
  if (!url || typeof document === "undefined") return;

  let origin: string;
  try {
    origin = new URL(url).origin;
  } catch {
    return;
  }

  const ensureLink = (rel: "preconnect" | "dns-prefetch") => {
    const selector = `link[rel="${rel}"][href="${origin}"]`;
    if (document.head.querySelector(selector)) return;

    const link = document.createElement("link");
    link.rel = rel;
    link.href = origin;

    if (rel === "preconnect") {
      link.crossOrigin = "anonymous";
    }

    document.head.appendChild(link);
  };

  ensureLink("dns-prefetch");
  ensureLink("preconnect");
}

function RouteLoader() {
  return (
    <Box
      sx={{
        minHeight: "40vh",
        display: "grid",
        placeItems: "center",
      }}
    >
      <CircularProgress size={28} />
    </Box>
  );
}

type SplitMenuProps = {
  stacked: boolean;
  /** Vinduet er høyt nok til å legge sidene over hverandre. */
  canStack: boolean;
  onToggleStacked: () => void;
  onSwap: () => void;
  onCloseFirst: () => void;
  onCloseSecond: () => void;
};

type SidebarSplitProps = {
  /** Skjermen er bred nok til delt visning. */
  available: boolean;
  /** Delt visning er på akkurat nå. */
  active: boolean;
  /** Slår delt visning på eller av. Når den er på, åpner ikonet menyen i stedet (hvis `menu` finnes). */
  onToggle: () => void;
  /** Åpne en side i panelet. */
  onOpen: (path: string) => void;
  /** Valgene i menyen på ikonet. Panelet selv har ingen. */
  menu?: SplitMenuProps;
};

function Sidebar({
  collapsed,
  onToggle,
  split,
}: {
  collapsed: boolean;
  onToggle: () => void;
  split: SidebarSplitProps;
}) {
  const { user, isOwner, isAdmin, isRekspert, role } = useAuthUser();
  const fagligDocs = useFagligDocTitles(user?.uid);
  const mainItems = MAIN_ITEMS.map((item) =>
    item.path === "/produkt-og-rad" ? { ...item, subItems: produktSubItems(fagligDocs) } : item
  );
  const hasRekspertAccess = Boolean(isRekspert) || role === "rekspert" || Boolean(isOwner);
  // Tekststatistikk leser usage_daily, som firestore.rules kun åpner for isAdmin().
  const hasAdminAccess = Boolean(isAdmin) || Boolean(isOwner);
  // useGuardedNavigate: hvis en side (f.eks. standardtekster) har registrert en
  // sperre (ulagrede endringer), avbrytes navigasjonen og siden viser selv en
  // bekreftelsesdialog i stedet for at vi navigerer bort.
  const navigate = useGuardedNavigate();
  const location = useLocation();
  const [currentWeekNumber, setCurrentWeekNumber] = React.useState(() => getIsoWeekNumber(new Date()));
  const [splitMenuAnchor, setSplitMenuAnchor] = React.useState<HTMLElement | null>(null);

  // Keep the week number current while the app stays open: recompute at every local
  // midnight (it rolls over to the new ISO week at Monday 00:00), and also when the tab
  // regains focus in case the machine slept across a week boundary.
  React.useEffect(() => {
    let timeoutId: ReturnType<typeof setTimeout>;
    const update = () => setCurrentWeekNumber(getIsoWeekNumber(new Date()));
    const scheduleNextMidnight = () => {
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timeoutId = setTimeout(() => {
        update();
        scheduleNextMidnight();
      }, nextMidnight.getTime() - now.getTime());
    };
    scheduleNextMidnight();
    const onVisible = () => {
      if (document.visibilityState === "visible") update();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timeoutId);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const isSelected = (path: string) => {
    if (path === "/omeq") return location.pathname === "/" || location.pathname === "/omeq";
    return location.pathname === path;
  };

  // Hvilken undermeny som er aktiv, ut fra søkeparametrene i adressen.
  const activeSubIndex = (item: SidebarItem): number => {
    const params = new URLSearchParams(location.search);
    const path = item.path;
    if (path === "/produkt-og-rad") {
      const subs = item.subItems ?? [];
      const indexOfLabel = (label: string) => subs.findIndex((sub) => sub.label === label);
      if (params.get(ROUTINE_TAB_QUERY_KEY) === "rutiner" || params.has(ROUTINE_DOC_QUERY_KEY)) {
        return indexOfLabel("Rutiner");
      }
      if (params.has(FAGLIG_DOC_QUERY_KEY)) {
        // Tom verdi (gammel «Faglig innhold»-lenke) åpner Næringsmidler.
        const docId = params.get(FAGLIG_DOC_QUERY_KEY) || NUTRITION_TAB_ID;
        return subs.findIndex((sub) => sub.id === docId);
      }
      if (params.get(ROUTINE_TAB_QUERY_KEY) === LEGEMIDDEL_TAB_VALUE) return indexOfLabel("Legemiddelråd");
      return indexOfLabel("Oversikt"); // forsiden
    }
    if (path === "/anbrudd") return params.get("tab") === "oversikt" ? 1 : 0;
    if (path === "/tilbakemelding") return params.get("tab") === "meldeskjema" ? 1 : 0;
    return 0;
  };

  // Undermenyer åpnes automatisk når man er på siden de hører til.
  const [openMenus, setOpenMenus] = React.useState<Record<string, boolean>>(() => ({
    [location.pathname]: true,
  }));
  React.useEffect(() => {
    if (MAIN_ITEMS.some((item) => item.subItems && item.path === location.pathname)) {
      setOpenMenus((open) => ({ ...open, [location.pathname]: true }));
    }
  }, [location.pathname]);

  const width = collapsed ? SIDEBAR_WIDTH_COLLAPSED : SIDEBAR_WIDTH_EXPANDED;

  const adminItems: SidebarItem[] = [
    ...(hasRekspertAccess
      ? [
          {
            label: "Rekspert",
            path: "/rekspert",
            Icon: WrenchIcon,
            ...NAV_COLORS.rekspert,
          } satisfies SidebarItem,
        ]
      : []),
    ...(hasAdminAccess
      ? [
          {
            label: "Tekststatistikk",
            path: "/rekspert/tekststatistikk",
            Icon: ChartColumnIcon,
            ...NAV_COLORS.statistikk,
          } satisfies SidebarItem,
        ]
      : []),
    // Innspill fra brukerne er kun eiers ansvar – admin skal ikke se dem.
    ...(isOwner
      ? [
          {
            label: "Innspill",
            path: "/rekspert/feedbacks",
            Icon: InboxIcon,
            ...NAV_COLORS.innspill,
          } satisfies SidebarItem,
        ]
      : []),
  ];

  // Ikonfargen: den mørkere varianten i lys modus gir nok kontrast mot hvit bakgrunn.
  const iconColor = (theme: Theme, item: SidebarItem) =>
    theme.palette.mode === "dark" ? item.color : item.strong;

  // Menyknappene er ekte lenker (<a href>). Ctrl- eller Cmd-klikk lar nettleseren åpne siden i ny
  // fane, og midtklikk og «Åpne i ny fane» i høyreklikkmenyen virker også. Vanlig klikk
  // navigerer i appen uten ny sidelasting.
  const opensInNewTab = (e: React.MouseEvent) => e.ctrlKey || e.metaKey;

  const goTo = (item: SidebarItem, e?: React.MouseEvent) => {
    if (e && opensInNewTab(e)) {
      logUsage("menu_click", { targetPage: pathToUsagePage(item.path) });
      return;
    }
    e?.preventDefault();
    logUsage("menu_click", { targetPage: pathToUsagePage(item.path) });
    // Shift-klikk åpner siden i høyre panel når delt visning er tilgjengelig.
    if (e?.shiftKey && split.available) {
      split.onOpen(item.path);
      return;
    }
    navigate(item.path);
    setFlyout(null);
    if (item.subItems) setOpenMenus((open) => ({ ...open, [item.path]: true }));
  };

  // Kollapset meny: undermenyen vises som en liten flyout til høyre når man holder
  // musen over ikonet, slik at man kan gå rett til en undereside uten å utvide menyen.
  const [flyout, setFlyout] = React.useState<{ path: string; anchor: HTMLElement } | null>(null);
  const flyoutCloseTimer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const openFlyout = (path: string, anchor: HTMLElement) => {
    clearTimeout(flyoutCloseTimer.current);
    setFlyout({ path, anchor });
  };
  const scheduleFlyoutClose = () => {
    clearTimeout(flyoutCloseTimer.current);
    flyoutCloseTimer.current = setTimeout(() => setFlyout(null), 150);
  };
  React.useEffect(() => () => clearTimeout(flyoutCloseTimer.current), []);
  React.useEffect(() => {
    if (!collapsed) setFlyout(null);
  }, [collapsed]);

  const renderFlyout = (item: SidebarItem) => {
    if (!collapsed || !item.subItems || flyout?.path !== item.path) return null;
    const selected = isSelected(item.path);
    return (
      <Popper
        open
        anchorEl={flyout.anchor}
        placement="right-start"
        sx={{ zIndex: (theme) => theme.zIndex.tooltip }}
      >
        {/* Gjennomsiktig venstremarg gjør at musen kan flyttes fra ikonet til flyouten uten å miste hover. */}
        <Box
          onMouseEnter={() => clearTimeout(flyoutCloseTimer.current)}
          onMouseLeave={scheduleFlyoutClose}
          sx={{ pl: 0.5 }}
        >
          <Paper
            elevation={8}
            role="menu"
            aria-label={item.label}
            sx={{ minWidth: 190, p: 0.75, borderRadius: "14px", border: "1px solid", borderColor: "divider" }}
          >
            <Typography
              variant="caption"
              sx={(theme) => ({
                display: "block",
                px: 1.5,
                pt: 0.5,
                pb: 0.75,
                fontWeight: 700,
                letterSpacing: "0.06em",
                textTransform: "uppercase",
                color: iconColor(theme, item),
              })}
            >
              {item.label}
            </Typography>
            {item.subItems.map((sub, i) => {
              const subActive = selected && activeSubIndex(item) === i;
              return (
                <ListItemButton
                  key={sub.label}
                  component="a"
                  href={`${item.path}${sub.search}`}
                  role="menuitem"
                  selected={subActive}
                  onClick={(e: React.MouseEvent) => {
                    if (opensInNewTab(e)) return;
                    e.preventDefault();
                    logUsage("menu_click", { targetPage: pathToUsagePage(item.path) });
                    navigate(`${item.path}${sub.search}`);
                    setFlyout(null);
                  }}
                  sx={(theme) => ({
                    height: 36,
                    minHeight: 0,
                    px: 1.5,
                    borderRadius: "10px",
                    "&:hover": { backgroundColor: alpha(item.color, 0.1) },
                    "&.Mui-selected, &.Mui-selected:hover": {
                      backgroundColor: alpha(item.color, 0.14),
                      color: iconColor(theme, item),
                    },
                  })}
                >
                  <Typography
                    noWrap
                    sx={{
                      fontSize: "0.86rem",
                      fontWeight: subActive ? 600 : 400,
                      color: subActive ? "inherit" : "text.primary",
                    }}
                  >
                    {sub.label}
                  </Typography>
                </ListItemButton>
              );
            })}
          </Paper>
        </Box>
      </Popper>
    );
  };

  const renderItem = (item: SidebarItem) => {
    const selected = isSelected(item.path);
    const hasSub = Boolean(item.subItems) && !collapsed;
    const hasFlyout = Boolean(item.subItems) && collapsed;
    const open = hasSub && Boolean(openMenus[item.path]);
    const ItemIcon = item.Icon;

    return (
      <Box key={item.path}>
        <Box
          onMouseEnter={(e) => {
            prefetchForPath(item.path);
            if (hasFlyout) openFlyout(item.path, e.currentTarget);
          }}
          onMouseLeave={hasFlyout ? scheduleFlyoutClose : undefined}
          sx={{
            position: "relative",
            px: collapsed ? 0 : 1.5,
            display: "flex",
            justifyContent: "center",
            "&:hover .split-open": { opacity: 1 },
          }}
        >
          <Tooltip title={collapsed && !hasFlyout ? item.label : ""} placement="right">
            <ListItemButton
              component="a"
              href={item.path}
              selected={selected}
              onClick={(e: React.MouseEvent) => goTo(item, e)}
              aria-label={collapsed ? item.label : undefined}
              aria-current={selected ? "page" : undefined}
              sx={(theme) =>
                collapsed
                  ? {
                      width: 48,
                      height: 48,
                      minHeight: 0,
                      p: 0,
                      borderRadius: "14px",
                      justifyContent: "center",
                      color: iconColor(theme, item),
                      transition: "background-color 160ms ease, color 160ms ease",
                      "&:hover": { backgroundColor: alpha(item.color, 0.14) },
                      "&.Mui-selected, &.Mui-selected:hover": {
                        backgroundColor: item.strong,
                        color: "#FFFFFF",
                      },
                    }
                  : {
                      flex: 1,
                      height: 44,
                      minHeight: 0,
                      px: 1.25,
                      pr: hasSub ? 5 : 1.25,
                      gap: 1.5,
                      borderRadius: "12px",
                      transition: "background-color 160ms ease",
                      "&:hover": { backgroundColor: alpha(item.color, 0.1) },
                      "&.Mui-selected": { backgroundColor: alpha(item.color, 0.12) },
                      "&.Mui-selected:hover": { backgroundColor: alpha(item.color, 0.16) },
                    }
              }
            >
              {collapsed ? (
                <ItemIcon sx={{ fontSize: 26 }} />
              ) : (
                <>
                  <Box
                    sx={(theme) => ({
                      width: 32,
                      height: 32,
                      flexShrink: 0,
                      borderRadius: "10px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      backgroundColor: selected ? item.strong : alpha(item.color, 0.16),
                      color: selected ? "#FFFFFF" : iconColor(theme, item),
                      transition: "background-color 160ms ease, color 160ms ease",
                    })}
                  >
                    <ItemIcon sx={{ fontSize: 20 }} />
                  </Box>
                  <Typography
                    noWrap
                    sx={{ fontSize: "0.9rem", fontWeight: selected ? 600 : 500, color: "text.primary" }}
                  >
                    {item.label}
                  </Typography>
                </>
              )}
            </ListItemButton>
          </Tooltip>
          {hasSub && (
            <IconButton
              size="small"
              aria-label={open ? "Skjul undermeny" : "Vis undermeny"}
              aria-expanded={open}
              onClick={() => setOpenMenus((o) => ({ ...o, [item.path]: !o[item.path] }))}
              sx={{
                position: "absolute",
                right: 20,
                top: "50%",
                transform: "translateY(-50%)",
                color: "text.secondary",
              }}
            >
              {open ? <ChevronUpIcon sx={{ fontSize: 18 }} /> : <ChevronDownIcon sx={{ fontSize: 18 }} />}
            </IconButton>
          )}
          {split.available && !collapsed && (
            <Tooltip title="Åpne i delt visning til høyre" placement="top">
              <IconButton
                size="small"
                className="split-open"
                aria-label={`Åpne ${item.label} i delt visning`}
                onClick={() => {
                  logUsage("menu_click", { targetPage: pathToUsagePage(item.path) });
                  split.onOpen(item.path);
                }}
                sx={{
                  position: "absolute",
                  right: hasSub ? 52 : 20,
                  top: "50%",
                  transform: "translateY(-50%)",
                  color: "text.secondary",
                  opacity: 0,
                  transition: "opacity 120ms ease",
                  "&:focus-visible": { opacity: 1 },
                }}
              >
                <OpenInNewRoundedIcon sx={{ fontSize: 16, transform: "scaleX(-1)" }} />
              </IconButton>
            </Tooltip>
          )}
          {renderFlyout(item)}
        </Box>

        {hasSub && (
          <Collapse in={open} timeout="auto" unmountOnExit>
            <Box
              sx={{
                ml: "38px",
                pl: 1.5,
                my: 0.25,
                borderLeft: "1.5px solid",
                borderColor: "divider",
                display: "flex",
                flexDirection: "column",
                gap: 0.25,
              }}
            >
              {item.subItems?.map((sub, i) => {
                const subActive = selected && activeSubIndex(item) === i;
                return (
                  <ListItemButton
                    key={sub.label}
                    component="a"
                    href={`${item.path}${sub.search}`}
                    selected={subActive}
                    onClick={(e: React.MouseEvent) => {
                      if (opensInNewTab(e)) return;
                      e.preventDefault();
                      navigate(`${item.path}${sub.search}`);
                    }}
                    sx={(theme) => ({
                      height: 34,
                      minHeight: 0,
                      px: 1.5,
                      mr: 1.5,
                      borderRadius: "10px",
                      "&:hover": { backgroundColor: "action.hover" },
                      "&.Mui-selected, &.Mui-selected:hover": {
                        backgroundColor: alpha(item.color, 0.12),
                        color: iconColor(theme, item),
                      },
                    })}
                  >
                    <Typography
                      noWrap
                      sx={{
                        fontSize: "0.84rem",
                        fontWeight: subActive ? 600 : 400,
                        color: subActive ? "inherit" : "text.secondary",
                      }}
                    >
                      {sub.label}
                    </Typography>
                  </ListItemButton>
                );
              })}
            </Box>
          </Collapse>
        )}
      </Box>
    );
  };

  const goHome = () => {
    logUsage("menu_click", { targetPage: "home" });
    navigate("/");
  };

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        "& .MuiDrawer-paper": {
          width,
          boxSizing: "border-box",
          overflowX: "hidden",
          overflowY: "hidden",
          transition: "width 180ms ease",
          display: "flex",
          flexDirection: "column",
        },
      }}
    >
      {/* Topp: logo og sammenslåing av menyen */}
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          flexDirection: collapsed ? "column" : "row",
          alignItems: "center",
          justifyContent: collapsed ? "flex-start" : "space-between",
          gap: collapsed ? 0.5 : 0,
          pt: collapsed ? 1.5 : 1.25,
          pb: collapsed ? 0.5 : 1.25,
          pl: collapsed ? 0 : 2,
          pr: collapsed ? 0 : 1.25,
        }}
      >
        <Box
          onClick={goHome}
          sx={{ display: "flex", alignItems: "center", cursor: "pointer", userSelect: "none" }}
        >
          {collapsed ? (
            <Tooltip title="Reks+" placement="right">
              <Box component="img" src="/logo.svg" alt="REKS+ logo" sx={{ width: 44, height: 44 }} />
            </Tooltip>
          ) : (
            <>
              <Typography
                sx={{
                  fontWeight: 800,
                  fontSize: 24,
                  color: "primary.main",
                  letterSpacing: "0.04em",
                  lineHeight: 1,
                  textShadow: (theme) =>
                    theme.palette.mode === "dark" ? "0 4px 16px rgba(230, 165, 190, 0.22)" : "none",
                }}
              >
                REKS
              </Typography>
              <Box component="img" src="/logo.svg" alt="" sx={{ width: 48, height: 48, flexShrink: 0 }} />
            </>
          )}
        </Box>
        <Tooltip title={collapsed ? "Utvid meny" : "Skjul meny"} placement={collapsed ? "right" : "bottom"}>
          <IconButton
            onClick={onToggle}
            aria-label={collapsed ? "Utvid meny" : "Skjul meny"}
            sx={{ color: "text.secondary" }}
          >
            {collapsed ? <ChevronsRightIcon /> : <ChevronsLeftIcon />}
          </IconButton>
        </Tooltip>
      </Box>

      {/* Menylisten ruller hvis den blir for høy; topp og bunn står fast. */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          overflowX: "hidden",
          scrollbarWidth: "thin",
          "&::-webkit-scrollbar": { width: 6 },
          "&::-webkit-scrollbar-track": { backgroundColor: "transparent" },
          "&::-webkit-scrollbar-thumb": {
            borderRadius: 999,
            backgroundColor: (theme) =>
              alpha(theme.palette.text.primary, theme.palette.mode === "dark" ? 0.24 : 0.18),
          },
        }}
      >
      {collapsed ? (
        <Divider sx={{ mx: 2, my: 1 }} />
      ) : (
        <Typography
          variant="caption"
          component="div"
          sx={{
            px: 3,
            pt: 1.5,
            pb: 0.75,
            color: "text.secondary",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          Verktøy
        </Typography>
      )}

      <Box component="nav" aria-label="Hovedmeny" sx={{ display: "flex", flexDirection: "column", gap: collapsed ? 0.75 : 0.25, pb: 1 }}>
        {mainItems.map(renderItem)}

        {adminItems.length > 0 && (
          <>
            {collapsed ? (
              <Divider sx={{ mx: 2, my: 1 }} />
            ) : (
              <Typography
                variant="caption"
                component="div"
                sx={{
                  px: 3,
                  pt: 2.5,
                  pb: 0.75,
                  color: "text.secondary",
                  fontWeight: 600,
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                }}
              >
                Rekspert-verktøy
              </Typography>
            )}
            {adminItems.map(renderItem)}
          </>
        )}
      </Box>

      </Box>

      {/* Bunn: ukenummer og profil */}
      <Divider sx={{ mx: collapsed ? 2 : 1.5, flexShrink: 0 }} />
      <Box
        sx={{
          flexShrink: 0,
          display: "flex",
          flexDirection: collapsed ? "column" : "row-reverse",
          alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          gap: collapsed ? 1 : 0,
          px: collapsed ? 0 : 2,
          py: 1.5,
          "& .MuiAvatar-root": { width: 44, height: 44 },
        }}
      >
        <Tooltip title={collapsed ? `Uke ${currentWeekNumber}` : ""} placement="right">
          <Box
            sx={{
              px: 1.25,
              py: 0.5,
              borderRadius: 999,
              backgroundColor: (theme) => alpha(theme.palette.text.primary, 0.06),
            }}
          >
            <Typography
              sx={{ fontSize: "0.78rem", fontWeight: 600, color: "text.secondary", lineHeight: 1.2 }}
            >
              {collapsed ? `${currentWeekNumber}` : `Uke ${currentWeekNumber}`}
            </Typography>
          </Box>
        </Tooltip>
        {split.available && (
          <>
            <Tooltip
              title={
                split.active && split.menu
                  ? "Delt visning: valg"
                  : "Delt visning: to sider side om side (Shift-klikk på en meny åpner den til høyre)"
              }
              placement={collapsed ? "right" : "top"}
            >
              <IconButton
                onClick={(e) => {
                  if (split.active && split.menu) setSplitMenuAnchor(e.currentTarget);
                  else split.onToggle();
                }}
                aria-label={split.active ? "Valg for delt visning" : "Åpne delt visning"}
                aria-haspopup={split.active && split.menu ? "menu" : undefined}
                aria-expanded={split.active && split.menu ? Boolean(splitMenuAnchor) : undefined}
                aria-pressed={split.menu ? undefined : split.active}
                sx={(theme) => ({
                  color: split.active ? theme.palette.primary.main : "text.secondary",
                  backgroundColor: split.active ? alpha(theme.palette.primary.main, 0.14) : "transparent",
                })}
              >
                <VerticalSplitRoundedIcon />
              </IconButton>
            </Tooltip>
            {split.menu && (
              <Menu
                anchorEl={splitMenuAnchor}
                open={Boolean(splitMenuAnchor) && split.active}
                onClose={() => setSplitMenuAnchor(null)}
                anchorOrigin={{ vertical: "top", horizontal: "right" }}
                transformOrigin={{ vertical: "bottom", horizontal: "left" }}
              >
                {(() => {
                  const menu = split.menu;
                  const run = (fn: () => void) => () => {
                    setSplitMenuAnchor(null);
                    fn();
                  };
                  const first = menu.stacked ? "øverste" : "venstre";
                  const second = menu.stacked ? "nederste" : "høyre";
                  return [
                    <MenuItem key="close-first" onClick={run(menu.onCloseFirst)}>
                      <ListItemIcon>
                        <CloseRoundedIcon fontSize="small" />
                      </ListItemIcon>
                      Lukk {first} visning
                    </MenuItem>,
                    <MenuItem key="close-second" onClick={run(menu.onCloseSecond)}>
                      <ListItemIcon>
                        <CloseRoundedIcon fontSize="small" />
                      </ListItemIcon>
                      Lukk {second} visning
                    </MenuItem>,
                    <Divider key="d2" />,
                    <MenuItem key="stack" disabled={!menu.stacked && !menu.canStack} onClick={run(menu.onToggleStacked)}>
                      <ListItemIcon>
                        {menu.stacked ? (
                          <VerticalSplitRoundedIcon fontSize="small" />
                        ) : (
                          <HorizontalSplitRoundedIcon fontSize="small" />
                        )}
                      </ListItemIcon>
                      {menu.stacked ? "Vis side om side" : "Vis stablet"}
                    </MenuItem>,
                    <MenuItem key="swap" onClick={run(menu.onSwap)}>
                      <ListItemIcon>
                        {menu.stacked ? <SwapVertRoundedIcon fontSize="small" /> : <SwapHorizRoundedIcon fontSize="small" />}
                      </ListItemIcon>
                      Vend om visninger
                    </MenuItem>,
                  ];
                })()}
              </Menu>
            )}
          </>
        )}
        <ProfileMenu />
      </Box>
    </Drawer>
  );
}

/** Anbrudd holdes montert når det først er åpnet, så skjemaet ikke laster på nytt ved sidebytte. */
function useAnbruddMount() {
  const location = useLocation();
  const isAnbruddRoute = location.pathname === "/anbrudd" || location.pathname === "/produktskjema";
  const [keepAnbruddMounted, setKeepAnbruddMounted] = React.useState(isAnbruddRoute);

  React.useEffect(() => {
    warmConnection(ANBRUDD_FORM_URL);
    warmConnection(ANBRUDD_SHAREPOINT_URL);
  }, []);

  React.useEffect(() => {
    const page = pathToUsagePage(location.pathname);
    logUsage("page_view", { page, pagePath: location.pathname });
  }, [location.pathname]);

  React.useEffect(() => {
    if (isAnbruddRoute) {
      setKeepAnbruddMounted(true);
    }
  }, [isAnbruddRoute]);

  return { isAnbruddRoute, keepAnbruddMounted };
}

/** Sidene i hovedflaten. */
function MainContent({
  isAnbruddRoute,
  keepAnbruddMounted,
}: {
  isAnbruddRoute: boolean;
  keepAnbruddMounted: boolean;
}) {
  return (
    <>
      {keepAnbruddMounted && (
        <Box sx={{ display: isAnbruddRoute ? "flex" : "none", flexDirection: "column", flex: 1, minHeight: 0, mx: -2, my: -2, p: 0 }}>
          <Suspense fallback={<RouteLoader />}>
            <AndbruddPage />
          </Suspense>
        </Box>
      )}

      <Box sx={{ display: isAnbruddRoute ? "none" : "block", flex: 1, overflowY: "auto" }}>
        <Suspense fallback={<RouteLoader />}>
          <AppRoutes />
        </Suspense>
      </Box>
    </>
  );
}

// Henter interaksjonsfilen i bakgrunnen kort tid etter oppstart, så Interaksjonssøk åpner raskere.
// Hopper over ved datasparing, og i delt visning (panelet er en kopi av appen).
function useWarmInteractionsDownload() {
  React.useEffect(() => {
    if (isSplitEmbedded()) return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return;
    const run = () => {
      void import("../features/interaksjoner/services/useInteractions").then((m) =>
        m.warmInteractionsDownload(),
      );
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const timer = window.setTimeout(() => {
      if (w.requestIdleCallback) w.requestIdleCallback(run, { timeout: 5000 });
      else run();
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);
}

function Layout() {
  useWarmInteractionsDownload();
  return isSplitEmbedded() ? <EmbeddedLayout /> : <FullLayout />;
}

// Starter innlasting av siden og dataene når musen går over menylenken.
function prefetchForPath(path: string) {
  if (path !== "/interaksjoner") return;
  void import("../features/interaksjoner/pages/InteraksjonerPage");
  void import("../features/interaksjoner/services/useInteractions").then((m) =>
    m.preloadInteractionsIndex(),
  );
}

/** Panelet kan ikke åpne en ny delt visning inni seg selv. */
const NO_SPLIT: SidebarSplitProps = { available: false, active: false, onToggle: () => {}, onOpen: () => {} };

/** Høyre panel i delt visning: samme sider og egen meny. Melder fra til hovedvinduet hvilken side den står på. */
function EmbeddedLayout() {
  return (
    <NavigationGuardProvider>
      <EmbeddedBody />
    </NavigationGuardProvider>
  );
}

function EmbeddedBody() {
  const location = useLocation();
  const navigate = useGuardedNavigate();
  const { isAnbruddRoute, keepAnbruddMounted } = useAnbruddMount();
  const { open: searchOpen, closeSearch } = useGlobalSearchHotkey();
  // Egen tilstand, ikke lagret: hovedvinduets valg av smal/bred meny skal ikke påvirkes.
  const [collapsed, setCollapsed] = React.useState(true);

  React.useEffect(() => {
    installCopyTracking();
  }, []);

  // Fortell hovedvinduet hvor vi er, så valget huskes.
  React.useEffect(() => {
    window.parent.postMessage(
      { type: SPLIT_PATH_MESSAGE, path: `${location.pathname}${location.search}` },
      window.location.origin
    );
  }, [location.pathname, location.search]);

  // Fortell hovedvinduet at det er her brukeren jobber (klikk, fokus eller tastetrykk), og at F6 skal
  // bytte vindu. Da går Ctrl + V, Esc og auto-lim inn alltid til vinduet brukeren faktisk står i.
  React.useEffect(() => {
    const tell = (type: string) => window.parent.postMessage({ type }, window.location.origin);
    const onActive = () => tell(SPLIT_FOCUS_MESSAGE);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F6" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        tell(SPLIT_SWITCH_MESSAGE);
      }
    };
    window.addEventListener("focus", onActive);
    document.addEventListener("pointerdown", onActive, true);
    document.addEventListener("focusin", onActive, true);
    document.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("focus", onActive);
      document.removeEventListener("pointerdown", onActive, true);
      document.removeEventListener("focusin", onActive, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, []);

  // Hovedvinduet ber panelet åpne en side (med data, for eksempel utfylt standardtekst).
  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const data = e.data as { type?: string; path?: unknown; state?: unknown } | null;
      if (data?.type !== SPLIT_NAVIGATE_MESSAGE || typeof data.path !== "string" || !data.path.startsWith("/")) return;
      navigate(data.path, { state: data.state ?? undefined });
    };
    window.addEventListener("message", onMessage);
    // Si fra at vi kan ta imot meldinger. Hovedvinduet venter på det når det åpner panelet med data.
    window.parent.postMessage({ type: SPLIT_READY_MESSAGE }, window.location.origin);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);

  // En side i panelet som vil sende brukeren videre, åpner den i hovedvinduet.
  const openBeside = React.useCallback<OpenBeside>((path, state) => {
    window.parent.postMessage({ type: SPLIT_OPEN_MAIN_MESSAGE, path, state }, window.location.origin);
    return true;
  }, []);

  // Fra panelet kan en side alltid åpnes i hovedvinduet.
  const embeddedBridge = React.useMemo(() => ({ openBeside, canOpenBeside: true }), [openBeside]);

  return (
    <SplitBridgeProvider value={embeddedBridge}>
      <Box sx={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <GlobalSearch open={searchOpen} onClose={closeSearch} />
        {/* Panelet har sin egen meny som styrer siden i panelet. Den starter smal for å spare plass. */}
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} split={NO_SPLIT} />
        <Box component="main" sx={{ flex: 1, minWidth: 0, p: 2, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <MainContent isAnbruddRoute={isAnbruddRoute} keepAnbruddMounted={keepAnbruddMounted} />
        </Box>
      </Box>
    </SplitBridgeProvider>
  );
}

function FullLayout() {
  return (
    <NavigationGuardProvider>
      <FullLayoutBody />
    </NavigationGuardProvider>
  );
}

function FullLayoutBody() {
  const [collapsed, setCollapsed] = React.useState<boolean>(() => {
    const stored = localStorage.getItem("sidebar-collapsed");
    return stored === "true";
  });
  React.useEffect(() => {
    localStorage.setItem("sidebar-collapsed", String(collapsed));
  }, [collapsed]);

  const { isAnbruddRoute, keepAnbruddMounted } = useAnbruddMount();

  React.useEffect(() => {
    logUsage("app_open");
    installCopyTracking();
  }, []);

  const { open: searchOpen, closeSearch } = useGlobalSearchHotkey();

  // Delt visning: hovedsiden og en ekstra side i en egen kopi av appen, side om side eller stablet.
  const split = useSplitView();
  const contentRef = React.useRef<HTMLDivElement>(null);
  const mainPaneRef = React.useRef<HTMLDivElement>(null);
  const panelFrameRef = React.useRef<HTMLIFrameElement>(null);
  const location = useLocation();
  const navigate = useNavigate();
  const guardedNavigate = useGuardedNavigate();
  const { getGuard } = useNavigationGuard();
  const { setActivePane, activePane } = split;

  // Gjør et vindu aktivt og flytt tastaturfokus dit, så Ctrl + V, Esc og auto-lim inn går til riktig side.
  const focusPane = React.useCallback(
    (pane: "main" | "panel") => {
      setActivePane(pane);
      if (pane === "panel") {
        panelFrameRef.current?.contentWindow?.focus();
      } else {
        mainPaneRef.current?.focus({ preventScroll: true });
      }
    },
    [setActivePane]
  );
  const switchPane = React.useCallback(
    () => focusPane(activePane === "main" ? "panel" : "main"),
    [focusPane, activePane]
  );

  // F6 bytter mellom vinduene. Fra panelet kommer den som melding (se EmbeddedBody).
  React.useEffect(() => {
    if (!split.active) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F6" && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        switchPane();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [split.active, switchPane]);

  // Sender brukeren videre til en annen side i det andre vinduet. I hovedvinduet er det panelet; i panelet er det hovedvinduet.
  // Data (state) som venter på at panelet skal bli klart, når delt visning åpnes fra for eksempel søket.
  const pendingPanelNavRef = React.useRef<{ path: string; state: unknown } | null>(null);
  const { active: splitActive, available: splitAvailable, openWith: openPanelWith } = split;
  const openBeside = React.useCallback<OpenBeside>(
    (path, state, options) => {
      if (!splitActive) {
        if (!options?.openIfClosed || !splitAvailable) return false;
        // Panelet starter på siden. Eventuell data sendes når panelet melder at det er klart.
        pendingPanelNavRef.current = state === undefined ? null : { path, state };
        openPanelWith(path);
        return true;
      }
      panelFrameRef.current?.contentWindow?.postMessage(
        { type: SPLIT_NAVIGATE_MESSAGE, path, state },
        window.location.origin
      );
      focusPane("panel");
      return true;
    },
    [splitActive, splitAvailable, openPanelWith, focusPane]
  );
  const sendPendingToPanel = React.useCallback(() => {
    const pending = pendingPanelNavRef.current;
    if (!pending) return;
    pendingPanelNavRef.current = null;
    panelFrameRef.current?.contentWindow?.postMessage(
      { type: SPLIT_NAVIGATE_MESSAGE, path: pending.path, state: pending.state },
      window.location.origin
    );
  }, []);
  const openInMain = React.useCallback(
    (path: string, state?: unknown) => {
      guardedNavigate(path, { state: state ?? undefined });
      focusPane("main");
    },
    [guardedNavigate, focusPane]
  );

  // Siden i panelet blir hovedside, og panelet lukkes. Har hovedsiden ulagrede endringer, viser den
  // sin egen dialog i stedet, og da blir alt som det var.
  const promotePane = () => {
    if (getGuard()?.(split.path)) return;
    navigate(split.path);
    split.closeAndReset();
  };
  // «Første» er den siden som ligger først (til venstre, eller øverst når stablet).
  const closeFirst = split.swapped ? split.closeAndReset : promotePane;
  const closeSecond = split.swapped ? promotePane : split.closeAndReset;

  const mainPosition = split.stacked ? (split.swapped ? "nederst" : "øverst") : split.swapped ? "høyre" : "venstre";
  const panelPosition = split.stacked ? (split.swapped ? "øverst" : "nederst") : split.swapped ? "venstre" : "høyre";
  const SwapIcon = split.stacked ? SwapVertRoundedIcon : SwapHorizRoundedIcon;
  const shared = (
    <>
      <PaneAction label="Bytt plass på sidene" onClick={split.swap}>
        <SwapIcon fontSize="small" />
      </PaneAction>
      {split.canStack && (
        <PaneAction
          label={split.stacked ? "Legg sidene side om side" : "Legg sidene over hverandre"}
          onClick={split.toggleStacked}
        >
          {split.stacked ? <VerticalSplitRoundedIcon fontSize="small" /> : <HorizontalSplitRoundedIcon fontSize="small" />}
        </PaneAction>
      )}
    </>
  );

  const fullBridge = React.useMemo(
    () => ({ openBeside, canOpenBeside: splitAvailable }),
    [openBeside, splitAvailable]
  );

  return (
    <SplitBridgeProvider value={fullBridge}>
      <Box sx={{ display: "flex", height: "100vh", overflow: "hidden" }}>
        <GlobalSearch open={searchOpen} onClose={closeSearch} />
        <Suspense fallback={null}>
          <FeedbackLauncher />
          <NoteReminderLauncher />
        </Suspense>
        <Sidebar
          collapsed={collapsed}
          onToggle={() => setCollapsed((v) => !v)}
          split={{
            available: split.available,
            active: split.active,
            onToggle: split.toggle,
            onOpen: split.openWith,
            menu: {
              stacked: split.stacked,
              canStack: split.canStack,
              onToggleStacked: split.toggleStacked,
              onSwap: split.swap,
              onCloseFirst: closeFirst,
              onCloseSecond: closeSecond,
            },
          }}
        />
        <Box
          ref={contentRef}
          sx={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: split.stacked ? "column" : "row" }}
        >
          <Box
            ref={mainPaneRef}
            tabIndex={-1}
            onPointerDownCapture={split.active ? () => setActivePane("main") : undefined}
            onFocusCapture={split.active ? () => setActivePane("main") : undefined}
            sx={{
              order: split.swapped ? 2 : 0,
              flex: split.active ? `0 0 calc(${split.ratio * 100}% - 5px)` : 1,
              minWidth: 0,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              outline: "none",
            }}
          >
            {split.active && (
              <PaneHeader
                title={pageTitleFor(location.pathname)}
                active={split.activePane === "main"}
                position={mainPosition}
                onActivate={() => focusPane("main")}
              >
                {shared}
                <PaneAction label="Lukk denne siden (den andre blir hovedside)" onClick={promotePane}>
                  <CloseRoundedIcon fontSize="small" />
                </PaneAction>
              </PaneHeader>
            )}
            <Box
              component="main"
              sx={{
                flex: 1,
                minWidth: 0,
                minHeight: 0,
                p: 2,
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
                // Delt visning: fastplasserte flater på siden (position: fixed), f.eks. bakgrunnen i
                // Standardtekster, skal holde seg i sin egen kolonne. Uten dette tegnes de over panelet.
                ...(split.active && { contain: "paint" }),
              }}
            >
              <MainContent isAnbruddRoute={isAnbruddRoute} keepAnbruddMounted={keepAnbruddMounted} />
            </Box>
          </Box>

          {split.active && (
            <>
              <SplitDivider
                containerRef={contentRef}
                ratio={split.ratio}
                onRatioChange={split.setRatio}
                stacked={split.stacked}
                reversed={split.swapped}
                order={1}
              />
              <Box
                component="section"
                aria-label="Delt visning"
                sx={{
                  order: split.swapped ? 0 : 2,
                  flex: 1,
                  minWidth: 0,
                  minHeight: 0,
                  display: "flex",
                  flexDirection: "column",
                  overflow: "hidden",
                }}
              >
                <PaneHeader
                  title={pageTitleFor(split.path)}
                  active={split.activePane === "panel"}
                  position={panelPosition}
                  onActivate={() => focusPane("panel")}
                >
                  {shared}
                  <PaneAction label="Gjør denne siden til hovedside" onClick={promotePane}>
                    <OpenInFullRoundedIcon fontSize="small" />
                  </PaneAction>
                  <PaneAction label="Lukk denne siden" onClick={split.closeAndReset}>
                    <CloseRoundedIcon fontSize="small" />
                  </PaneAction>
                </PaneHeader>
                <SplitPane
                  key={split.openCount}
                  frameRef={panelFrameRef}
                  entryPath={split.entryPath}
                  onPathChange={split.setPath}
                  onFocusPane={() => setActivePane("panel")}
                  onSwitchPane={switchPane}
                  onOpenInMain={openInMain}
                  onReady={sendPendingToPanel}
                  onLoad={() => {
                    // Åpnet du siden i panelet (pil ved menyen, Shift-klikk), skal tastene gå dit med en gang.
                    if (split.activePane === "panel") panelFrameRef.current?.contentWindow?.focus();
                  }}
                />
              </Box>
            </>
          )}
        </Box>
      </Box>
    </SplitBridgeProvider>
  );
}

/** Alle sidene. */
function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/omeq" element={<OMEQPage />} />
      <Route path="/lagerbeholdning" element={<LagerbeholdningPage />} />
      <Route path="/standardtekster" element={<StandardTekstPage />} />
      <Route path="/interaksjoner" element={<InteraksjonerPage />} />
      <Route path="/produkt-og-rad" element={<ProduktOgRadPage />} />
      <Route path="/profil" element={<ProfilePage />} />
      <Route path="/statistikk" element={<StatistikkPage />} />
      <Route path="/produktskjema" element={<Navigate to="/anbrudd" replace />} />
      <Route path="/anbrudd" element={null} />
      <Route path="/tilbakemelding" element={<NotesPage />} />
      <Route path="/innspill" element={<InnspillPage />} />
      <Route path="/hva-er-nytt" element={<HvaErNyttPage />} />
      <Route element={<RequireRekspert />}>
        <Route path="/rekspert" element={<RekspertPage />} />
      </Route>
      <Route element={<RequireAdmin />}>
        <Route path="/rekspert/tekststatistikk" element={<StandardtekstStatistikkPage />} />
      </Route>
      <Route element={<RequireOwner />}>
        <Route path="/rekspert/feedbacks" element={<FeedbackPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/omeq" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      {/* Panelet i delt visning er en kopi av appen: oppdatering og dialoger håndteres av hovedvinduet. */}
      {!isSplitEmbedded() && <AppUpdater />}
      <Suspense fallback={<RouteLoader />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/pending-approval" element={<PendingApprovalPage />} />
          <Route
            path="/*"
            element={
              <RequireAuth>
                <Layout />
              </RequireAuth>
            }
          />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
