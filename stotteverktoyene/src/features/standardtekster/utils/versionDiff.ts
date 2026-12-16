// Enkel linjesammenligning for historikken: hvilke linjer i en eldre versjon finnes ikke i
// gjeldende tekst? Nok til å se hva som er endret uten å dra inn et diff-bibliotek.

export type VersionLine = { text: string; differs: boolean };

export function compareToCurrent(versionText: string, currentText: string): VersionLine[] {
  const norm = (line: string) => line.replace(/\s+/g, " ").trim();
  const current = new Set(currentText.split(/\r?\n/).map(norm));
  return versionText.split(/\r?\n/).map((text) => ({
    text,
    differs: norm(text) !== "" && !current.has(norm(text)),
  }));
}

/** Antall linjer i gjeldende tekst som ikke finnes i versjonen (altså lagt til siden). */
export function countAddedSince(versionText: string, currentText: string): number {
  const norm = (line: string) => line.replace(/\s+/g, " ").trim();
  const old = new Set(versionText.split(/\r?\n/).map(norm));
  return currentText.split(/\r?\n/).filter((l) => norm(l) !== "" && !old.has(norm(l))).length;
}
