import { Box, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";

import {
  FEEDBACK_STATUS_COLOR,
  type Feedback,
  type FeedbackComment,
  type FeedbackStatus,
} from "../types";
import { FEEDBACK_ACCENT, formatDate, useReadableColor } from "./feedbackUtils";

/** Hvilket av de tre stegene en status hører til: sendt (0), behandles/planlagt (1), avgjort (2). */
const STEP_OF: Record<FeedbackStatus, 0 | 1 | 2> = {
  ikke_behandlet: 0,
  under_behandling: 1,
  planlagt: 1,
  ferdig_behandlet: 2,
  avvist: 2,
};

/** Statusene som regnes som å ha nådd steg 1 og 2, brukt til å finne datoen steget ble nådd. */
const STATUSES_AT_STEP: FeedbackStatus[][] = [[], ["under_behandling", "planlagt"], ["ferdig_behandlet", "avvist"]];

/** Tre steg: sendt, behandles (eller planlagt), avgjort (løst eller avvist), med dato for hvert. */
export default function FeedbackProgress({
  item,
  comments,
}: {
  item: Feedback;
  comments: FeedbackComment[];
}) {
  const readable = useReadableColor();
  const currentIndex = STEP_OF[item.status];

  const labels = [
    "Sendt inn",
    item.status === "planlagt" ? "Planlagt" : "Behandles",
    item.status === "avvist" ? "Avvist" : "Løst",
  ];
  const colors = [
    FEEDBACK_ACCENT,
    FEEDBACK_STATUS_COLOR[item.status === "planlagt" ? "planlagt" : "under_behandling"],
    FEEDBACK_STATUS_COLOR[item.status === "avvist" ? "avvist" : "ferdig_behandlet"],
  ];

  const reachedAt = (index: number): number | null => {
    const events = comments.filter(
      (c) => c.kind === "status" && c.status !== null && STATUSES_AT_STEP[index].includes(c.status)
    );
    if (events.length > 0) return events[events.length - 1].createdAtMs;
    // Uten hendelse (eldre innspill): dagens steg får siste oppdatering som dato.
    return index === currentIndex && index > 0 ? item.updatedAtMs : null;
  };

  return (
    <Box
      component="ol"
      aria-label="Fremdrift"
      sx={{
        listStyle: "none",
        m: 0,
        p: 0,
        px: 1.5,
        py: 1,
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        gap: 1.25,
        borderRadius: 2.5,
        bgcolor: (theme) => alpha(theme.palette.text.primary, 0.05),
      }}
    >
      {labels.map((label, index) => {
        const reached = index <= currentIndex;
        const color = colors[index];
        const at = index === 0 ? item.createdAtMs : reachedAt(index);

        return (
          <Box component="li" key={index} sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            <Box
              sx={{
                height: 6,
                borderRadius: 3,
                bgcolor: reached ? color : (theme) => alpha(theme.palette.text.primary, 0.14),
              }}
            />
            <Typography
              variant="caption"
              sx={{
                fontSize: 12,
                lineHeight: 1.2,
                fontWeight: reached ? 600 : 400,
                color: reached ? "text.primary" : "text.secondary",
              }}
            >
              {label}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11, lineHeight: 1.2, fontVariantNumeric: "tabular-nums" }}>
              {reached && at ? formatDate(at) : "–"}
              {reached && index === currentIndex && index > 0 ? (
                <Box component="span" sx={{ color: readable(color), fontWeight: 600 }}>
                  {" "}
                  · nå
                </Box>
              ) : null}
            </Typography>
          </Box>
        );
      })}
    </Box>
  );
}
