import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import {
  buildVirkestoffResolver,
  type FestMed,
  type VirkestoffMatch,
} from "../src/features/lagerbeholdning/lib/festVirkestoff";
import { navnLignerVirkestoff, varenavnSignatur } from "../src/features/lagerbeholdning/lib/calc";

// Bygger en liten oppslagsfil varenr → virkestoff/ATC/form+styrke for Lagerbeholdning.
//
// FEST (meds.json) har ikke varenummer, så koblingen mot PIM skjer via navn. Det gjorde
// at hele FEST (≈2,5 MB) måtte lastes i nettleseren hver gang. Her gjøres koblingen
// på forhånd, og appen laster bare denne filen (og FEST bare hvis et varenr mangler).
//
// 1. Samme oppslag som appen bruker (navn, form og styrke mot FEST).
// 2. Reserve for generika FEST ikke kjenner (f.eks. «Estradiol Hexal»): samme form og
//    styrke som et FEST-preparat, navnet starter som virkestoffet, og alle slike
//    FEST-treff har samme ATC. Er det tvil, tas preparatet ikke med.

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PIM_FILE = path.resolve(__dirname, "../public/data/pimProducts.json");
const FEST_FILE = path.resolve(__dirname, "../src/features/fest/meds.json");
const OUTPUT_FILE = path.resolve(__dirname, "../public/data/virkestoffIndex.json");

type PimRow = { farmaloggNumber?: string; nameFormStrength?: string };

const readJson = <T>(file: string): T | null => {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
};

function main() {
  const pim = readJson<PimRow[]>(PIM_FILE);
  const fest = readJson<FestMed[]>(FEST_FILE);
  if (!Array.isArray(pim) || !Array.isArray(fest) || pim.length === 0 || fest.length === 0) {
    if (fs.existsSync(OUTPUT_FILE)) {
      console.warn("[virkestoff:index] Kildefil mangler eller er tom. Beholder eksisterende indeks.");
      return;
    }
    console.warn("[virkestoff:index] Kildefil mangler. Lager tom indeks.");
    fs.writeFileSync(OUTPUT_FILE, JSON.stringify({ v: 1, atc: [], virkestoff: [], form: [], rows: {} }));
    return;
  }

  const resolver = buildVirkestoffResolver(fest);

  // FEST-preparater gruppert på «form|styrke» (signaturen uten ledende navneord).
  const etterFormStyrke = new Map<string, FestMed[]>();
  for (const med of fest) {
    if (!med.atc || !med.navnFormStyrke) continue;
    const sig = varenavnSignatur(med.navnFormStyrke);
    if (!sig) continue;
    const nokkel = sig.split("|").slice(1).join("|");
    const liste = etterFormStyrke.get(nokkel);
    if (liste) liste.push(med);
    else etterFormStyrke.set(nokkel, [med]);
  }

  const atc: string[] = [];
  const virkestoff: string[] = [];
  const form: string[] = [];
  const idx = (liste: string[], verdi: string): number => {
    const i = liste.indexOf(verdi);
    if (i >= 0) return i;
    liste.push(verdi);
    return liste.length - 1;
  };
  const rows: Record<string, [number, number, number]> = {};

  let eksakt = 0;
  let reserve = 0;
  for (const row of pim) {
    const vnr = (row.farmaloggNumber ?? "").replace(/\D/g, "");
    const navn = (row.nameFormStrength ?? "").trim();
    if (!vnr || !navn) continue;

    let treff: VirkestoffMatch | null = resolver(navn);
    if (treff) {
      eksakt++;
    } else {
      const sig = varenavnSignatur(navn);
      const kandidater = sig
        ? (etterFormStyrke.get(sig.split("|").slice(1).join("|")) ?? []).filter((c) =>
            navnLignerVirkestoff(navn, c.virkestoff ?? ""),
          )
        : [];
      const atcer = new Set(kandidater.map((c) => c.atc));
      if (kandidater.length > 0 && atcer.size === 1) {
        treff = resolver(kandidater[0].navnFormStyrke ?? "");
        if (treff) reserve++;
      }
    }
    if (!treff) continue;
    rows[vnr] = [idx(atc, treff.atc), idx(virkestoff, treff.virkestoff), idx(form, treff.formStyrke)];
  }

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
  fs.writeFileSync(OUTPUT_FILE, JSON.stringify({ v: 1, atc, virkestoff, form, rows }), "utf8");
  console.log(
    `[virkestoff:index] ${Object.keys(rows).length} varenr (${eksakt} mot FEST, ${reserve} via reserve) av ${pim.length} PIM-rader.`,
  );
}

main();
