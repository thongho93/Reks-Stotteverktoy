// Kun dev: mock-data som vises når fake admin (VITE_DEV_ADMIN) er på og det ikke finnes
// noen Firebase-bruker. Ingenting her skrives til Firestore. Alt er oppdiktet.

export const DEV_MOCK_UID = "dev-admin";

export const DEV_MOCK_USER = {
  uid: DEV_MOCK_UID,
  email: "dev-admin@lokal",
  firstName: "Dev",
} as const;

export type DevMockUserRow = {
  uid: string;
  firstName: string;
  email: string;
  role: "Eier" | "Admin" | "Rekspert" | "Bruker";
  isRekspert: boolean;
  approved: boolean;
};

export const DEV_MOCK_USERS: DevMockUserRow[] = [
  { uid: DEV_MOCK_UID, firstName: "Dev", email: "dev-admin@lokal", role: "Eier", isRekspert: false, approved: true },
  { uid: "mock-admin-1", firstName: "Ingrid", email: "ingrid.test@example.no", role: "Admin", isRekspert: false, approved: true },
  { uid: "mock-admin-2", firstName: "Magnus", email: "magnus.test@example.no", role: "Admin", isRekspert: false, approved: true },
  { uid: "mock-rekspert-1", firstName: "Silje", email: "silje.test@example.no", role: "Rekspert", isRekspert: true, approved: true },
  { uid: "mock-rekspert-2", firstName: "Håkon", email: "hakon.test@example.no", role: "Rekspert", isRekspert: true, approved: true },
  { uid: "mock-user-1", firstName: "Nora", email: "nora.test@example.no", role: "Bruker", isRekspert: false, approved: true },
  { uid: "mock-user-2", firstName: "Even", email: "even.test@example.no", role: "Bruker", isRekspert: false, approved: true },
  { uid: "mock-user-3", firstName: "Camilla", email: "camilla.test@example.no", role: "Bruker", isRekspert: false, approved: true },
  { uid: "mock-user-4", firstName: "Jonas", email: "jonas.test@example.no", role: "Bruker", isRekspert: false, approved: true },
  { uid: "mock-pending-1", firstName: "Maria", email: "maria.test@example.no", role: "Bruker", isRekspert: false, approved: false },
  { uid: "mock-pending-2", firstName: "Anders", email: "anders.test@example.no", role: "Bruker", isRekspert: false, approved: false },
];
