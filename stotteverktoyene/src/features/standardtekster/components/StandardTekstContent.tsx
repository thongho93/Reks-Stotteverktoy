import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Menu,
  MenuItem,
  Paper,
  Popover,
  Switch,
  Tooltip,
  Typography,
  TextField,
  Stack,
  Autocomplete,
  Popper,
  List,
  ListItemButton,
  ListItemText,
  Chip,
} from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { StandardTekst } from "../types";
import styles from "../../../styles/standardTekstPage.module.css";
import { plainTextFromSelection } from "../utils/copySelection";
import { STANDARDTEKST_TOKEN_DEFS } from "../utils/preparat";
import { removeCompanyName, templateUsesPreparat1 } from "../utils/content";
import { renderContentWithPreparatHighlight } from "../utils/render";
import {
  NBSP,
  SPECIAL_CHAR_GROUPS,
  autoReplaceAtCaret,
  cleanPastedText,
  undoAutoReplace,
  validateTemplate,
} from "../utils/editorText";

const AUTOREPLACE_STORAGE_KEY = "standardtekst-autoerstatning";
const RECENT_TOKENS_STORAGE_KEY = "standardtekst-sist-brukte-felt";

// Innsettingsfeltene grupperes etter hva de brukes til, så de tar én rad i stedet for tre.
// Felt som ikke står her havner i «Andre».
const TOKEN_MENU_GROUPS: Array<{ title: string; labels: string[] }> = [
  { title: "Preparat", labels: ["PREPARAT1", "PREPARAT2", "VIRKESTOFF", "DEN_DE", "VAREN(E)", "MEDISIN(ENE)"] },
  { title: "Tall og dato", labels: ["TALL", "TALL1", "PAKKE", "DATO", "DATO_MND", "KLOKKESLETT_DAG"] },
  {
    title: "Dosering og form",
    labels: ["DOSERING", "DOSERING1", "DOSERING2", "FORMULERING", "FORMULERING1", "FORMULERING2"],
  },
  { title: "Fritekst og valg", labels: ["FRITEKST", "FRITEKST1", "FRITEKST2", "ALTERNATIV", "VALGFRI SETNING"] },
];

function readRecentTokens(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(RECENT_TOKENS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === "string").slice(0, 5) : [];
  } catch {
    return [];
  }
}
const RECENT_CHARS_STORAGE_KEY = "standardtekst-sist-brukte-tegn";
const PREVIEW_STORAGE_KEY = "standardtekst-forhandsvisning";

function readStoredFlag(key: string, fallback: boolean): boolean {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : raw === "1";
  } catch {
    return fallback;
  }
}

function writeStoredValue(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Lokal lagring kan være blokkert; valget gjelder da bare denne økten.
  }
}

function readRecentChars(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(RECENT_CHARS_STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === "string").slice(0, 8) : [];
  } catch {
    return [];
  }
}

type Props = {
  selected: StandardTekst | null;
  loading: boolean;
  isAdmin: boolean;

  isEditing: boolean;
  draftTitle: string;
  draftCategory: string;
  draftContent: string;
  saving: boolean;

  onDraftTitleChange: (value: string) => void;
  onDraftCategoryChange: (value: string) => void;
  onDraftContentChange: (value: string) => void;

  onCancel: () => void;
  onSave: () => void;
  onStartEdit: () => void;
  // Åpner historikken (eldre versjoner). Utelatt for tekster som ikke er lagret ennå.
  onOpenHistory?: () => void;
  onDelete: () => void;
  deleting: boolean;

  onCopy: () => Promise<boolean>;

  editorTools?: ReactNode;
  belowContent?: ReactNode;

  previewNode: ReactNode;
  categoryOptions?: string[];
};



