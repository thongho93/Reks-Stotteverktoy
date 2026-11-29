import { useState } from "react";
import { Box, IconButton } from "@mui/material";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import type { StandardTekst, StandardTekstFollowUp } from "../types";
import styles from "../../../styles/standardTekstPage.module.css";

/** Kategorien som alltid står i panelet, uansett hvilken tekst man er på. */
export const REPLY_CATEGORY = "Svar til kunden";

type Props = {
  /** Teksten man startet fra. Satt mens man går mellom oppfølgingstekstene. */
  origin: { title: string; followUps: StandardTekstFollowUp[] } | null;
  /** Oppfølgingene til teksten som vises nå. */
  followUps: StandardTekstFollowUp[];
  /** Aktive tekster i REPLY_CATEGORY. */
  replies: StandardTekst[];
  /** Samme favoritter som i tekstlisten, i brukerens rekkefølge. */
  favorites: string[];
  onToggleFavorite: (id: string) => void;
  selectedId: string | null;
  onOpen: (id: string) => void;
  onBack: () => void;
};

const byLabel = (a: StandardTekstFollowUp, b: StandardTekstFollowUp) =>
  a.label.localeCompare(b.label, "nb");

// Alle står under «Svar til kunden», så «Svar -» foran hver linje bare tar plass.
const shortTitle = (title: string) => {
  const rest = title.replace(/^\s*svar\s*[-–:]\s*/i, "").trim() || title;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
};

export default function FollowUpPanel({
  origin,
  followUps,
  replies,
  favorites,
  onToggleFavorite,
  selectedId,
  onOpen,
  onBack,
}: Props) {
  const [query, setQuery] = useState("");

  const fromOrigin = [...(origin?.followUps ?? [])].sort(byLabel);
  // Det som allerede står under utgangsteksten, listes ikke en gang til.
  const own = followUps
    .filter((f) => !fromOrigin.some((o) => o.id === f.id))
    .sort(byLabel);

  // Treff i tittelen først, deretter treff inne i teksten.
  const needle = query.trim().toLowerCase();
  const sorted = [...replies].sort((a, b) =>
    shortTitle(a.title).localeCompare(shortTitle(b.title), "nb"),
  );
  const titleHits = sorted.filter((r) => r.title.toLowerCase().includes(needle));
  const matches = needle
    ? [
        ...titleHits,
        ...sorted.filter((r) => !titleHits.includes(r) && r.content.toLowerCase().includes(needle)),
      ]
    : sorted;

  const favoriteMatches = matches
    .filter((r) => favorites.includes(r.id))
    .sort((a, b) => favorites.indexOf(a.id) - favorites.indexOf(b.id));
  const otherMatches = matches.filter((r) => !favorites.includes(r.id));
  const firstMatch = favoriteMatches[0] ?? otherMatches[0];

  const renderItem = (id: string, label: string, title?: string) => (
    <li key={id}>
      <button
        type="button"
        title={title}
        className={`${styles.followItem} ${id === selectedId ? styles.followItemCurrent : ""}`}
        aria-current={id === selectedId ? "true" : undefined}
        onClick={() => onOpen(id)}
      >
        {label}
      </button>
    </li>
  );

  const renderReply = (reply: StandardTekst) => {
    const label = shortTitle(reply.title);
    const isFavorite = favorites.includes(reply.id);
    const current = reply.id === selectedId;
    return (
      <li
        key={reply.id}
        className={`${styles.replyRow} ${current ? styles.followItemCurrent : ""}`}
      >
        <button
          type="button"
          title={reply.title}
          className={styles.followItem}
          aria-current={current ? "true" : undefined}
          onClick={() => onOpen(reply.id)}
        >
          {label}
        </button>
        <IconButton
          size="small"
          className={isFavorite ? undefined : styles.replyStarIdle}
          aria-label={isFavorite ? `Fjern ${label} fra favoritter` : `Legg ${label} til favoritter`}
          aria-pressed={isFavorite}
          onClick={() => onToggleFavorite(reply.id)}
          sx={{ flexShrink: 0 }}
        >
          {isFavorite ? (
            <StarIcon sx={{ fontSize: 17 }} color="warning" />
          ) : (
            <StarBorderIcon sx={{ fontSize: 17 }} />
          )}
        </IconButton>
      </li>
    );
  };

  const hasContext = Boolean(origin) || own.length > 0;

  return (
    <Box component="aside" aria-label="Oppfølging" className={styles.followPanel}>
      {hasContext && (
        <Box component="section" className={styles.followContext}>
          <h2 className={styles.followHeading}>Oppfølging</h2>

          {origin && (
            <>
              <button type="button" className={styles.followBack} onClick={onBack}>
                <span aria-hidden>←</span>
                <span>
                  <span className={styles.followBackHint}>Tilbake til</span>
                  {origin.title}
                </span>
              </button>
              <ul className={styles.followList}>
                {fromOrigin.map((f) => renderItem(f.id, f.label))}
              </ul>
            </>
          )}

          {own.length > 0 && (
            <>
              {origin && <h3 className={styles.followSubheading}>Videre herfra</h3>}
              <ul className={styles.followList}>{own.map((f) => renderItem(f.id, f.label))}</ul>
            </>
          )}
        </Box>
      )}

      <Box component="section" className={styles.followReplies}>
        <h2 className={styles.followHeading}>{REPLY_CATEGORY}</h2>
        <input
          type="text"
          className={styles.followSearch}
          aria-label={`Søk i ${REPLY_CATEGORY}`}
          placeholder="Søk i svar…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && firstMatch) {
              e.preventDefault();
              onOpen(firstMatch.id);
              setQuery("");
              return;
            }
            // Første Escape tømmer søket; hurtigtasten for å tømme feltene venter.
            if (e.key === "Escape" && query) {
              e.preventDefault();
              e.stopPropagation();
              setQuery("");
            }
          }}
        />
        <Box className={styles.followScroll}>
          {favoriteMatches.length > 0 && (
            <Box className={styles.replyFavorites}>
              <h3 className={styles.followHeading}>Favoritter</h3>
              <ul className={styles.followList}>{favoriteMatches.map(renderReply)}</ul>
            </Box>
          )}
          <ul className={styles.followList}>{otherMatches.map(renderReply)}</ul>
          {matches.length === 0 && (
            <p className={styles.followEmpty}>
              {needle ? "Ingen treff." : `Fant ingen tekster i «${REPLY_CATEGORY}».`}
            </p>
          )}
        </Box>
      </Box>
    </Box>
  );
}
