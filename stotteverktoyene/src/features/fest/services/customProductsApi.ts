// Varenumre som ikke finnes i PIM, FEST eller HV-regnearket, lagt inn av administratorer i appen.
// De ligger i Firestore (customProducts/{varenummer}) og slås sammen med katalogen i
// preparatsøket, med samme felter som HV-produktene.
import { collection, doc, getDocs, serverTimestamp, setDoc } from "firebase/firestore";
import { auth, db } from "../../../firebase/firebase";
import { DEV_ADMIN } from "../../../app/auth/useAuthUser";

const COL_NAME = "customProducts";

export type CustomProduct = {
  farmaloggNumber: string;
  /** Varenavn slik PIM skriver det: «Navn form styrke pakning». Pakningsstørrelsen står sist. */
  name: string;
  /** Lengre navn med form og styrke, f.eks. «Ventoline inh pulv, disp 0,2 mg/dose». Valgfritt. */
  nameFormStrength: string;
  atc: string;
  virkestoff: string;
  produsent: string;
  reseptgruppe: string;
};

export type NewCustomProduct = CustomProduct;

type Actor = { uid?: string | null; name?: string | null };

// Kun dev: uten innlogging (fake admin) finnes ingen skrivetilgang. Produkter lagres da bare i minnet.
const devStore: CustomProduct[] = [];
const isDevMock = () => DEV_ADMIN && !auth.currentUser;

const str = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

export const customProductsApi = {
  async fetchAll(): Promise<CustomProduct[]> {
    if (isDevMock()) return [...devStore];

    const snap = await getDocs(collection(db, COL_NAME));
    const out: CustomProduct[] = [];
    snap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const farmaloggNumber = str(data.farmaloggNumber) || d.id;
      const name = str(data.name);
      if (!farmaloggNumber || !name) return;
      out.push({
        farmaloggNumber,
        name,
        nameFormStrength: str(data.nameFormStrength),
        atc: str(data.atc),
        virkestoff: str(data.virkestoff),
        produsent: str(data.produsent),
        reseptgruppe: str(data.reseptgruppe),
      });
    });
    return out;
  },

  // Dokument-id = varenummeret. Reglene tillater bare opprettelse, så et varenummer som allerede
  // er lagt inn her kan ikke overskrives ved et uhell.
  async create(product: NewCustomProduct, actor?: Actor): Promise<void> {
    if (isDevMock()) {
      devStore.push({ ...product });
      return;
    }

    await setDoc(doc(db, COL_NAME, product.farmaloggNumber), {
      farmaloggNumber: product.farmaloggNumber,
      name: product.name,
      nameFormStrength: product.nameFormStrength,
      atc: product.atc,
      virkestoff: product.virkestoff,
      produsent: product.produsent,
      reseptgruppe: product.reseptgruppe,
      createdAt: serverTimestamp(),
      createdByUid: actor?.uid ?? null,
      createdByName: actor?.name ?? null,
    });
  },
};
