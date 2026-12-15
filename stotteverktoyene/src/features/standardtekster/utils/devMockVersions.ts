// Kun dev: oppdiktet historikk som vises når fake admin (VITE_DEV_ADMIN) er på og det ikke
// finnes noen Firebase-bruker. Ekte historikk kan ikke leses uten innlogging.
import type { StandardTekst, StandardTekstVersion } from "../types";

export function devMockVersions(current: StandardTekst): StandardTekstVersion[] {
  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;
  const lines = current.content.split("\n");
  const withoutLastParagraph = lines.slice(0, Math.max(1, Math.floor(lines.length * 0.7))).join("\n");
  const withTypo = current.content.replace(/\bog\b/, "og og").replace(/Vi\b/, "vi");

  return [
    {
      id: "dev-v1",
      title: current.title,
      category: current.category ?? "",
      content: withTypo,
      followUps: current.followUps ?? [],
      updatedAtMs: now - 3 * day,
      updatedByName: "Kari (mock)",
      savedAtMs: now - 2 * day,
    },
    {
      id: "dev-v2",
      title: `${current.title} (utkast)`,
      category: current.category ?? "",
      content: withoutLastParagraph,
      followUps: [],
      updatedAtMs: now - 20 * day,
      updatedByName: "Ola (mock)",
      savedAtMs: now - 3 * day,
    },
    {
      id: "dev-v3",
      title: current.title,
      category: "",
      content: "Hei! (mock: eldste versjon)\n\nDette er en eldre tekst som ble erstattet.",
      followUps: [],
      updatedAtMs: now - 90 * day,
      updatedByName: "Kari (mock)",
      savedAtMs: now - 20 * day,
    },
  ];
}
