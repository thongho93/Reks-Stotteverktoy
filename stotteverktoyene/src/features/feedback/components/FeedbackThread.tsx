import * as React from "react";
import {
  Alert,
  Box,
  Button,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from "@mui/material";
import SendRoundedIcon from "@mui/icons-material/SendRounded";

import { FEEDBACK_COMMENT_MAX_LENGTH, feedbackApi } from "../services/feedbackApi";
import {
  FEEDBACK_STATUSES,
  type Feedback,
  type FeedbackComment,
  type FeedbackStatus,
} from "../types";
import FeedbackMessageList from "./FeedbackMessageList";
import { PersonalDataWarning } from "./feedbackUi";
import { ReleasePicker } from "./ReleaseLink";
import { FEEDBACK_ACCENT, describeFeedbackError } from "./feedbackUtils";

type Me = { uid: string; name: string };

type Props = {
  item: Feedback;
  me: Me | null;
  /** Er innlogget bruker eier? */
  viewerIsOwner: boolean;
  /** Kan innlogget bruker skrive her (avsender eller eier)? */
  canComment: boolean;
  /** Meldinger fra andre nyere enn dette utheves som «Ny». */
  newSince: number | null;
  /** Kommentarene under innspillet (null mens de hentes). */
  comments: FeedbackComment[] | null;
  /** Feil ved henting av kommentarene. */
  commentsError: string | null;
};

/**
 * Samlet samtale under et innspill: eiers svar, statusendringer og kommentarer fra
 * avsenderen i én tråd – med fremdriftslinje øverst. Eier svarer og setter status i
 * samme felt.
 */
export default function FeedbackThread({
  item,
  me,
  viewerIsOwner,
  canComment,
  newSince,
  comments,
  commentsError,
}: Props) {
  const [sendError, setSendError] = React.useState<string | null>(null);
  const error = sendError ?? commentsError;
  const [draft, setDraft] = React.useState("");
  const [nextStatus, setNextStatus] = React.useState<FeedbackStatus>(item.status);
  const [sending, setSending] = React.useState(false);

  // Statusvalget følger innspillets status når den endres utenfra.
  React.useEffect(() => setNextStatus(item.status), [item.status]);

  const statusChanged = viewerIsOwner && nextStatus !== item.status;
  const canSend = Boolean(me) && !sending && (draft.trim().length > 0 || statusChanged);

  const send = async () => {
    if (!me || !canSend) return;
    setSending(true);
    setSendError(null);
    try {
      if (viewerIsOwner) {
        await feedbackApi.ownerReply(item.id, draft, statusChanged ? nextStatus : null, me);
      } else {
        await feedbackApi.addComment(item.id, draft, me, false);
      }
      setDraft("");
    } catch (err) {
      setSendError(`Kunne ikke sende${describeFeedbackError("send", err)}. Prøv igjen.`);
    } finally {
      setSending(false);
    }
  };

  return (
    <Stack spacing={2}>
      <Box
        component="section"
        aria-label="Samtale"
        sx={{ display: "flex", flexDirection: "column", gap: 1.75 }}
      >
        <Typography variant="subtitle2" color="text.secondary">
          Samtale
        </Typography>

        {error && (
          <Alert severity="error" sx={{ borderRadius: 2 }}>
            {error}
          </Alert>
        )}

        <FeedbackMessageList
          item={item}
          meUid={me?.uid ?? null}
          viewerIsOwner={viewerIsOwner}
          newSince={newSince}
          comments={comments}
          maxHeight={320}
          onError={setSendError}
        />

        {viewerIsOwner && item.status === "ferdig_behandlet" && (
          <ReleasePicker
            value={item.releaseId}
            onChange={(releaseId) =>
              feedbackApi
                .setRelease(item.id, releaseId)
                .catch((err) => setSendError(`Kunne ikke koble til endringen${describeFeedbackError("release", err)}. Prøv igjen.`))
            }
          />
        )}

        {canComment && (
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              gap: 1.25,
              border: 1,
              borderColor: "divider",
              borderRadius: 3,
              p: 1.5,
            }}
          >
            <TextField
              multiline
              minRows={2}
              maxRows={8}
              fullWidth
              variant="standard"
              placeholder={
                viewerIsOwner
                  ? "Skriv et svar til bruker … Brukeren får varsel."
                  : "Skriv en kommentar eller svar …"
              }
              value={draft}
              onChange={(e) => setDraft(e.target.value.slice(0, FEEDBACK_COMMENT_MAX_LENGTH))}
              // Enter sender, Shift+Enter gir ny linje (likt som i hurtigfeltet). Ctrl/Cmd+Enter sender også.
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
              inputProps={{ "aria-label": viewerIsOwner ? "Svar til bruker" : "Ny kommentar" }}
              InputProps={{ disableUnderline: true }}
            />
            <Typography variant="caption" color="text.secondary">
              Enter sender · Shift+Enter gir ny linje
            </Typography>
            <PersonalDataWarning text={draft} />
            <Stack direction="row" spacing={1.5} alignItems="center" justifyContent="space-between" flexWrap="wrap" useFlexGap>
              {viewerIsOwner ? (
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  <Typography variant="body2" color="text.secondary">
                    Sett status
                  </Typography>
                  <ToggleButtonGroup
                    size="small"
                    exclusive
                    value={nextStatus}
                    aria-label="Status"
                    onChange={(_, next: FeedbackStatus | null) => next && setNextStatus(next)}
                    sx={{ "& .MuiToggleButton-root": { textTransform: "none", px: 1.25, py: 0.5 } }}
                  >
                    {FEEDBACK_STATUSES.map((s) => (
                      <ToggleButton key={s.value} value={s.value}>
                        {s.label}
                      </ToggleButton>
                    ))}
                  </ToggleButtonGroup>
                </Stack>
              ) : (
                <span />
              )}
              <Button
                variant="contained"
                disableElevation
                disabled={!canSend}
                onClick={() => void send()}
                endIcon={<SendRoundedIcon />}
                sx={{ textTransform: "none", fontWeight: 600, bgcolor: FEEDBACK_ACCENT, "&:hover": { bgcolor: "#7A2FB0" } }}
              >
                {sending ? "Sender…" : viewerIsOwner ? "Send svar" : "Send"}
              </Button>
            </Stack>
          </Box>
        )}
      </Box>
    </Stack>
  );
}
