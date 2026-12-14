import * as React from "react";
import { Box, Tooltip } from "@mui/material";
import { alpha, keyframes } from "@mui/material/styles";
import FeedbackRoundedIcon from "@mui/icons-material/FeedbackRounded";
import { useLocation, useNavigate } from "react-router-dom";

import { useFeedbackUser } from "../hooks/useFeedbackUser";
import { useFeedbackUpdates, useOwnerFeedbackAlerts } from "../hooks/useFeedbackUpdates";
import { feedbackPageFromPath } from "../types";

export const FEEDBACK_ROUTE = "/innspill";
const OWNER_ROUTE = "/rekspert/feedbacks";

const ACCENT = "#B648E8";

// Pulserende ring rundt merket, så det ikke går upåaktet hen.
const pulse = keyframes`
  0% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0.65); }
  70% { box-shadow: 0 0 0 10px rgba(229, 57, 53, 0); }
  100% { box-shadow: 0 0 0 0 rgba(229, 57, 53, 0); }
`;

/**
 * Fane festet til høyre skjermkant som tar brukeren til innspillssiden.
 * Skjules på selve innspillssiden, der den ikke har noe å gjøre.
 */
export default function FeedbackLauncher() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isOwner } = useFeedbackUser();
  const onFeedbackPage = location.pathname === FEEDBACK_ROUTE;
  const pageParam = feedbackPageFromPath(location.pathname);
  const { unread: unreadRaw } = useFeedbackUpdates(user?.uid, !onFeedbackPage);
  // Nyeste oppdatering først, så du havner på det som skjedde sist.
  const unread = React.useMemo(
    () =>
      [...unreadRaw].sort(
        (a, b) => Math.max(b.updatedAtMs, b.lastCommentAtMs) - Math.max(a.updatedAtMs, a.lastCommentAtMs)
      ),
    [unreadRaw]
  );
  // Eier varsles også om nye innspill og kommentarer fra andre.
  const { unread: ownerUnread } = useOwnerFeedbackAlerts(user?.uid, isOwner && !onFeedbackPage);

  // Rekspert-siden bruker hele skjermen til regnearket, så fanen skjules der.
  if (onFeedbackPage || location.pathname === "/rekspert") return null;

  const unreadCount = unread.length + ownerUnread.length;
  const tooltip =
    ownerUnread.length > 0
      ? `${ownerUnread.length === 1 ? "1 nytt innspill eller kommentar" : `${ownerUnread.length} nye innspill eller kommentarer`}. Klikk for å se det.${unread.length > 0 ? ` I tillegg ${unread.length} nytt på dine egne.` : ""}`
      : unreadCount > 0
        ? `${unreadCount === 1 ? "Nytt" : `${unreadCount} nye`} på innspillene dine. Klikk for å se det.`
        : "Meld inn feil eller ønske";

  return (
    <Tooltip title={tooltip} placement="left">
      <Box
        component="button"
        type="button"
        aria-label={unreadCount > 0 ? `Gå til innspill, ${unreadCount} nye oppdateringer` : "Gå til innspill"}
        // Har du uleste oppdateringer, går du rett til det innspillet saken gjelder.
        onClick={() =>
          navigate(
            ownerUnread.length > 0
              ? `${OWNER_ROUTE}?innspill=${ownerUnread[0].id}`
              : unread.length > 0
                ? `${FEEDBACK_ROUTE}?innspill=${unread[0].id}`
                : // Uten noe nytt tar fanen med seg siden du kom fra, så skjemaet er forhåndsvalgt.
                  pageParam
                  ? `${FEEDBACK_ROUTE}?side=${encodeURIComponent(pageParam)}`
                  : FEEDBACK_ROUTE
          )
        }
        sx={{
          position: "fixed",
          right: 0,
          bottom: "48px",
          zIndex: (theme) => theme.zIndex.drawer + 2,
          display: "flex",
          alignItems: "center",
          gap: 0.75,
          px: 1,
          py: 1.75,
          border: "none",
          borderRadius: "8px 0 0 8px",
          cursor: "pointer",
          fontFamily: "inherit",
          fontSize: "0.82rem",
          fontWeight: 600,
          letterSpacing: "0.04em",
          color: "#fff",
          bgcolor: ACCENT,
          writingMode: "vertical-rl",
          boxShadow: (theme) => `0 2px 12px ${alpha(theme.palette.common.black, 0.28)}`,
          transition: "background-color 150ms ease, padding-right 150ms ease",
          "&:hover": { bgcolor: "#9A35C8", pr: 1.5 },
          "&:focus-visible": { outline: `2px solid ${ACCENT}`, outlineOffset: 2 },
        }}
      >
        <FeedbackRoundedIcon sx={{ fontSize: 18, transform: "rotate(90deg)" }} />
        {unreadCount > 0 ? (ownerUnread.length > 0 ? "Nytt" : "Nytt svar") : "Innspill"}
        {unreadCount > 0 && (
          <Box
            component="span"
            aria-hidden="true"
            sx={{
              position: "absolute",
              top: -7,
              left: -7,
              minWidth: 20,
              height: 20,
              px: 0.5,
              borderRadius: 10,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              writingMode: "horizontal-tb",
              fontSize: "0.72rem",
              fontWeight: 700,
              letterSpacing: 0,
              color: "#fff",
              bgcolor: "#E53935",
              border: "2px solid #fff",
              boxSizing: "border-box",
              animation: `${pulse} 1.6s ease-out infinite`,
            }}
          >
            {unreadCount}
          </Box>
        )}
      </Box>
    </Tooltip>
  );
}
