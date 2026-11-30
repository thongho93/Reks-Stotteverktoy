import type { StandardTekst } from "../types";

/** Kategorien som alltid står i oppfølgingspanelet, uansett hvilken tekst man er på. */
export const REPLY_CATEGORY = "Svar til kunden";

/** Svarene har sine favoritter i panelet; de andre tekstene i tekstlisten. */
export const isReplyText = (item: Pick<StandardTekst, "category">) =>
  (item.category ?? "").trim().toLowerCase() === REPLY_CATEGORY.toLowerCase();
