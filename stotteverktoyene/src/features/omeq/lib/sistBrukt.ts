// De siste preparatene du har valgt, så de kommer først i listen når preparatfeltet er tomt.
// Lagres bare på denne maskinen (localStorage) og inneholder kun preparatnavn fra produktkatalogen,
// aldri doser, vedtak eller andre opplysninger.

const NOKKEL = "omeq:sistBrukt";
const MAKS = 8;

export const hentSistBrukt = (): string[] => {
  try {
    const data = JSON.parse(localStorage.getItem(NOKKEL) ?? "[]");
    return Array.isArray(data) ? data.filter((x): x is string => typeof x === "string").slice(0, MAKS) : [];
  } catch {
    return [];
  }
};

export const lagreSistBrukt = (label: string) => {
  const ren = label.trim();
  if (!ren) return;
  try {
    const neste = [ren, ...hentSistBrukt().filter((x) => x !== ren)].slice(0, MAKS);
    localStorage.setItem(NOKKEL, JSON.stringify(neste));
  } catch {
    // ignore
  }
};
