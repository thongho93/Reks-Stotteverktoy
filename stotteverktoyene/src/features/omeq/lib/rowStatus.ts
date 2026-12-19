// Felles regel for hva en rad bidrar med i total OMEQ, og hvorfor en rad eventuelt ikke er med.
// Brukes av siden til summen og til varselet «x av y preparater er med».

import { calculateOMEQ } from "./calc";
import { isDropForm, isParenteralForm, parseDoseInput } from "./doseUnit";
import { parseMedicationInput, type ProductIndexItem } from "./parseMedicationInput";

export interface RadInput {
  medicationText: string;
  doseText: string;
  confirmedHighDose?: boolean;
}

export type RadStatus =
  | { kind: "tom" }
  | { kind: "med"; omeq: number }
  | { kind: "utenfor"; arsak: string };

// Antall enheter per døgn over dette krever bekreftelse (gjelder ikke injeksjon, infusjon og dråper).
export const MAKS_ENHETER_PER_DOGN = 20;

const ARSAK_FRA_KALKULATOR: Record<string, string> = {
  "missing-strength": "mangler styrke",
  "missing-input": "mangler døgndose",
  "no-route": "fant ikke administrasjonsvei",
  "no-omeq-factor": "fant ikke OMEQ-faktor",
};

export const radStatus = (rad: RadInput, productIndex: ProductIndexItem[]): RadStatus => {
  if (!rad.medicationText.trim()) return { kind: "tom" };

  const parsed = parseMedicationInput(rad.medicationText, productIndex);
  if (!parsed.product) return { kind: "utenfor", arsak: "ikke gjenkjent" };

  const form = parsed.product.form;
  const erPlaster = form?.toLowerCase() === "depotplaster";

  let dailyDose: number | null = null;
  if (!erPlaster) {
    // Tall («8»), produkt («2x4») eller skjema («1-0-1»)
    dailyDose = parseDoseInput(rad.doseText);
    if (dailyDose == null) return { kind: "utenfor", arsak: "mangler døgndose" };

    // Høye tall kan være mg i stedet for antall enheter og må bekreftes først.
    if (
      dailyDose > MAKS_ENHETER_PER_DOGN &&
      !rad.confirmedHighDose &&
      !isParenteralForm(form) &&
      !isDropForm(form)
    ) {
      return { kind: "utenfor", arsak: "høy døgndose er ikke bekreftet" };
    }
  }

  const result = calculateOMEQ({
    product: parsed.product,
    dailyDose,
    strength: parsed.strength ?? null,
  });

  if (typeof result.omeq === "number") return { kind: "med", omeq: result.omeq };

  const arsak = result.reason.startsWith("unsupported")
    ? "ikke støttet i beregningen ennå"
    : (ARSAK_FRA_KALKULATOR[result.reason] ?? "kunne ikke regnes");
  return { kind: "utenfor", arsak };
};
