// Kun dev: oppdiktede notater som vises når fake admin (VITE_DEV_ADMIN) er på og det ikke
// finnes noen Firebase-bruker. Ingenting her skrives til Firestore. Alt er oppdiktet.

import type { Note } from "./types";

const HOUR = 3_600_000;
const DAY = 86_400_000;

/** Bygger notatene relativt til nå, så datoer og påminnelser alltid ser ferske ut. */
export function buildMockNotes(now: number = Date.now()): { notes: Note[]; trash: Note[] } {
  const base = {
    mode: "text" as const,
    checklistItems: [],
    color: null,
    tags: [] as string[],
    isFavorite: false,
    reminderAtMs: null,
    deleteOn: null,
    deletedAtMs: null,
  };

  const notes: Note[] = [
    {
      ...base,
      id: "mock-note-1",
      title: "Rutine ved reseptfritt-henvendelser",
      content:
        "<p>Spør alltid om:</p><ul><li>Hvem skal bruke legemidlet</li><li>Andre legemidler og kosttilskudd</li><li>Graviditet eller amming</li></ul><p>Henvis til lege hvis symptomene har vart over en uke.</p>",
      color: "#E3F2FD",
      tags: ["rutine", "veiledning"],
      isFavorite: true,
      updatedAtMs: now - 2 * HOUR,
    },
    {
      ...base,
      id: "mock-note-2",
      mode: "checklist",
      title: "Før stenging",
      content: "- [x] Telle kassa\n- [x] Sjekke kjøleskapstemperatur\n- [ ] Ta ut retur til grossist\n- [ ] Slå av lyset i ekspedisjonen",
      checklistItems: [
        { id: "mock-c-1", text: "Telle kassa", done: true },
        { id: "mock-c-2", text: "Sjekke kjøleskapstemperatur", done: true },
        { id: "mock-c-3", text: "Ta ut retur til grossist", done: false },
        { id: "mock-c-4", text: "Slå av lyset i ekspedisjonen", done: false },
      ],
      color: "#E8F5E9",
      tags: ["daglig"],
      updatedAtMs: now - 5 * HOUR,
    },
    {
      ...base,
      id: "mock-note-3",
      title: "Bestilling av Eksempelmiddel",
      content: "<p>Mangler på lager hos grossist til uke 3. Tilby alternativ med samme virkestoff og styrke, og noter navn på kunder som venter.</p>",
      color: "#FFF8E1",
      tags: ["anbrudd", "bestilling"],
      reminderAtMs: now + 26 * HOUR,
      updatedAtMs: now - 1 * DAY,
    },
    {
      ...base,
      id: "mock-note-4",
      title: "Møte i morgen",
      content: "<p>Gjennomgang av ny kampanje og vaktplan for desember. Ta med forslag til hylleplassering.</p>",
      color: "#F3E5F5",
      tags: ["møte"],
      reminderAtMs: now + 20 * HOUR,
      updatedAtMs: now - 1 * DAY - 3 * HOUR,
    },
    {
      ...base,
      id: "mock-note-5",
      title: "Tips til kundesamtalen",
      content:
        "<p><strong>Husk:</strong> bruk enkle ord, og la kunden gjenta hvordan legemidlet skal tas. Tilby skriftlig info ved flere doser per dag.</p>",
      color: "#FCE4EC",
      tags: ["veiledning"],
      isFavorite: true,
      updatedAtMs: now - 3 * DAY,
    },
    {
      ...base,
      id: "mock-note-6",
      mode: "checklist",
      title: "Julekampanje",
      content: "- [ ] Bestille gaveesker\n- [ ] Sette opp skilt ved kassa\n- [ ] Oppdatere pris på hyllekantene",
      checklistItems: [
        { id: "mock-c-5", text: "Bestille gaveesker", done: false },
        { id: "mock-c-6", text: "Sette opp skilt ved kassa", done: false },
        { id: "mock-c-7", text: "Oppdatere pris på hyllekantene", done: false },
      ],
      color: "#FFF3E0",
      tags: ["kampanje"],
      deleteOn: formatDate(now + 30 * DAY),
      updatedAtMs: now - 4 * DAY,
    },
    {
      ...base,
      id: "mock-note-7",
      title: "Telefonnummer",
      content: "<p>Grossist, kundeservice: 00 00 00 00<br>Vaktsjef: 11 11 11 11<br>Teknisk support kassesystem: 22 22 22 22</p>",
      tags: ["nyttig"],
      updatedAtMs: now - 6 * DAY,
    },
    {
      ...base,
      id: "mock-note-8",
      title: "Idé: bedre skilting",
      content: "<p>Flytte skiltet for reseptutlevering nærmere inngangen. Prøve QR-kode for bestilling av reseptfornyelse.</p>",
      color: "#E0F2F1",
      tags: ["idé"],
      updatedAtMs: now - 9 * DAY,
    },
    {
      ...base,
      id: "mock-note-9",
      title: "Uten farge og tagger",
      content: "<p>Et helt vanlig notat uten farge, tagger eller påminnelse.</p>",
      updatedAtMs: now - 12 * DAY,
    },
  ];

  const trash: Note[] = [
    {
      ...base,
      id: "mock-trash-1",
      title: "Gammel vaktplan",
      content: "<p>Vaktplan for forrige måned. Ikke lenger i bruk.</p>",
      tags: ["vakt"],
      updatedAtMs: now - 8 * DAY,
      deletedAtMs: now - 2 * DAY,
    },
    {
      ...base,
      id: "mock-trash-2",
      title: "Handleliste",
      content: "<p>Kaffe, melk og kjeks til pauserommet.</p>",
      updatedAtMs: now - 14 * DAY,
      deletedAtMs: now - 10 * DAY,
    },
  ];

  return { notes, trash };
}

function formatDate(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
