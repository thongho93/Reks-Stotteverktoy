import type { StandardTekstProductLink } from "../types";

/** Et valgt preparat slik sidepanelet og kobler ser det. */
export type PickedProduct = {
  key: string;
  label: string | null;
};

export const normalizeProductLabel = (value: string): string =>
  value.toLowerCase().replace(/\s+/g, " ").trim();

/** Manuelt skrevne preparater har ingen stabil ident og kan ikke knyttes til en tekst. */
export const isLinkableProduct = (product: PickedProduct): boolean =>
  Boolean(product.key) && !product.key.startsWith("MANUAL:") && Boolean(product.label?.trim());

/**
 * En kobling treffer på varenummer, eller på navn og styrke. Navnet gjør at andre
 * pakninger og produsenter av samme preparat også treffer ("Levaxin 75 mcg").
 */
export const productMatchesLink = (
  link: StandardTekstProductLink,
  product: PickedProduct,
): boolean =>
  link.key === product.key ||
  (Boolean(product.label) &&
    normalizeProductLabel(link.label) === normalizeProductLabel(product.label ?? ""));

export const textHasLinkedProduct = (
  links: StandardTekstProductLink[] | undefined,
  products: PickedProduct[],
): boolean =>
  Boolean(links?.length) &&
  products.some((product) => links!.some((link) => productMatchesLink(link, product)));
