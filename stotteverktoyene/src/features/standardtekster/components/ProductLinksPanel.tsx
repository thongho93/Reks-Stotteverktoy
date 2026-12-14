import { useState } from "react";
import { Box, Button, Chip, Typography } from "@mui/material";
import LinkIcon from "@mui/icons-material/Link";
import type { StandardTekstProductLink } from "../types";
import {
  isLinkableProduct,
  productMatchesLink,
  type PickedProduct,
} from "../utils/productLinks";

type Props = {
  links: StandardTekstProductLink[];
  picked: PickedProduct[];
  onLink: (product: StandardTekstProductLink) => Promise<void> | void;
  onUnlink: (link: StandardTekstProductLink) => Promise<void> | void;
};

/**
 * Admin: knytter preparatene som er valgt øverst til denne teksten. Teksten anbefales da
 * øverst i listen til venstre når et av preparatene er valgt.
 */
export default function ProductLinksPanel({ links, picked, onLink, onUnlink }: Props) {
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const linkable = picked.filter(
    (product) => isLinkableProduct(product) && !links.some((link) => productMatchesLink(link, product)),
  );

  const run = async (key: string, action: () => Promise<void> | void) => {
    setBusyKey(key);
    try {
      await action();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <Box
      // Teksten over kopieres ved klikk. Dette panelet skal ikke utløse kopiering.
      onClick={(e) => e.stopPropagation()}
      sx={{
        mt: 2,
        pt: 1.5,
        borderTop: "1px solid",
        borderColor: "divider",
        display: "flex",
        flexDirection: "column",
        gap: 1,
      }}
    >
      <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
        Knyttet til preparat
      </Typography>

      {links.length > 0 ? (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
          {links.map((link) => (
            <Chip
              key={link.key}
              size="small"
              icon={<LinkIcon />}
              label={link.label}
              disabled={busyKey === link.key}
              onDelete={() => void run(link.key, () => onUnlink(link))}
              title={`Varenr/ident: ${link.key}`}
            />
          ))}
        </Box>
      ) : (
        <Typography variant="caption" color="text.secondary">
          Ingen preparater er knyttet til denne teksten ennå.
        </Typography>
      )}

      {linkable.length > 0 ? (
        <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
          {linkable.map((product) => (
            <Button
              key={product.key}
              size="small"
              variant="outlined"
              startIcon={<LinkIcon />}
              disabled={busyKey === product.key}
              onClick={() =>
                void run(product.key, () =>
                  onLink({ key: product.key, label: (product.label ?? "").trim() }),
                )
              }
              sx={{ textTransform: "none" }}
            >
              Knytt «{product.label}» til denne teksten
            </Button>
          ))}
        </Box>
      ) : (
        links.length === 0 && (
          <Typography variant="caption" color="text.secondary">
            Søk opp et preparat øverst for å knytte det hit. Teksten anbefales da øverst i listen
            når preparatet er valgt.
          </Typography>
        )
      )}
    </Box>
  );
}
