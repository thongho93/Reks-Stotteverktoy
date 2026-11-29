import { useState } from "react";
import { Box } from "@mui/material";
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
            if (e.key === "Enter" && matches[0]) {
              e.preventDefault();
              onOpen(matches[0].id);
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
        <ul className={`${styles.followList} ${styles.followScroll}`}>
          {matches.map((r) => renderItem(r.id, shortTitle(r.title), r.title))}
          {matches.length === 0 && (
            <li className={styles.followEmpty}>
              {needle ? "Ingen treff." : `Fant ingen tekster i «${REPLY_CATEGORY}».`}
            </li>
          )}
        </ul>
      </Box>
    </Box>
  );
}
