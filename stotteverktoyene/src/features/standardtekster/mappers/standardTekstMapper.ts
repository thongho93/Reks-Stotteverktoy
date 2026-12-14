import type { StandardTekst, StandardTekstProductLink } from "../types";
import { toDateMaybe } from "../utils/date";
import { pickFirstNonEmptyString } from "../utils/strings";

function mapProductLinks(raw: unknown): StandardTekstProductLink[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const links = raw
    .map((item) => {
      const key = typeof item?.key === "string" ? item.key.trim() : "";
      const label = typeof item?.label === "string" ? item.label.trim() : "";
      return key && label ? { key, label } : null;
    })
    .filter((link): link is StandardTekstProductLink => link !== null);
  return links.length ? links : undefined;
}

export function mapDocToStandardTekst(id: string, data: Record<string, unknown>): StandardTekst {
  // Du kan endre feltnavnene her hvis databasen din bruker andre navn
  const title =
    pickFirstNonEmptyString(data["title"], data["Title"], data["tittel"]) ?? "Uten tittel";

  const category = pickFirstNonEmptyString(data["category"], data["kategori"]) ?? "";

  const content =
    pickFirstNonEmptyString(data["content"], data["Body"], data["tekst"], data["body"]) ?? "";

  const updatedAt = toDateMaybe(data["updatedAt"] ?? data["updated_at"] ?? data["sistOppdatert"]);
  const createdByName =
    pickFirstNonEmptyString(
      data["createdByName"],
      data["created_by_name"],
      data["createdByDisplayName"],
      data["createdBy"],
    ) ?? undefined;
  const updatedByName =
    pickFirstNonEmptyString(
      data["updatedByName"],
      data["updated_by_name"],
      data["updatedByDisplayName"],
      data["updatedBy"],
    ) ?? undefined;

  const followUpsRaw = data["followUps"] ?? data["follow_ups"];
  const followUps = Array.isArray(followUpsRaw) ? (followUpsRaw as unknown[]) : undefined;
  const explicitIsActive = data["isActive"];
  const explicitIsInactive = data["isInactive"] ?? data["deactivated"];
  const isActive =
    typeof explicitIsActive === "boolean"
      ? explicitIsActive
      : typeof explicitIsInactive === "boolean"
        ? !explicitIsInactive
        : true;

  return {
    id,
    title,
    category: category || undefined,
    content,
    isActive,
    followUps: followUps as any,
    productLinks: mapProductLinks(data["productLinks"]),
    createdByName,
    updatedByName,
    updatedAt,
  };
}
