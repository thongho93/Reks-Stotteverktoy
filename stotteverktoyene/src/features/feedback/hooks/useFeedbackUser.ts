import { DEV_MOCK_USER } from "../../../app/auth/devMockData";
import { DEV_ADMIN, useAuthUser } from "../../../app/auth/useAuthUser";

export type FeedbackUser = {
  uid: string;
  displayName: string | null;
  email: string | null;
};

// Kun dev: identitet for fake admin, slik at innspillssidene har en avsender å handle som.
// Konstant utenfor hooken, så referansen er stabil mellom renderinger.
const DEV_FEEDBACK_USER: FeedbackUser = {
  uid: DEV_MOCK_USER.uid,
  displayName: DEV_MOCK_USER.firstName,
  email: DEV_MOCK_USER.email,
};

/**
 * Brukeren innspillssidene handler som. Er du innlogget, er det Firebase-brukeren. Uten
 * innlogging i dev med fake admin (VITE_DEV_ADMIN) er det den oppdiktede dev-eieren, som
 * leser og skriver mot minnelageret i devMockFeedback i stedet for Firestore.
 */
export function useFeedbackUser(): {
  user: FeedbackUser | null;
  firstName: string | null;
  isOwner: boolean;
} {
  const { user, firstName, isOwner } = useAuthUser();
  if (!user && DEV_ADMIN) {
    return { user: DEV_FEEDBACK_USER, firstName: DEV_MOCK_USER.firstName, isOwner };
  }
  return { user, firstName, isOwner };
}
