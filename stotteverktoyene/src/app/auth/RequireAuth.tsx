import React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { Box, CircularProgress } from "@mui/material";
import { useAuthUser } from "./useAuthUser";
import styles from "../../styles/standardTekstPage.module.css";

// Kun for lokal testing: VITE_SKIP_LOGIN=true i .env.local slipper deg forbi innloggingen.
// import.meta.env.DEV er false i produksjonsbygg, så flagget har ingen effekt der.
// Du er fortsatt ikke innlogget mot Firebase, så data bak firestore.rules lastes ikke.
const SKIP_LOGIN = import.meta.env.DEV && import.meta.env.VITE_SKIP_LOGIN === "true";

export function RequireAuth({ children }: { children: React.ReactElement }) {
  const { user, loading, isAdmin, isApproved } = useAuthUser();
  const location = useLocation();

  if (loading) {
    return (
      <Box className={styles.authLoadingWrap}>
        <CircularProgress />
      </Box>
    );
  }

  if (!user) {
    if (SKIP_LOGIN) return children;
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  // Approval gate: admins bypass
  if (!isAdmin && !isApproved) {
    return <Navigate to="/pending-approval" replace state={{ from: location.pathname }} />;
  }

  return children;
}