// Kobling mellom de to vinduene i delt visning. En side som vil sende brukeren videre til en annen
// side (for eksempel «Svar kunden» i Lagerbeholdning) kaller `useOpenBeside()` først: i delt visning
// åpnes siden i det andre vinduet, ellers får siden navigere som vanlig.

import { createContext, useContext } from "react";

/**
 * Åpner `path` (med valgfri data) i det andre vinduet. Returnerer false når siden ikke kunne åpnes der.
 * Er delt visning av, skjer det bare med `openIfClosed`, og da slås delt visning på først.
 */
export type OpenBeside = (path: string, state?: unknown, options?: { openIfClosed?: boolean }) => boolean;

type SplitBridge = {
  openBeside: OpenBeside;
  /** Kan `openBeside` med `openIfClosed` åpne en side i det andre vinduet akkurat nå? */
  canOpenBeside: boolean;
};

const SplitBridgeContext = createContext<SplitBridge>({ openBeside: () => false, canOpenBeside: false });

export const SplitBridgeProvider = SplitBridgeContext.Provider;

export function useOpenBeside(): OpenBeside {
  return useContext(SplitBridgeContext).openBeside;
}

export function useCanOpenBeside(): boolean {
  return useContext(SplitBridgeContext).canOpenBeside;
}

/** Navn på sidene, brukt i topplinjen til hvert vindu. */
const PAGE_TITLES: Record<string, string> = {
  "/": "Hjem",
  "/omeq": "OMEQ-beregning",
  "/lagerbeholdning": "Lagerbeholdning",
  "/standardtekster": "Standardtekster",
  "/interaksjoner": "Interaksjonssøk",
  "/produkt-og-rad": "Produkt og råd",
  "/anbrudd": "Innkjøp og anbrudd",
  "/tilbakemelding": "Notater",
  "/innspill": "Innspill",
  "/rekspert": "Rekspert",
  "/rekspert/tekststatistikk": "Tekststatistikk",
  "/rekspert/feedbacks": "Innspill",
  "/profil": "Profil",
  "/statistikk": "Statistikk",
  "/hva-er-nytt": "Hva er nytt",
};

/** Sidetittel for en adresse (med eller uten søkeparametere). */
export function pageTitleFor(path: string): string {
  const pathname = path.split(/[?#]/)[0] || "/";
  return PAGE_TITLES[pathname] ?? "Side";
}
