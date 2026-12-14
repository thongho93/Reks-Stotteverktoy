import * as React from "react";
import { Box, Button, Tooltip } from "@mui/material";
import ThumbUpAltOutlinedIcon from "@mui/icons-material/ThumbUpAltOutlined";
import ThumbUpAltRoundedIcon from "@mui/icons-material/ThumbUpAltRounded";

import { feedbackApi } from "../services/feedbackApi";
import { isOpenStatus, voteCount, type Feedback } from "../types";
import { FEEDBACK_ACCENT, describeFeedbackError, useReadableColor } from "./feedbackUtils";

type Props = {
  item: Feedback;
  meUid: string | null;
  onError: (message: string) => void;
};

/**
 * «Gjelder meg også»: en bruker som har samme sak trykker her i stedet for å melde den inn
 * på nytt eller kommentere «samme her». Avsenderen og lukkede saker får bare se antallet.
 */
export default function FeedbackVote({ item, meUid, onError }: Props) {
  const readable = useReadableColor();
  const [pending, setPending] = React.useState(false);

  const count = voteCount(item);
  const isAuthor = meUid !== null && item.createdByUid === meUid;
  const voted = meUid !== null && item.voterUids.includes(meUid);
  const canVote = meUid !== null && !isAuthor && isOpenStatus(item.status);

  if (!canVote && count === 0) return null;

  if (!canVote) {
    return (
      <Box
        component="span"
        sx={{ display: "inline-flex", alignItems: "center", gap: 0.75, fontSize: 13, color: "text.secondary" }}
      >
        <ThumbUpAltOutlinedIcon sx={{ fontSize: 16 }} />
        {count === 1 ? "1 til har samme sak" : `${count} til har samme sak`}
      </Box>
    );
  }

  const toggle = async () => {
    if (!meUid || pending) return;
    setPending(true);
    try {
      await feedbackApi.toggleVote(item.id, meUid, !voted);
    } catch (err) {
      onError(`Kunne ikke registrere svaret${describeFeedbackError("stemme", err)}. Prøv igjen.`);
    } finally {
      setPending(false);
    }
  };

  return (
    <Tooltip
      describeChild
      placement="top"
      title={
        voted
          ? "Du har bekreftet at du har samme sak. Trykk for å angre."
          : "Har du samme sak? Trykk her i stedet for å melde den inn på nytt."
      }
    >
      <span>
        <Button
          size="small"
          variant={voted ? "contained" : "outlined"}
          disableElevation
          aria-pressed={voted}
          disabled={pending}
          onClick={() => void toggle()}
          startIcon={voted ? <ThumbUpAltRoundedIcon /> : <ThumbUpAltOutlinedIcon />}
          sx={{
            textTransform: "none",
            fontWeight: 600,
            whiteSpace: "nowrap",
            ...(voted
              ? { bgcolor: FEEDBACK_ACCENT, color: "#fff", "&:hover": { bgcolor: "#7A2FB0" } }
              : { color: readable(FEEDBACK_ACCENT), borderColor: "divider" }),
          }}
        >
          {count > 0 ? `Gjelder meg også · ${count}` : "Gjelder meg også"}
        </Button>
      </span>
    </Tooltip>
  );
}
