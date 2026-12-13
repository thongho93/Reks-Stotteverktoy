import * as React from "react";
import { Box, IconButton, Stack, Tooltip, Typography } from "@mui/material";
import { alpha } from "@mui/material/styles";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";

import { feedbackApi } from "../services/feedbackApi";
import {
  FEEDBACK_STATUS_COLOR,
  feedbackStatusLabel,
  type Feedback,
  type FeedbackComment,
} from "../types";
import { FEEDBACK_ACCENT, formatDateTime, useReadableColor } from "./feedbackUtils";

type Props = {
  item: Feedback;
  /** Innlogget bruker, brukes til å se hvilke meldinger som er dine. */
  meUid: string | null;
  viewerIsOwner: boolean;
  /** Meldinger fra andre nyere enn dette utheves som «Ny». */
  newSince: number | null;
  /** Kommentarene under innspillet (null mens de hentes). */
  comments: FeedbackComment[] | null;
  /** Maks høyde på meldingsboksen i px. Er innholdet høyere, scroller boksen. */
  maxHeight: number;
  /** Skjul alt når det ikke finnes meldinger (lukket kort), i stedet for «Ingen meldinger ennå». */
  hideWhenEmpty?: boolean;
  /** Vis overskriften «Samtale» med antall meldinger over boksen. */
  showTitle?: boolean;
  onError: (message: string) => void;
};

function Avatar({ name, owner }: { name: string; owner: boolean }) {
  return (
    <Box
      aria-hidden="true"
      sx={{
        flex: "none",
        width: 34,
        height: 34,
        borderRadius: "50%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 13,
        fontWeight: 700,
        color: owner ? "#fff" : "text.secondary",
        bgcolor: owner ? FEEDBACK_ACCENT : (theme) => alpha(theme.palette.text.primary, 0.1),
      }}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </Box>
  );
}

/**
 * Samtalen under et innspill: eiers svar, statusendringer og kommentarer. Boksen vokser med
 * innholdet opp til en maks høyde og scroller deretter, slik at alle meldingene er synlige
 * uten å åpne kortet. Den ruller til den nyeste meldingen når listen endres.
 */
export default function FeedbackMessageList({
  item,
  meUid,
  viewerIsOwner,
  newSince,
  comments,
  maxHeight,
  hideWhenEmpty = false,
  showTitle = false,
  onError,
}: Props) {
  const readable = useReadableColor();
  const scrollRef = React.useRef<HTMLDivElement | null>(null);

  const list = comments ?? [];
  const legacyReply = item.ownerReply.trim();
  const messageCount = list.filter((c) => c.kind !== "status").length + (legacyReply ? 1 : 0);
  const isEmpty = list.length === 0 && !legacyReply;
  const lastId = list[list.length - 1]?.id ?? "";

  // Ruller til bunnen (nyeste) når en melding kommer til, og når boksen vises første gang.
  React.useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [list.length, lastId, legacyReply]);

  const remove = async (comment: FeedbackComment) => {
    if (!window.confirm("Slette meldingen?")) return;
    try {
      await feedbackApi.removeComment(item.id, comment.id);
    } catch {
      onError("Kunne ikke slette meldingen.");
    }
  };

  if (comments === null) {
    return hideWhenEmpty ? null : (
      <Typography variant="body2" color="text.secondary">
        Henter samtalen …
      </Typography>
    );
  }

  if (isEmpty) {
    return hideWhenEmpty ? null : (
      <Typography variant="body2" color="text.secondary">
        Ingen meldinger ennå.
      </Typography>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
      {showTitle && (
        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600 }}>
          Samtale · {messageCount} {messageCount === 1 ? "melding" : "meldinger"}
        </Typography>
      )}

      <Box
        ref={scrollRef}
        role="log"
        aria-label="Meldinger"
        tabIndex={0}
        sx={{
          maxHeight,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
          gap: 1.5,
          p: 1.5,
          border: 1,
          borderColor: "divider",
          borderRadius: 3,
        }}
      >
        {/* Svar fra før samtalen fantes lå i feltet ownerReply. */}
        {legacyReply && (
          <Box sx={{ display: "flex", gap: 1.5 }}>
            <Avatar name="Eier" owner />
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                borderRadius: "4px 14px 14px 14px",
                px: 2,
                py: 1.5,
                border: 1,
                borderColor: alpha(FEEDBACK_ACCENT, 0.3),
                bgcolor: alpha(FEEDBACK_ACCENT, 0.08),
              }}
            >
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }}>
                  Eier
                </Typography>
                <Box
                  component="span"
                  sx={{ px: 1, borderRadius: 999, bgcolor: FEEDBACK_ACCENT, color: "#fff", fontSize: 11, fontWeight: 600 }}
                >
                  Eier
                </Box>
              </Stack>
              <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{item.ownerReply}</Typography>
            </Box>
          </Box>
        )}

        {list.map((comment) => {
          if (comment.kind === "status" && comment.status) {
            const color = FEEDBACK_STATUS_COLOR[comment.status];
            return (
              <Stack key={comment.id} direction="row" spacing={1.25} alignItems="center" sx={{ pl: 0.5 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color, flex: "none" }} />
                <Typography variant="body2" color="text.secondary">
                  <strong>Eier</strong> satte status til{" "}
                  <Box component="strong" sx={{ color: readable(color) }}>
                    {feedbackStatusLabel(comment.status)}
                  </Box>{" "}
                  · {formatDateTime(comment.createdAtMs)}
                </Typography>
              </Stack>
            );
          }

          const mine = comment.createdByUid === meUid;
          const isNew = !mine && newSince !== null && comment.createdAtMs > newSince;
          return (
            <Box key={comment.id} sx={{ display: "flex", gap: 1.5 }}>
              <Avatar name={comment.createdByName} owner={comment.isOwner} />
              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  borderRadius: "4px 14px 14px 14px",
                  px: 2,
                  py: 1.5,
                  ...(comment.isOwner
                    ? { border: 1, borderColor: alpha(FEEDBACK_ACCENT, 0.3), bgcolor: alpha(FEEDBACK_ACCENT, 0.08) }
                    : { bgcolor: (theme) => alpha(theme.palette.text.primary, 0.05) }),
                }}
              >
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 0.5 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {comment.createdByName || "Ukjent bruker"}
                  </Typography>
                  {comment.isOwner && (
                    <Box
                      component="span"
                      sx={{ px: 1, borderRadius: 999, bgcolor: FEEDBACK_ACCENT, color: "#fff", fontSize: 11, fontWeight: 600 }}
                    >
                      Eier
                    </Box>
                  )}
                  <Typography variant="caption" color="text.secondary" sx={{ flex: 1 }}>
                    {formatDateTime(comment.createdAtMs)}
                  </Typography>
                  {isNew && (
                    <Box
                      component="span"
                      sx={{
                        px: 1,
                        borderRadius: 999,
                        border: 1,
                        borderColor: alpha(FEEDBACK_ACCENT, 0.4),
                        color: readable(FEEDBACK_ACCENT),
                        fontSize: 11,
                        fontWeight: 600,
                      }}
                    >
                      Ny
                    </Box>
                  )}
                  {(mine || viewerIsOwner) && (
                    <Tooltip title="Slett melding">
                      <IconButton size="small" aria-label="Slett melding" onClick={() => void remove(comment)}>
                        <DeleteOutlineRoundedIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  )}
                </Stack>
                <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{comment.message}</Typography>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Box>
  );
}