export default function StandardTekstContent({
  selected,
  loading,
  isAdmin,
  isEditing,
  draftTitle,
  draftCategory,
  draftContent,
  saving,
  onDraftTitleChange,
  onDraftCategoryChange,
  onDraftContentChange,
  onCancel,
  onSave,
  onStartEdit,
  onOpenHistory,
  onDelete,
  deleting,
  onCopy,
  editorTools,
  belowContent,
  previewNode,
  categoryOptions = [],
}: Props) {
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const contentInputRef = useRef<HTMLTextAreaElement | null>(null);
  const didInitNewStandardtekstContentRef = useRef(false);

  const [tokenPickerOpen, setTokenPickerOpen] = useState(false);
  const [tokenPickerAnchor, setTokenPickerAnchor] = useState<HTMLElement | null>(null);
  const [tokenQuery, setTokenQuery] = useState("");
  const [tokenCursor, setTokenCursor] = useState<{ start: number; end: number }>({
    start: 0,
    end: 0,
  });
  const [tokenActiveIndex, setTokenActiveIndex] = useState(0);

  // Spesialtegn, autoerstatning, forhåndsvisning og sjekk før lagring.
  const [specialAnchor, setSpecialAnchor] = useState<HTMLElement | null>(null);
  const specialCursorRef = useRef<{ start: number; end: number }>({ start: 0, end: 0 });
  const [recentChars, setRecentChars] = useState<string[]>(readRecentChars);
  const [autoReplace, setAutoReplace] = useState<boolean>(() => readStoredFlag(AUTOREPLACE_STORAGE_KEY, true));
  const [previewOpen, setPreviewOpen] = useState<boolean>(() => readStoredFlag(PREVIEW_STORAGE_KEY, true));
  const [pasteNote, setPasteNote] = useState(false);
  const [saveWarnOpen, setSaveWarnOpen] = useState(false);
  const [tokenMenu, setTokenMenu] = useState<{ title: string; anchor: HTMLElement } | null>(null);
  const [recentTokens, setRecentTokens] = useState<string[]>(readRecentTokens);
  const lastAutoReplaceRef = useRef<{ start: number; original: string; replacement: string } | null>(null);

  const templateWarnings = useMemo(() => (isEditing ? validateTemplate(draftContent) : []), [draftContent, isEditing]);

  useEffect(() => {
    if (!pasteNote) return undefined;
    const timer = window.setTimeout(() => setPasteNote(false), 4000);
    return () => window.clearTimeout(timer);
  }, [pasteNote]);

  const TOKEN_OPTIONS = useMemo(() => STANDARDTEKST_TOKEN_DEFS, []);

  const DEFAULT_NEW_STANDARDTEKST_CONTENT =
    "Hei, og takk for bestillingen din.\n\n" +
    "\n" +
    "Vennlig hilsen\n" +
    "XX, farmasøyt";
  const DEFAULT_NEW_STANDARDTEKST_CURSOR_POS = Math.max(
    0,
    DEFAULT_NEW_STANDARDTEKST_CONTENT.indexOf("\n\n") + 2
  );

  useEffect(() => {
    // Reset the one-time flag when we leave editing or change selection away from "Ny standardtekst"
    if (!isEditing || !selected || selected.title !== "Ny standardtekst") {
      didInitNewStandardtekstContentRef.current = false;
    }
  }, [isEditing, selected]);

  useEffect(() => {
    if (!isEditing) return;
    if (!selected || selected.title !== "Ny standardtekst") return;
    if (didInitNewStandardtekstContentRef.current) return;
    if (draftContent.trim().length > 0) {
      // Don't overwrite existing content, but still consider this "initialized"
      didInitNewStandardtekstContentRef.current = true;
      return;
    }

    didInitNewStandardtekstContentRef.current = true;
    onDraftContentChange(DEFAULT_NEW_STANDARDTEKST_CONTENT);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = contentInputRef.current;
        if (!el) return;
        el.focus();
        el.setSelectionRange(
          DEFAULT_NEW_STANDARDTEKST_CURSOR_POS,
          DEFAULT_NEW_STANDARDTEKST_CURSOR_POS
        );
      });
    });
  }, [isEditing, selected, draftContent, onDraftContentChange]);

  const filteredTokenOptions = useMemo(() => {
    const q = tokenQuery.trim().toLowerCase();
    if (!q) return TOKEN_OPTIONS;
    return TOKEN_OPTIONS.filter(
      (t) => t.label.toLowerCase().includes(q) || (t.help ?? "").toLowerCase().includes(q)
    );
  }, [TOKEN_OPTIONS, tokenQuery]);

  useEffect(() => {
    if (!isEditing) return;

    requestAnimationFrame(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    });
  }, [isEditing]);

  const closeTokenPicker = () => {
    setTokenPickerOpen(false);
    setTokenQuery("");
    setTokenActiveIndex(0);
    // re-focus the textarea
    requestAnimationFrame(() => {
      contentInputRef.current?.focus();
    });
  };

  // Erstatter området (start, end) i tekstfeltet med `text`. Bruker nettleserens insertText, så
  // Ctrl+Z fortsatt angrer innsettingen; faller tilbake til en vanlig state-oppdatering.
  const replaceRange = (start: number, end: number, text: string) => {
    const textarea = contentInputRef.current;
    if (!textarea) return;

    const safeStart = Math.max(0, Math.min(start ?? 0, draftContent.length));
    const safeEnd = Math.max(safeStart, Math.min(end ?? safeStart, draftContent.length));

    textarea.focus();
    textarea.setSelectionRange(safeStart, safeEnd);
    let done = false;
    try {
      done = document.execCommand("insertText", false, text);
    } catch {
      done = false;
    }
    if (done) return;

    onDraftContentChange(`${draftContent.slice(0, safeStart)}${text}${draftContent.slice(safeEnd)}`);
    const nextPos = safeStart + text.length;
    requestAnimationFrame(() => {
      contentInputRef.current?.focus();
      contentInputRef.current?.setSelectionRange(nextPos, nextPos);
    });
  };

  // Helper: Insert token at an explicit range (start, end), replacing selection
  const insertTokenAtRange = (tokenText: string, start: number, end: number) => {
    const textarea = contentInputRef.current;
    if (!textarea) return;

    const safeStart = Math.max(0, Math.min(start ?? 0, draftContent.length));
    const safeEnd = Math.max(safeStart, Math.min(end ?? safeStart, draftContent.length));

    const before = draftContent.slice(0, safeStart);
    const after = draftContent.slice(safeEnd);

    // Insert token with a leading space if needed, and trailing space for nicer flow.
    const needsLeadingSpace = before.length > 0 && !/\s$/.test(before);
    const needsTrailingSpace = after.length > 0 && !/^\s/.test(after);

    const insert = `${needsLeadingSpace ? " " : ""}${tokenText}${needsTrailingSpace ? " " : ""}`;
    replaceRange(safeStart, safeEnd, insert);

    if (tokenPickerOpen) closeTokenPicker();
  };

  const openSpecialChars = (anchor: HTMLElement) => {
    const textarea = contentInputRef.current;
    specialCursorRef.current = {
      start: textarea?.selectionStart ?? draftContent.length,
      end: textarea?.selectionEnd ?? draftContent.length,
    };
    setSpecialAnchor(anchor);
  };

  const insertSpecialChar = (char: string) => {
    const { start, end } = specialCursorRef.current;
    setSpecialAnchor(null);
    replaceRange(start, end, char);
    const next = [char, ...recentChars.filter((c) => c !== char)].slice(0, 8);
    setRecentChars(next);
    writeStoredValue(RECENT_CHARS_STORAGE_KEY, JSON.stringify(next));
  };

  const handleCancelClick = () => {
    // Hvis dette er en helt ny standardtekst uten innhold, spør om å slette den
    if (isAdmin && isEmptyNewDraft) {
      onDelete();
      return;
    }
    onCancel();
  };

  // Lagre-knappen og Ctrl+Enter: advar først hvis sjekken fant noe.
  const handleSaveClick = () => {
    if (saving) return;
    if (templateWarnings.length > 0) {
      setSaveWarnOpen(true);
      return;
    }
    onSave();
  };

  const insertTokenAtCursor = (tokenText: string) => {
    const textarea = contentInputRef.current;
    if (!textarea) return;

    const start = tokenCursor.start ?? textarea.selectionStart ?? 0;
    const end = tokenCursor.end ?? textarea.selectionEnd ?? start;

    insertTokenAtRange(tokenText, start, end);
  };

  // Helper for inserting token at current textarea selection (not using tokenCursor)
  const tokenMenuGroups = useMemo(() => {
    const known = new Set(TOKEN_MENU_GROUPS.flatMap((g) => g.labels));
    const groups = TOKEN_MENU_GROUPS.map((g) => ({
      title: g.title,
      tokens: g.labels
        .map((label) => TOKEN_OPTIONS.find((t) => t.label === label))
        .filter((t): t is (typeof TOKEN_OPTIONS)[number] => Boolean(t)),
    }));
    const rest = TOKEN_OPTIONS.filter((t) => !known.has(t.label));
    if (rest.length) groups.push({ title: "Andre", tokens: rest });
    return groups.filter((g) => g.tokens.length > 0);
  }, [TOKEN_OPTIONS]);

  const recentTokenDefs = useMemo(
    () =>
      recentTokens
        .map((label) => TOKEN_OPTIONS.find((t) => t.label === label))
        .filter((t): t is (typeof TOKEN_OPTIONS)[number] => Boolean(t)),
    [recentTokens, TOKEN_OPTIONS],
  );

  const rememberToken = (label: string) => {
    const next = [label, ...recentTokens.filter((l) => l !== label)].slice(0, 5);
    setRecentTokens(next);
    writeStoredValue(RECENT_TOKENS_STORAGE_KEY, JSON.stringify(next));
  };

  const openTokenMenu = (title: string, anchor: HTMLElement) => {
    const textarea = contentInputRef.current;
    specialCursorRef.current = {
      start: textarea?.selectionStart ?? draftContent.length,
      end: textarea?.selectionEnd ?? draftContent.length,
    };
    setTokenMenu({ title, anchor });
  };

  const insertTokenFromMenu = (label: string, insert: string) => {
    const { start, end } = specialCursorRef.current;
    setTokenMenu(null);
    insertTokenAtRange(insert, start, end);
    rememberToken(label);
  };

  const insertTokenFromTextareaSelection = (tokenText: string, label?: string) => {
    if (label) rememberToken(label);
    const textarea = contentInputRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart ?? 0;
    const end = textarea.selectionEnd ?? start;

    // Update tokenCursor for consistency, but do NOT rely on it for the insert
    setTokenCursor({ start, end });

    insertTokenAtRange(tokenText, start, end);
  };

  const openTokenPickerFromEvent = (anchor: HTMLElement) => {
    const textarea = contentInputRef.current;
    setTokenPickerAnchor(anchor);
    setTokenPickerOpen(true);
    setTokenQuery("");
    setTokenActiveIndex(0);

    setTokenCursor({
      start: textarea?.selectionStart ?? 0,
      end: textarea?.selectionEnd ?? 0,
    });

    // Let popper render, then focus its search input (we'll identify it via id)
    requestAnimationFrame(() => {
      const el = document.getElementById("token-picker-input") as HTMLInputElement | null;
      el?.focus();
      el?.select();
    });
  };

  useEffect(() => {
    if (!tokenPickerOpen) return;

    const onDocMouseDown = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      const popperEl = document
        .getElementById("token-picker-input")
        ?.closest("[data-popper-placement]");
      if (popperEl && target && popperEl.contains(target)) return;
      closeTokenPicker();
    };

    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [tokenPickerOpen]);

  const handleCopy = () => {
    void onCopy();
  };

  const lockBeforeEdit = Boolean(selected && !isEditing && selected.title === "Ny standardtekst");

  const isEmptyNewDraft = Boolean(
    selected &&
      selected.title === "Ny standardtekst" &&
      (draftTitle.trim() === "Ny standardtekst" ||
        draftCategory.trim() === "" ||
        draftContent.trim() === "")
  );

  // Inline «kode»-stil for syntaks-eksemplene i forklaringen under editoren.
  const codeSx = {
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, Liberation Mono, monospace",
    fontSize: "0.85em",
    px: 0.5,
    py: 0.1,
    borderRadius: "4px",
    bgcolor: (theme: Theme) =>
      theme.palette.mode === "dark" ? "rgba(148,163,184,0.16)" : "rgba(100,116,139,0.12)",
    border: (theme: Theme) =>
      `1px solid ${theme.palette.mode === "dark" ? "rgba(148,163,184,0.28)" : "rgba(100,116,139,0.22)"}`,
    whiteSpace: "nowrap",
  } as const;

  return (
    <Box component="article" className={styles.document}>
      {selected && (
        <Box className={styles.documentHeader}>
          <Typography variant="h2" component="h1" className={styles.title}>
            {selected.title}
          </Typography>

          {isAdmin && !isEditing && (
            <Box display="flex" gap={1} flexShrink={0}>
              <Button
                variant="outlined"
                color="inherit"
                size="small"
                onClick={onStartEdit}
                className={styles.pillButton}
              >
                Rediger
              </Button>
              {onOpenHistory ? (
                <Button
                  variant="outlined"
                  color="inherit"
                  size="small"
                  onClick={onOpenHistory}
                  className={styles.pillButton}
                  disabled={saving || deleting}
                >
                  Historikk
                </Button>
              ) : null}
              <Button
                variant="outlined"
                size="small"
                color="error"
                onClick={onDelete}
                className={styles.pillButton}
                disabled={saving || deleting}
              >
                Slett
              </Button>
            </Box>
          )}
        </Box>
      )}

      {isAdmin && isEditing && selected && (
        <Typography variant="body2" color="text.secondary" className={styles.category}>
          {selected.category}
        </Typography>
      )}

      <Paper
        // Sticky handlingsrad krever at papiret ikke klipper innholdet (.contentPaper har overflow: hidden).
        sx={{ position: "relative", ...(isEditing ? { "&&": { overflow: "visible" } } : {}) }}
        onClick={selected && !isEditing && !lockBeforeEdit ? handleCopy : undefined}
        className={
          [
            styles.contentPaper,
            !selected ? styles.contentPaperEmpty : "",
            selected && !isEditing ? styles.contentPaperCopy : "",
          ]
            .filter(Boolean)
            .join(" ")
        }
      >
      {!selected && !loading && (
        <Box className={styles.emptyState}>
          <Typography
            variant="h4"
            color="text.secondary"
            className={styles.emptyStateTitle}
            sx={{
              fontSize: "clamp(2rem, 1.45rem + 1.15vw)",
              fontWeight: 700,
              lineHeight: 1.18,
            }}
          >
            Søk eller velg en standardtekst fra listen
          </Typography>
          <Box
            component="img"
            src="/img/checkthisout.gif"
            alt="Velg standardtekst"
            loading="lazy"
            decoding="async"
            className={styles.emptyStateImage}
          />
        </Box>
      )}

      {selected && (
        <>
          {lockBeforeEdit ? (
            <Box
              className={styles.contentLockOverlay}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onMouseDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            />
          ) : null}
          {isEditing ? (
            <>
              <Stack
                spacing={2}
                onKeyDown={(e) => {
                  // Ctrl/Cmd + Enter lagrer fra alle feltene (Ctrl+S er opptatt av preparatsøket).
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
                    e.preventDefault();
                    e.stopPropagation();
                    handleSaveClick();
                  }
                }}
              >
                <Box sx={{ display: "flex", gap: 2, alignItems: "flex-end" }}>
                  <TextField
                    fullWidth
                    size="small"
                    label="Overskrift"
                    value={
                      selected?.title === "Ny standardtekst" && draftTitle.trim() === "Ny standardtekst"
                        ? ""
                        : draftTitle
                    }
                    placeholder="F.eks. Hyppig uttak…"
                    onChange={(e) => onDraftTitleChange(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        handleCancelClick();
                      }
                    }}
                    inputRef={titleInputRef}
                    className={styles.editorTitleField}
                    sx={{ flex: 1, mt: 1 }}
                  />

                  {editorTools ? (
                    <Box sx={{ pb: 0.25, flexShrink: 0 }} onClick={(e) => e.stopPropagation()}>
                      {editorTools}
                    </Box>
                  ) : null}
                </Box>

                {isAdmin ? (
                  <Autocomplete
                    freeSolo
                    options={categoryOptions}
                    value={draftCategory}
                    onInputChange={(_, value) => onDraftCategoryChange(value)}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        fullWidth
                        size="small"
                        label="Kategori"
                        placeholder="F.eks. Vedtak, Restvare, Interaksjon"
                      />
                    )}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : null}

                <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap", mb: -0.5 }}>
                  <Tooltip title="Sett inn spesialtegn som «», –, ≥, ½, ° og hardt mellomrom">
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      onClick={(e) => openSpecialChars(e.currentTarget)}
                      sx={{ textTransform: "none", fontWeight: 600, borderRadius: 999, minWidth: 0, px: 1.5 }}
                    >
                      Ω Spesialtegn
                    </Button>
                  </Tooltip>
                  <Tooltip
                    title="Bytter ut tegn mens du skriver: -- blir –, ... blir …, >= blir ≥, <= blir ≤, anførselstegn blir «», 1/2 blir ½ og mikrog blir mcg. Trykk Backspace rett etter for å angre."
                  >
                    <FormControlLabel
                      sx={{ m: 0, "& .MuiFormControlLabel-label": { fontSize: "0.8rem", color: "text.secondary" } }}
                      control={
                        <Switch
                          size="small"
                          checked={autoReplace}
                          onChange={(e) => {
                            setAutoReplace(e.target.checked);
                            writeStoredValue(AUTOREPLACE_STORAGE_KEY, e.target.checked ? "1" : "0");
                          }}
                        />
                      }
                      label="Autoerstatning av tegn"
                    />
                  </Tooltip>
                  {pasteNote ? (
                    <Typography variant="caption" color="text.secondary" role="status">
                      Innlimt tekst er ryddet (anførselstegn, punkttegn og skjulte mellomrom).
                    </Typography>
                  ) : null}
                </Box>

                <TextField
                  fullWidth
                  multiline
                  minRows={10}
                  label="Tekst"
                  helperText="Tips: Shift+Space for søk av innsettingsfelt – eller bruk hurtigvalgene under."
                  value={draftContent}
                  inputRef={contentInputRef}
                  onChange={(e) => {
                    const el = e.target as HTMLTextAreaElement;
                    const native = e.nativeEvent as InputEvent;
                    if (
                      autoReplace &&
                      native.inputType === "insertText" &&
                      typeof native.data === "string" &&
                      native.data.length === 1
                    ) {
                      const result = autoReplaceAtCaret(el.value, el.selectionStart ?? el.value.length, native.data);
                      if (result) {
                        lastAutoReplaceRef.current = {
                          start: result.start,
                          original: result.original,
                          replacement: result.replacement,
                        };
                        onDraftContentChange(result.value);
                        requestAnimationFrame(() => {
                          contentInputRef.current?.setSelectionRange(result.caret, result.caret);
                        });
                        return;
                      }
                    }
                    lastAutoReplaceRef.current = null;
                    onDraftContentChange(el.value);
                  }}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData("text/plain");
                    if (!text) return;
                    const cleaned = cleanPastedText(text);
                    if (cleaned === text) return;
                    const textarea = contentInputRef.current;
                    if (!textarea) return;
                    e.preventDefault();
                    replaceRange(textarea.selectionStart ?? 0, textarea.selectionEnd ?? 0, cleaned);
                    setPasteNote(true);
                  }}
                  onKeyDown={(e) => {
                    const isCmd = e.metaKey;
                    const isCtrl = e.ctrlKey;

                    // Backspace rett etter en autoerstatning angrer den (-- → – og tilbake).
                    const textarea = contentInputRef.current;
                    if (
                      e.key === "Backspace" &&
                      !isCmd &&
                      !isCtrl &&
                      !e.altKey &&
                      lastAutoReplaceRef.current &&
                      textarea &&
                      textarea.selectionStart === textarea.selectionEnd
                    ) {
                      const undone = undoAutoReplace(
                        textarea.value,
                        textarea.selectionStart,
                        lastAutoReplaceRef.current
                      );
                      lastAutoReplaceRef.current = null;
                      if (undone) {
                        e.preventDefault();
                        onDraftContentChange(undone.value);
                        requestAnimationFrame(() => {
                          contentInputRef.current?.setSelectionRange(undone.caret, undone.caret);
                        });
                        return;
                      }
                    }

                    if (e.key === "Escape" && !tokenPickerOpen) {
                      e.preventDefault();
                      e.stopPropagation();
                      handleCancelClick();
                      return;
                    }
                    const isShift = e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey;

                    const isSpace = e.code === "Space" || e.key === " ";
                    const isK = (e.key || "").toLowerCase() === "k";

                    // Primary shortcuts:
                    // - Shift+Space (Ctrl/Cmd+Space er tatt av globalt søk)
                    // - Cmd/Ctrl + K (works on Mac where Cmd+Space is typically reserved for Spotlight)
                    const openToken = (isShift && isSpace) || ((isCmd || isCtrl) && isK);

                    if (openToken) {
                      e.preventDefault();
                      e.stopPropagation();
                      openTokenPickerFromEvent(e.currentTarget as HTMLElement);
                      return;
                    }

                    if (tokenPickerOpen) {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        e.stopPropagation();
                        closeTokenPicker();
                        return;
                      }
                    }
                  }}
                />

                {templateWarnings.length > 0 ? (
                  <Alert severity="warning" sx={{ py: 0.25, "& .MuiAlert-message": { py: 0.5 } }}>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 0.25 }}>
                      Sjekk før lagring
                    </Typography>
                    <Box component="ul" sx={{ m: 0, pl: 2.25, fontSize: "0.85rem" }}>
                      {templateWarnings.map((w) => (
                        <li key={w.id}>{w.message}</li>
                      ))}
                    </Box>
                  </Alert>
                ) : null}

                <Box
                  sx={{
                    border: "1px solid",
                    borderColor: "divider",
                    borderRadius: 2,
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 1.5, py: 0.5 }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                      Forhåndsvisning
                    </Typography>
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => {
                        setPreviewOpen((v) => {
                          writeStoredValue(PREVIEW_STORAGE_KEY, v ? "0" : "1");
                          return !v;
                        });
                      }}
                      sx={{ textTransform: "none", minWidth: 0, fontSize: "0.75rem" }}
                    >
                      {previewOpen ? "Skjul" : "Vis"}
                    </Button>
                  </Box>
                  {previewOpen ? (
                    <Box
                      className={styles.body}
                      sx={{ px: 1.5, pb: 1.25, maxHeight: 240, overflow: "auto", fontSize: "0.95rem" }}
                      aria-label="Forhåndsvisning av teksten"
                    >
                      {renderContentWithPreparatHighlight(removeCompanyName(draftContent) || "(Tom tekst)", [], {
                        enableSecondaryHighlight: templateUsesPreparat1(draftContent),
                      })}
                    </Box>
                  ) : null}
                </Box>

                <Box sx={{ mt: 0.5 }}>
                  <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                    <Typography variant="caption" color="text.secondary">
                      Innsettingsfelt:
                    </Typography>

                    {tokenMenuGroups.map((group) => (
                      <Button
                        key={group.title}
                        size="small"
                        variant="outlined"
                        color="inherit"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => openTokenMenu(group.title, e.currentTarget)}
                        sx={{ textTransform: "none", borderRadius: 999, minWidth: 0, px: 1.5, fontWeight: 600 }}
                      >
                        {group.title} ▾
                      </Button>
                    ))}

                    {recentTokenDefs.length > 0 ? (
                      <>
                        <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                          Sist brukt:
                        </Typography>
                        {recentTokenDefs.map((t) => (
                          <Chip
                            key={t.label}
                            size="small"
                            variant="outlined"
                            label={t.label}
                            clickable
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => insertTokenFromTextareaSelection(t.insert, t.label)}
                          />
                        ))}
                      </>
                    ) : null}
                  </Stack>
                </Box>

                <Box
                  component="details"
                  onClick={(e) => e.stopPropagation()}
                  sx={{
                    mt: 0.5,
                    fontSize: "0.8rem",
                    color: "text.secondary",
                    "& > summary": {
                      cursor: "pointer",
                      userSelect: "none",
                      fontWeight: 600,
                      color: "text.secondary",
                      listStyle: "revert",
                    },
                  }}
                >
                  <Box component="summary">Slik fungerer feltene (syntaks)</Box>

                  <Box sx={{ mt: 1, display: "flex", flexDirection: "column", gap: 1.25, lineHeight: 1.5 }}>
                    <Box>
                      <strong>Innsettingsfelt (tokens).</strong> Skriv token-navnet rett i teksten,
                      f.eks. <Box component="code" sx={codeSx}>PREPARAT1</Box>,{" "}
                      <Box component="code" sx={codeSx}>TALL</Box>,{" "}
                      <Box component="code" sx={codeSx}>DOSERING</Box> eller{" "}
                      <Box component="code" sx={codeSx}>FORMULERING</Box>. Det blir automatisk et
                      utfyllingsfelt/chip som fylles ut før kopiering. Bruk hurtigvalgene over eller{" "}
                      <Box component="code" sx={codeSx}>Shift+Space</Box>. Nummererte varianter
                      (<Box component="code" sx={codeSx}>TALL1</Box>,{" "}
                      <Box component="code" sx={codeSx}>FORMULERING2</Box>) knytter feltet til
                      preparat 1/2.
                    </Box>

                    <Box>
                      <strong>Krøllparenteser på tokens.</strong> Du kan skrive et token i doble
                      krøllparenteser, f.eks. <Box component="code" sx={codeSx}>{"{{TALL}}"}</Box> —
                      samme effekt som <Box component="code" sx={codeSx}>TALL</Box>. Nyttig når
                      tokenet står klint inntil andre tegn, som{" "}
                      <Box component="code" sx={codeSx}>{"{{TALL}}stk"}</Box>.
                    </Box>

                    <Box>
                      <strong>Alternativ.</strong>{" "}
                      <Box component="code" sx={codeSx}>{"{{alt 1 / alt 2}}"}</Box> lar brukeren
                      velge ett alternativ før kopiering. Skråstrek{" "}
                      <Box component="code" sx={codeSx}>/</Box> skiller alternativene. Vanlig
                      «og/eller» i teksten berøres ikke – kun tekst i{" "}
                      <Box component="code" sx={codeSx}>{"{{ }}"}</Box> med skråstrek.
                    </Box>

                    <Box>
                      <strong>Avkryssbar setning.</strong>{" "}
                      <Box component="code" sx={codeSx}>{"[[setning]]"}</Box> tas med som standard,
                      men kan krysses av (velges bort) i forhåndsvisningen før kopiering. Den kan
                      inneholde tokens og alternativ, f.eks.{" "}
                      <Box component="code" sx={codeSx}>{"[[Ta {{1 / 2}} FORMULERING daglig.]]"}</Box>.
                      Vil du gjøre ett enkelt token valgfritt:{" "}
                      <Box component="code" sx={codeSx}>{"[[FORMULERING]]"}</Box>. (Eldre{" "}
                      <Box component="code" sx={codeSx}>{"{{setning}}"}</Box> uten skråstrek virker
                      fortsatt, men bruk <Box component="code" sx={codeSx}>[[ ]]</Box> – den kan
                      nestes.)
                    </Box>

                    <Box>
                      <strong>Grammatikk.</strong>{" "}
                      <Box component="code" sx={codeSx}>DEN_DE</Box>,{" "}
                      <Box component="code" sx={codeSx}>VAREN(E)</Box> og{" "}
                      <Box component="code" sx={codeSx}>MEDISIN(ENE)</Box> bøyes automatisk etter
                      antall valgte preparater. <Box component="code" sx={codeSx}>PAKKE</Box> blir
                      «pakke»/«pakker» ut fra tallet foran, og{" "}
                      <Box component="code" sx={codeSx}>FORMULERING</Box> bøyes i entall/flertall
                      etter <Box component="code" sx={codeSx}>TALL</Box>/
                      <Box component="code" sx={codeSx}>DOSERING</Box> foran.
                    </Box>
                  </Box>
                </Box>

                <Popper
                  open={tokenPickerOpen}
                  anchorEl={tokenPickerAnchor}
                  placement="bottom-start"
                  disablePortal
                  sx={{ zIndex: 2000, width: 360, maxWidth: "90vw" }}
                >
                  <Paper
                    elevation={8}
                    sx={{ p: 1 }}
                    onMouseDown={(e) => {
                      // Prevent textarea from losing selection/caret on click inside popper
                      e.preventDefault();
                    }}
                  >
                    <TextField
                      id="token-picker-input"
                      size="small"
                      fullWidth
                      autoComplete="off"
                      placeholder="Søk etter innsettingsfelt..."
                      value={tokenQuery}
                      onChange={(e) => {
                        setTokenQuery(e.target.value);
                        setTokenActiveIndex(0);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") {
                          e.preventDefault();
                          closeTokenPicker();
                          return;
                        }
                        if (e.key === "ArrowDown") {
                          e.preventDefault();
                          setTokenActiveIndex((i) =>
                            Math.min(i + 1, Math.max(filteredTokenOptions.length - 1, 0))
                          );
                          return;
                        }
                        if (e.key === "ArrowUp") {
                          e.preventDefault();
                          setTokenActiveIndex((i) => Math.max(i - 1, 0));
                          return;
                        }
                        if (e.key === "Enter" || e.key === "Tab") {
                          e.preventDefault();
                          const choice = filteredTokenOptions[tokenActiveIndex];
                          if (choice) insertTokenAtCursor(choice.insert);
                          return;
                        }
                      }}
                    />

                    <List dense sx={{ maxHeight: 220, overflow: "auto", mt: 0.5 }}>
                      {filteredTokenOptions.length === 0 ? (
                        <ListItemText
                          primary="Ingen treff"
                          secondary="Prøv et annet søk"
                          sx={{ px: 1, py: 1 }}
                        />
                      ) : (
                        filteredTokenOptions.map((t, idx) => (
                          <ListItemButton
                            key={t.label}
                            selected={idx === tokenActiveIndex}
                            onClick={() => insertTokenAtCursor(t.insert)}
                            onMouseEnter={() => setTokenActiveIndex(idx)}
                          >
                            <ListItemText primary={t.label} secondary={t.help} />
                          </ListItemButton>
                        ))
                      )}
                    </List>
                  </Paper>
                </Popper>

                {belowContent}
              </Stack>

              {/* Fast handlingsrad: Lagre og Avbryt er alltid synlige, uansett hvor langt ned du er. */}
              <Box
                display="flex"
                gap={1}
                alignItems="center"
                className={styles.editorActions}
                sx={{
                  position: "sticky",
                  // .mainScroll har 24px bunnpolstring som sticky ellers stopper over.
                  bottom: "-24px",
                  zIndex: 3,
                  mx: "-24px",
                  mb: "-22px",
                  px: "24px",
                  py: 1.25,
                  pb: "22px",
                  bgcolor: "var(--std-card)",
                  borderTop: "1px solid var(--std-line)",
                  borderBottomLeftRadius: 16,
                  borderBottomRightRadius: 16,
                }}
              >
                <Typography variant="caption" color="text.secondary" sx={{ mr: "auto" }}>
                  Ctrl+Enter lagrer · Esc avbryter
                </Typography>
                <Button
                  variant="text"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCancelClick();
                  }}
                  disabled={saving}
                >
                  Avbryt
                </Button>
                <Button
                  variant="contained"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSaveClick();
                  }}
                  disabled={saving}
                >
                  {saving ? "Lagrer..." : "Lagre"}
                </Button>
              </Box>

              <Popover
                open={Boolean(specialAnchor)}
                anchorEl={specialAnchor}
                onClose={() => {
                  setSpecialAnchor(null);
                  requestAnimationFrame(() => contentInputRef.current?.focus());
                }}
                anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
                transformOrigin={{ vertical: "top", horizontal: "left" }}
                slotProps={{ paper: { sx: { p: 1.5, maxWidth: 420 } } }}
              >
                {[
                  ...(recentChars.length
                    ? [
                        {
                          title: "Sist brukt",
                          chars: recentChars.map((char) => ({
                            char,
                            name: SPECIAL_CHAR_GROUPS.flatMap((g) => g.chars).find((c) => c.char === char)?.name ?? char,
                          })),
                        },
                      ]
                    : []),
                  ...SPECIAL_CHAR_GROUPS,
                ].map((group) => (
                  <Box key={group.title} sx={{ mb: 1, "&:last-child": { mb: 0 } }}>
                    <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
                      {group.title}
                    </Typography>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5, mt: 0.4 }}>
                      {group.chars.map((c) => (
                        <Tooltip key={group.title + c.char} title={c.name} placement="top" disableInteractive>
                          <Button
                            size="small"
                            variant="outlined"
                            color="inherit"
                            aria-label={c.name}
                            onClick={() => insertSpecialChar(c.char)}
                            sx={{
                              minWidth: c.char === NBSP ? 0 : 34,
                              px: c.char === NBSP ? 1 : 0,
                              height: 32,
                              fontSize: c.char === NBSP ? "0.72rem" : "1rem",
                              textTransform: "none",
                              borderRadius: 1.5,
                            }}
                          >
                            {c.char === NBSP ? "Hardt mellomrom" : c.char}
                          </Button>
                        </Tooltip>
                      ))}
                    </Box>
                  </Box>
                ))}
              </Popover>

              <Menu
                open={Boolean(tokenMenu)}
                anchorEl={tokenMenu?.anchor ?? null}
                onClose={() => {
                  setTokenMenu(null);
                  requestAnimationFrame(() => contentInputRef.current?.focus());
                }}
                slotProps={{ paper: { sx: { maxHeight: 360, minWidth: 280 } } }}
              >
                {(tokenMenuGroups.find((g) => g.title === tokenMenu?.title)?.tokens ?? []).map((t) => (
                  <MenuItem key={t.label} dense onClick={() => insertTokenFromMenu(t.label, t.insert)}>
                    <ListItemText
                      primary={t.label}
                      secondary={t.help}
                      slotProps={{
                        primary: { sx: { fontWeight: 600, fontSize: "0.85rem" } },
                        secondary: { sx: { whiteSpace: "normal", fontSize: "0.75rem" } },
                      }}
                    />
                  </MenuItem>
                ))}
              </Menu>

              <Dialog open={saveWarnOpen} onClose={() => setSaveWarnOpen(false)}>
                <DialogTitle>Lagre likevel?</DialogTitle>
                <DialogContent>
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    Sjekken fant noe som kan være en feil:
                  </Typography>
                  <Box component="ul" sx={{ m: 0, pl: 2.5, fontSize: "0.9rem" }}>
                    {templateWarnings.map((w) => (
                      <li key={w.id}>{w.message}</li>
                    ))}
                  </Box>
                </DialogContent>
                <DialogActions>
                  <Button onClick={() => setSaveWarnOpen(false)}>Gå tilbake og rett</Button>
                  <Button
                    variant="contained"
                    onClick={() => {
                      setSaveWarnOpen(false);
                      onSave();
                    }}
                  >
                    Lagre likevel
                  </Button>
                </DialogActions>
              </Dialog>
            </>
          ) : (
            <>
              <Typography
                variant="body1"
                component="div"
                className={styles.body}
                // Manuell markering + Ctrl+C skal gi samme rene tekst som
                // Kopier-knappen – uten ✕-markører, med verdiene fra input-feltene
                // og uten linjeskift rundt token-boksene.
                onCopy={(e) => {
                  const root = e.currentTarget as HTMLElement;
                  const text = plainTextFromSelection(window.getSelection(), root);
                  if (text === null) return;
                  e.clipboardData.setData("text/plain", text);
                  e.preventDefault();
                }}
              >
                {previewNode}
              </Typography>
              {belowContent}
            </>
          )}
        </>
      )}
      </Paper>

      {selected && !isEditing && selected.updatedAt && (
        <Typography variant="caption" className={styles.metaText}>
          {`Sist oppdatert${selected.updatedByName ? ` av ${selected.updatedByName}` : ""}: ${selected.updatedAt.toLocaleDateString("nb-NO")}`}
        </Typography>
      )}
    </Box>
  );
}
