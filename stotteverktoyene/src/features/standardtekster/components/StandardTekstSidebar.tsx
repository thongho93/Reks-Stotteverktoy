import { useRef, useState, useEffect, useMemo } from "react";
import {
  Box,
  Button,
  CircularProgress,
  Collapse,
  FormControlLabel,
  InputAdornment,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import AddIcon from "@mui/icons-material/Add";
import UnfoldLessIcon from "@mui/icons-material/UnfoldLess";
import UnfoldMoreIcon from "@mui/icons-material/UnfoldMore";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import IconButton from "@mui/material/IconButton";
import VisibilityOffIcon from "@mui/icons-material/VisibilityOff";
import VisibilityIcon from "@mui/icons-material/Visibility";
import ClearIcon from "@mui/icons-material/Clear";
import type { StandardTekst } from "../types";
import styles from "../../../styles/standardTekstPage.module.css";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../../firebase/firebase";
import { useAuthUser } from "../../../app/auth/Auth";
import { logUsage } from "../../../shared/services/usage";
import PinkSwitch from "./PinkSwitch";

const storageKey = (base: string, uid?: string | null) =>
  uid ? `standardtekster:${uid}:${base}` : `standardtekster:${base}`;

function readFavoritesBackup(uid?: string | null) {
  try {
    const perUserRaw = localStorage.getItem(storageKey("favoritesBackup", uid));
    if (perUserRaw) {
      const parsed = JSON.parse(perUserRaw);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
    }

    const legacyRaw = localStorage.getItem("standardtekster:favorites");
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
    }
  } catch {
    // ignore
  }

  return [];
}

function writeFavoritesBackup(favorites: string[], uid?: string | null) {
  try {
    localStorage.setItem(storageKey("favoritesBackup", uid), JSON.stringify(favorites));
    localStorage.setItem("standardtekster:favorites", JSON.stringify(favorites));
  } catch {
    // ignore
  }
}

type Props = {
  disabled?: boolean;
  isAdmin: boolean;
  creating: boolean;
  onCreate: () => void;

  search: string;
  setSearch: (value: string) => void;

  loading: boolean;
  filtered: StandardTekst[];
  onToggleActive?: (id: string, isActive: boolean) => Promise<void> | void;

  selectedId: string | null;
  setSelectedId: (id: string) => void;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
};

function stableHash(input: string) {
  // djb2-ish hash for stable distribution
  let h = 5381;
  for (let i = 0; i < input.length; i++) {
    h = ((h << 5) + h + input.charCodeAt(i)) >>> 0;
  }
  return h >>> 0;
}

function buildCategoryColorMap(categories: string[]) {
  const uniq = Array.from(
    new Set((categories ?? []).map((c) => (c ?? "").trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, "nb"));

  // Deterministic rotation offset so the whole palette doesn't always start at the same hue.
  const seed = stableHash(uniq.join("|"));
  const offset = seed % 360;

  const n = Math.max(uniq.length, 1);

  const map = new Map<string, string>();

  for (let i = 0; i < uniq.length; i++) {
    const name = uniq[i];

    // Evenly spaced hues -> maximum separation
    const hue = (offset + (i * 360) / n) % 360;

    // Alternate S/L for better adjacent contrast
    const variant: 0 | 1 = i % 2 === 1 ? 1 : 0;
    const saturation = variant === 0 ? 70 : 62;
    const lightness = variant === 0 ? 42 : 56;

    map.set(name.toLowerCase(), `hsl(${hue.toFixed(0)} ${saturation}% ${lightness}%)`);
  }

  return map;
}

function getCategoryMarkerColor(category: string, colorMap: Map<string, string>) {
  const c = (category ?? "").trim();
  if (!c) return "#9E9E9E";
  const lower = c.toLowerCase();
  if (lower === "favoritter") return "#F9A825";
  if (lower === "uten kategori") return "#78909C";
  return colorMap.get(lower) ?? "#9E9E9E";
}

function isUtenKategori(category: string) {
  return (category ?? "").trim().toLowerCase() === "uten kategori";
}

function getSearchRank(item: StandardTekst, rawQuery: string) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return 0;

  const category = (item.category ?? "").trim().toLowerCase();
  const title = (item.title ?? "").trim().toLowerCase();
  const content = (item.content ?? "").trim().toLowerCase();

  if (category.includes(query)) return 0;
  if (title.includes(query)) return 1;
  if (content.includes(query)) return 2;

  return 3;
}

