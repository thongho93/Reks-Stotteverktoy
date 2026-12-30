import { useEffect, useState } from "react";
import type { PreparatRow } from "../types";
import type { ClockDay } from "../components/ClockTokenInput";
import type { PromptTekst } from "./aiPrompt";

/** Alt som er fylt ut i en standardtekst, så den kan åpnes og endres igjen. */
export type Utfylling = {
  preparatRows: PreparatRow[];
  virkestoffByKey: Record<string, string>;
  formuleringByPreparatKey: Record<string, string>;
  formuleringByIndex: Record<number, string>;
  autoFormulering: Record<number, string>;
  tallByIndex: Record<number, string>;
  doseringByIndex: Record<number, string>;
  fritekstByIndex: Record<number, string>;
  altByIndex: Record<number, number | null>;
  optionalRemovedByIndex: Record<number, boolean>;
  clockTime: string;
  clockDay: ClockDay;
  datoInput: string;
};

/** En ferdig utfylt standardtekst som ligger i listen over tekster som skal kombineres. */
export type KombinertTekst = PromptTekst & {
  id: number;
  tekstId: string;
  tittel: string;
  /** Preparatnavnene slik de står i teksten. */
  preparater: string;
  utfylling: Utfylling;
};

// Listen huskes mens man er innom en annen side (f.eks. Lagerbeholdning for neste preparat). Den ligger
// bare i minnet og lagres aldri, så den er borte når appen lastes på nytt.
let sisteListe: KombinertTekst[] = [];

export function useKombinerteTekster() {
  const [kombinerte, setKombinerte] = useState<KombinertTekst[]>(() => sisteListe);
  useEffect(() => {
    sisteListe = kombinerte;
  }, [kombinerte]);
  return [kombinerte, setKombinerte] as const;
}

/** Hvilke nummer hver standardtekst har i listen, f.eks. «1» eller «1, 3» (tekst-id → nummer). */
export const nummerPerTekst = (kombinerte: KombinertTekst[]): Record<string, string> => {
  const ut: Record<string, string> = {};
  kombinerte.forEach((k, i) => {
    ut[k.tekstId] = ut[k.tekstId] ? `${ut[k.tekstId]}, ${i + 1}` : String(i + 1);
  });
  return ut;
};
