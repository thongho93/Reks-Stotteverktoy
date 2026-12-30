// Shared types for standardtekster

export type StandardTekstFollowUp = {
  id: string; // id til standardteksten som er oppfølging
  label: string; // vises i UI, f.eks. "Hvis kunden svarer ja"
};

// Preparat en tekst er knyttet til. «key» er varenummeret (eller FEST-id), «label» er navnet
// med styrke ("Fingolimod 0,5 mg") som også treffer andre pakninger av samme preparat.
export type StandardTekstProductLink = {
  key: string;
  label: string;
};

export type UpdateStandardTekstDto = {
  title?: string;
  category?: string;
  content?: string;
  followUps?: StandardTekstFollowUp[];
  isActive?: boolean;
  productLinks?: StandardTekstProductLink[];
};

// Én eldre versjon av en standardtekst (historikk). Skrives rett før en endring lagres.
export type StandardTekstVersion = {
  id: string;
  title: string;
  category: string;
  content: string;
  followUps: StandardTekstFollowUp[];
  // Når denne versjonen ble lagret som gjeldende tekst, og av hvem.
  updatedAtMs: number;
  updatedByName?: string;
  // Når den ble lagt i historikken (altså når den ble erstattet av en nyere).
  savedAtMs: number;
};

export type CreateStandardTekstDto = {
  title: string;
  category?: string;
  content: string;
  followUps?: StandardTekstFollowUp[];
};

export type StandardTekst = {
  id: string;
  title: string;
  category?: string;
  content: string;
  isActive?: boolean;
  followUps?: StandardTekstFollowUp[];
  productLinks?: StandardTekstProductLink[];
  createdByName?: string;
  updatedByName?: string;
  updatedAt?: Date | null;
};

export type PreparatRow = {
  id: number;
  // Teksten som settes inn i template (med eller uten produsent)
  picked: string | null;

  // Stabil ident (f.eks. varenummer) brukt til dedupe.
  // Gjør at to ulike produkter kan ha samme picked-tekst.
  pickedKey: string | null;

  // Grunndata som gjør at picked-tekst kan regenereres når toggles endres
  baseText: string | null;
  // Samme tekst som baseText, men med produsentnavnet fra preparatnavnet
  producerText: string | null;
  packSize: string | null;

  // true når teksten er skrevet rett i teksten uten at et varenummer er valgt.
  // Slike rader har ingen produktdata og regnes ikke som et valgt produkt.
  freeText?: boolean;

  // true for bleier, uridom, urinposer o.l. To eller flere slike får ett felles navn i teksten.
  inkontinensutstyr?: boolean;
  // Fellesnavnet når brukeren har rettet det rett i teksten.
  gruppenavn?: string | null;
};