export default function StandardTekstSidebar({
  disabled = false,
  isAdmin,
  creating,
  onCreate,
  search,
  setSearch,
  loading,
  filtered,
  onToggleActive,
  selectedId,
  setSelectedId,
  searchInputRef,
}: Props) {
  const { user } = useAuthUser();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesHydrated, setFavoritesHydrated] = useState(false);

  // Category expand/collapse state (persisted locally)
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [expandedHydrated, setExpandedHydrated] = useState(false);

  // Category hide/show state (persisted locally)
  const [hiddenCategories, setHiddenCategories] = useState<Record<string, boolean>>({});
  const [hiddenHydrated, setHiddenHydrated] = useState(false);
  const [showInactive, setShowInactive] = useState<boolean>(false);
  const [activatingId, setActivatingId] = useState<string | null>(null);
  const [draggingFavoriteId, setDraggingFavoriteId] = useState<string | null>(null);
  const [favoriteDropTarget, setFavoriteDropTarget] = useState<{
    id: string;
    position: "before" | "after";
  } | null>(null);

  // Hydrate expand/collapse state from localStorage on mount
  useEffect(() => {
    try {
      const key = storageKey("categoryExpanded", user?.uid);
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        setExpandedCategories(parsed);
      }
    } catch {
      // ignore
    } finally {
      setExpandedHydrated(true);
    }
  }, [user?.uid]);

  // Hydrate hide/show state from localStorage on mount
  useEffect(() => {
    try {
      const key = storageKey("categoryHidden", user?.uid);
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === "object") {
        setHiddenCategories(parsed);
      }
    } catch {
      // ignore
    } finally {
      setHiddenHydrated(true);
    }
  }, [user?.uid]);

  const favoritesDocRef = useMemo(() => {
    if (!user?.uid) return null;
    return doc(db, "users", user.uid, "preferences", "standardtekster");
  }, [user?.uid]);

  // Load favorites for this user (fallback to localStorage if not logged in)
  useEffect(() => {
    let cancelled = false;

    setFavoritesHydrated(false);

    const load = async () => {
      const backup = readFavoritesBackup(user?.uid);

      try {
        if (!favoritesDocRef) {
          if (!cancelled) setFavorites(backup);
          return;
        }

        const snap = await getDoc(favoritesDocRef);
        const data = snap.exists() ? (snap.data() as any) : null;
        const fav = Array.isArray(data?.favorites)
          ? data.favorites.filter((x: any) => typeof x === "string")
          : backup;
        writeFavoritesBackup(fav, user?.uid);
        if (!cancelled) setFavorites(fav);
      } catch {
        if (!cancelled) setFavorites(backup);
      } finally {
        if (!cancelled) {
          setFavoritesHydrated(true);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [favoritesDocRef]);

  // Persist favorites (Firestore per-user, localStorage fallback)
  useEffect(() => {
    // Do not write back until we've loaded existing favorites (prevents wiping on refresh)
    if (!favoritesHydrated) return;

    writeFavoritesBackup(favorites, user?.uid);

    if (!favoritesDocRef) {
      return;
    }

    setDoc(favoritesDocRef, { favorites }, { merge: true }).catch(() => {
      // ignore
    });
  }, [favorites, favoritesDocRef, favoritesHydrated, user?.uid]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveFavoriteTo = (
    draggedId: string,
    targetId: string,
    position: "before" | "after"
  ) => {
    setFavorites((prev) => {
      if (draggedId === targetId) return prev;

      const fromIndex = prev.indexOf(draggedId);
      const targetIndex = prev.indexOf(targetId);
      if (fromIndex === -1 || targetIndex === -1) return prev;

      const insertionBase = targetIndex - (fromIndex < targetIndex ? 1 : 0);
      const insertionIndex = position === "after" ? insertionBase + 1 : insertionBase;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);

      const clampedIndex = Math.max(0, Math.min(insertionIndex, next.length));
      next.splice(clampedIndex, 0, moved);
      return next;
    });
  };

  const isSearching = search.trim().length > 0;
  const visibleItems = useMemo(() => {
    if (isAdmin && showInactive) return filtered;
    return filtered.filter((it) => it.isActive !== false);
  }, [filtered, isAdmin, showInactive]);

  const favoritesIndex = useMemo(() => {
    const index = new Map<string, number>();
    favorites.forEach((id, i) => index.set(id, i));
    return index;
  }, [favorites]);

  // Sort items: favorites on top. Favorites follow manual user order.
  // Non-favorites are ordered by title.
  const sortedItems = useMemo(() => {
    const isSearchingNow = search.trim().length > 0;

    return [...visibleItems].sort((a, b) => {
      if (isSearchingNow) {
        const rankDiff = getSearchRank(a, search) - getSearchRank(b, search);
        if (rankDiff !== 0) return rankDiff;
      }

      const aFav = favorites.includes(a.id);
      const bFav = favorites.includes(b.id);

      if (aFav && !bFav) return -1;
      if (!aFav && bFav) return 1;

      // If both are favorites, keep manual order (fallback to title for safety)
      if (aFav && bFav) {
        const aPos = favoritesIndex.get(a.id);
        const bPos = favoritesIndex.get(b.id);
        if (typeof aPos === "number" && typeof bPos === "number" && aPos !== bPos) {
          return aPos - bPos;
        }
        return a.title.localeCompare(b.title, "nb");
      }

      return a.title.localeCompare(b.title, "nb");
    });
  }, [visibleItems, favorites, search, favoritesIndex]);

  // Group items by category, with favorites as a separate group on top
  const groupedByCategory = useMemo(() => {
    const favoriteItems = isSearching ? [] : sortedItems.filter((it) => favorites.includes(it.id));
    const visibleItems = isSearching
      ? sortedItems
      : sortedItems.filter((it) => !favorites.includes(it.id));

    const groups = new Map<string, StandardTekst[]>();

    for (const it of visibleItems) {
      const key = (it.category ?? "").trim() || "Uten kategori";
      const arr = groups.get(key) ?? [];
      arr.push(it);
      groups.set(key, arr);
    }

    const categoryGroups = Array.from(groups.entries())
      .map(([category, items]) => ({ category, items }))
      .sort((a, b) => {
        if (isSearching) {
          const aRank = Math.min(...a.items.map((item) => getSearchRank(item, search)));
          const bRank = Math.min(...b.items.map((item) => getSearchRank(item, search)));
          if (aRank !== bRank) return aRank - bRank;
        }

        const aIsUncat = isUtenKategori(a.category);
        const bIsUncat = isUtenKategori(b.category);
        if (aIsUncat && !bIsUncat) return 1;
        if (!aIsUncat && bIsUncat) return -1;
        return a.category.localeCompare(b.category, "nb");
      });

    // Favorites group always on top (if any)
    if (favoriteItems.length > 0) {
      return [{ category: "Favoritter", items: favoriteItems }, ...categoryGroups];
    }

    return categoryGroups;
  }, [sortedItems, favorites, isSearching, search]);

  const toggleCategory = (category: string) => {
    setExpandedCategories((prev) => {
      const isExpanded = prev[category] !== false; // default expanded
      return {
        ...prev,
        [category]: !isExpanded,
      };
    });
  };

  const expandAllCategories = () => {
    setExpandedCategories((prev) => {
      const next = { ...prev };
      for (const g of groupedByCategory) {
        if (hiddenCategories[g.category]) continue;
        next[g.category] = true;
      }
      return next;
    });
  };

  const collapseAllCategories = () => {
    setExpandedCategories((prev) => {
      const next = { ...prev };
      for (const g of groupedByCategory) {
        if (hiddenCategories[g.category]) continue;
        next[g.category] = false;
      }
      return next;
    });
  };

  const hideCategory = (category: string) => {
    setHiddenCategories((prev) => ({
      ...prev,
      [category]: true,
    }));
  };

  const showCategory = (category: string) => {
    setHiddenCategories((prev) => {
      const next = { ...prev };
      delete next[category];
      return next;
    });
  };

  // Persist expand/collapse state
  useEffect(() => {
    if (!expandedHydrated) return;
    try {
      const key = storageKey("categoryExpanded", user?.uid);
      localStorage.setItem(key, JSON.stringify(expandedCategories));
    } catch {
      // ignore
    }
  }, [expandedCategories, expandedHydrated, user?.uid]);

  // Persist hide/show state
  useEffect(() => {
    if (!hiddenHydrated) return;
    try {
      const key = storageKey("categoryHidden", user?.uid);
      localStorage.setItem(key, JSON.stringify(hiddenCategories));
    } catch {
      // ignore
    }
  }, [hiddenCategories, hiddenHydrated, user?.uid]);

  const prevSelectedIdRef = useRef<string | null>(null);

  const categoryColorMap = useMemo(() => {
    const cats = visibleItems.map((it) => (it.category ?? "").trim() || "Uten kategori");
    return buildCategoryColorMap(cats);
  }, [visibleItems]);

  const selectStandardTekst = (item: StandardTekst) => {
    logUsage("standardtekst_open", { standardtekstId: item.id });

    setSelectedId(item.id);
  };

  // Ensure the category containing the selected item is expanded
  // Only do this when selection changes due to user interaction, not on initial load.
  useEffect(() => {
    if (!expandedHydrated) return;

    // On initial mount, just record the current selection and do not auto-expand.
    if (prevSelectedIdRef.current === null) {
      prevSelectedIdRef.current = selectedId ?? null;
      return;
    }

    // Only auto-expand when the selectedId actually changes
    if (!selectedId || selectedId === prevSelectedIdRef.current) return;

    prevSelectedIdRef.current = selectedId;

    for (const g of groupedByCategory) {
      if (hiddenCategories[g.category]) continue;
      if (g.items.some((x) => x.id === selectedId)) {
        setExpandedCategories((prev) => ({
          ...prev,
          [g.category]: true,
        }));
        break;
      }
    }
  }, [selectedId, groupedByCategory, expandedHydrated, hiddenCategories]);

  const hiddenCategoryNames = Object.keys(hiddenCategories)
    .filter((k) => hiddenCategories[k])
    .sort((a, b) => a.localeCompare(b, "nb"));

  const endFavoriteDrag = () => {
    setDraggingFavoriteId(null);
    setFavoriteDropTarget(null);
  };

  const getDropPosition = (e: React.DragEvent<HTMLElement>): "before" | "after" => {
    const rect = e.currentTarget.getBoundingClientRect();
    return e.clientY < rect.top + rect.height / 2 ? "before" : "after";
  };

  return (
    <Box component="nav" aria-label="Standardtekster" className={styles.listPanel}>
      {disabled && (
        <Box
          sx={{ position: "absolute", inset: 0, zIndex: 50 }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
        />
      )}

      <Box className={styles.listHeader}>
        <TextField
          fullWidth
          size="small"
          label="Søk i standardtekster"
          value={search}
          inputRef={searchInputRef}
          onFocus={() => {
            // Reset search each time the field is re-activated.
            setSearch("");
          }}
          onChange={(e) => {
            const value = e.target.value;
            setSearch(value);

            if (value.length === 1) {
              logUsage("search_standardtekster", {
                searchLen: value.length,
              });
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setSearch("");
              // Keep initial autofocus behavior, but allow Escape to dismiss focus.
              searchInputRef?.current?.blur();
              (e.currentTarget as HTMLInputElement | null)?.blur?.();
              return;
            }

            if (e.key !== "Enter") return;

            const topMatch = sortedItems[0];
            if (!topMatch) return;

            e.preventDefault();
            selectStandardTekst(topMatch);
          }}
          disabled={disabled}
          slotProps={{
            input: {
              endAdornment: search.trim() ? (
                <InputAdornment position="end">
                  <Tooltip title="Tøm søk" placement="top" arrow>
                    <span>
                      <IconButton
                        edge="end"
                        size="small"
                        aria-label="Tøm søk"
                        onClick={() => setSearch("")}
                        disabled={disabled}
                      >
                        <ClearIcon fontSize="small" />
                      </IconButton>
                    </span>
                  </Tooltip>
                </InputAdornment>
              ) : undefined,
            },
          }}
        />

        <Box className={styles.listTools}>
          <Typography variant="caption" color="text.secondary">
            {search.trim() ? (loading ? "Laster..." : `${sortedItems.length} treff`) : "Kategorier"}
          </Typography>

          <Box sx={{ display: "flex", alignItems: "center" }}>
            <Tooltip title="Kollaps alle" placement="top" arrow>
              <span>
                <IconButton
                  size="small"
                  aria-label="Kollaps alle"
                  onClick={collapseAllCategories}
                  disabled={disabled || groupedByCategory.length === 0}
                >
                  <UnfoldLessIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Ekspander alle" placement="top" arrow>
              <span>
                <IconButton
                  size="small"
                  aria-label="Ekspander alle"
                  onClick={expandAllCategories}
                  disabled={disabled || groupedByCategory.length === 0}
                >
                  <UnfoldMoreIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Box>
        </Box>

        {isAdmin && (
          <FormControlLabel
            sx={{ m: 0 }}
            control={
              <PinkSwitch
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
                disabled={disabled}
              />
            }
            label={
              <Typography variant="caption" color="text.secondary">
                Vis deaktiverte
              </Typography>
            }
          />
        )}
      </Box>

      <Box className={styles.listBody}>
        {loading ? (
          <Box className={styles.sidebarLoading}>
            <CircularProgress size={28} />
          </Box>
        ) : sortedItems.length === 0 ? (
          <Box className={styles.sidebarEmpty}>
            <Typography variant="body2" color="text.secondary">
              Ingen treff.
            </Typography>
          </Box>
        ) : (
          <>
            {groupedByCategory.map((group) => {
              const isHidden = !!hiddenCategories[group.category];
              if (isHidden && !isSearching) return null;

              const isExpanded = isSearching ? true : expandedCategories[group.category] !== false;

              return (
                <Box key={group.category}>
                  <Box className={styles.groupRow}>
                    <button
                      type="button"
                      className={styles.groupToggle}
                      aria-expanded={isExpanded}
                      onClick={() => toggleCategory(group.category)}
                    >
                      <span
                        aria-hidden
                        className={styles.groupDot}
                        style={{ background: getCategoryMarkerColor(group.category, categoryColorMap) }}
                      />
                      <span className={styles.groupName}>{group.category}</span>
                      <span aria-hidden className={styles.groupSign}>
                        {isExpanded ? "−" : `+ ${group.items.length}`}
                      </span>
                    </button>

                    {isHidden ? (
                      <Typography variant="caption" color="text.secondary" sx={{ mr: 1 }}>
                        Skjult
                      </Typography>
                    ) : (
                      group.category !== "Favoritter" && (
                        <Tooltip title="Skjul kategori" placement="top" arrow>
                          <IconButton
                            size="small"
                            className={styles.hoverAction}
                            aria-label={`Skjul kategorien ${group.category}`}
                            onClick={() => hideCategory(group.category)}
                          >
                            <VisibilityOffIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      )
                    )}
                  </Box>

                  <Collapse in={isExpanded} timeout="auto" unmountOnExit>
                    <Box className={styles.groupItems}>
                      {group.items.map((it) => {
                        const isFavoritesGroup = group.category === "Favoritter" && !isSearching;
                        const isFavorite = favorites.includes(it.id);
                        const dropPosition =
                          favoriteDropTarget?.id === it.id ? favoriteDropTarget.position : null;

                        return (
                          <div
                            key={it.id}
                            className={[
                              styles.listItem,
                              it.id === selectedId ? styles.listItemSelected : "",
                              dropPosition === "before" ? styles.listItemDropBefore : "",
                              dropPosition === "after" ? styles.listItemDropAfter : "",
                            ]
                              .filter(Boolean)
                              .join(" ")}
                            draggable={isFavoritesGroup}
                            onDragStart={(e) => {
                              if (!isFavoritesGroup) return;
                              setDraggingFavoriteId(it.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", it.id);
                            }}
                            onDragOver={(e) => {
                              if (!isFavoritesGroup || !draggingFavoriteId || draggingFavoriteId === it.id) return;
                              e.preventDefault();
                              setFavoriteDropTarget({ id: it.id, position: getDropPosition(e) });
                            }}
                            onDrop={(e) => {
                              if (!isFavoritesGroup || !draggingFavoriteId || draggingFavoriteId === it.id) return;
                              e.preventDefault();
                              moveFavoriteTo(draggingFavoriteId, it.id, getDropPosition(e));
                              endFavoriteDrag();
                            }}
                            onDragEnd={endFavoriteDrag}
                          >
                            <button
                              type="button"
                              className={styles.listItemTitle}
                              aria-current={it.id === selectedId ? "true" : undefined}
                              onClick={() => selectStandardTekst(it)}
                            >
                              {it.title}
                              {it.isActive === false && (
                                <span className={styles.listItemMeta}>Deaktivert</span>
                              )}
                            </button>

                            {isFavoritesGroup ? (
                              <Tooltip title="Dra for å endre rekkefølge" placement="top" arrow>
                                <span aria-hidden className={`${styles.hoverAction} ${styles.dragHandle}`}>
                                  <DragIndicatorIcon sx={{ fontSize: 16 }} />
                                </span>
                              </Tooltip>
                            ) : null}

                            {isAdmin && onToggleActive ? (
                              <Tooltip
                                title={it.isActive === false ? "Reaktiver standardtekst" : "Deaktiver standardtekst"}
                                placement="top"
                                arrow
                              >
                                <span className={styles.hoverAction}>
                                  <IconButton
                                    size="small"
                                    aria-label={
                                      it.isActive === false ? `Reaktiver ${it.title}` : `Deaktiver ${it.title}`
                                    }
                                    disabled={activatingId === it.id}
                                    onClick={async () => {
                                      const nextActive = it.isActive === false;
                                      try {
                                        setActivatingId(it.id);
                                        await onToggleActive(it.id, nextActive);
                                      } finally {
                                        setActivatingId(null);
                                      }
                                    }}
                                  >
                                    {it.isActive === false ? (
                                      <VisibilityIcon sx={{ fontSize: 16 }} />
                                    ) : (
                                      <VisibilityOffIcon sx={{ fontSize: 16 }} />
                                    )}
                                  </IconButton>
                                </span>
                              </Tooltip>
                            ) : null}

                            <IconButton
                              size="small"
                              aria-label={
                                isFavorite
                                  ? `Fjern ${it.title} fra favoritter`
                                  : `Legg ${it.title} til favoritter`
                              }
                              onClick={() => toggleFavorite(it.id)}
                              sx={{ flexShrink: 0 }}
                            >
                              {isFavorite ? (
                                <StarIcon fontSize="small" color="warning" />
                              ) : (
                                <StarBorderIcon fontSize="small" sx={{ opacity: 0.6 }} />
                              )}
                            </IconButton>
                          </div>
                        );
                      })}
                    </Box>
                  </Collapse>
                </Box>
              );
            })}

            {hiddenCategoryNames.length > 0 && (
              <Box className={styles.hiddenCategories}>
                <Typography variant="caption" color="text.secondary" sx={{ display: "block", px: 1.25 }}>
                  Skjulte kategorier
                </Typography>
                {hiddenCategoryNames.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={styles.groupToggle}
                    onClick={() => showCategory(cat)}
                  >
                    <span
                      aria-hidden
                      className={styles.groupDot}
                      style={{ background: getCategoryMarkerColor(cat, categoryColorMap) }}
                    />
                    <span className={styles.hiddenName}>{cat}</span>
                  </button>
                ))}
              </Box>
            )}
          </>
        )}
      </Box>

      {isAdmin && (
        <Box className={styles.listFooter}>
          <Button
            fullWidth
            variant="outlined"
            color="inherit"
            startIcon={<AddIcon />}
            onClick={onCreate}
            disabled={creating}
            className={styles.newTextButton}
          >
            {creating ? "Oppretter..." : "Ny standardtekst"}
          </Button>
        </Box>
      )}
    </Box>
  );
}
