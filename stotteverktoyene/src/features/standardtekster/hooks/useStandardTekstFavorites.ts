import { useEffect, useMemo, useState } from "react";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { db } from "../../../firebase/firebase";
import { useAuthUser } from "../../../app/auth/Auth";

export const storageKey = (base: string, uid?: string | null) =>
  uid ? `standardtekster:${uid}:${base}` : `standardtekster:${base}`;

function readFavoritesBackup(uid?: string | null) {
  try {
    const perUserRaw = localStorage.getItem(storageKey("favoritesBackup", uid));
    if (perUserRaw) {
      const parsed = JSON.parse(perUserRaw);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
    }

    const legacyRaw = localStorage.getItem("standardtekster:favorites");
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      if (Array.isArray(parsed)) return parsed.filter((x): x is string => typeof x === "string");
    }
  } catch {
    // ignore
  }

  return [];
}

function writeFavoritesBackup(favorites: string[], uid?: string | null) {
  try {
    localStorage.setItem(storageKey("favoritesBackup", uid), JSON.stringify(favorites));
    localStorage.setItem("standardtekster:favorites", JSON.stringify(favorites));
  } catch {
    // ignore
  }
}

/**
 * Favorittene deles av tekstlisten og oppfølgingspanelet, så de må eies ett sted.
 * Rekkefølgen i listen er brukerens egen.
 */
export function useStandardTekstFavorites() {
  const { user } = useAuthUser();
  const [favorites, setFavorites] = useState<string[]>([]);
  const [favoritesHydrated, setFavoritesHydrated] = useState(false);

  const favoritesDocRef = useMemo(() => {
    if (!user?.uid) return null;
    return doc(db, "users", user.uid, "preferences", "standardtekster");
  }, [user?.uid]);

  // Load favorites for this user (fallback to localStorage if not logged in)
  useEffect(() => {
    let cancelled = false;

    setFavoritesHydrated(false);

    const load = async () => {
      const backup = readFavoritesBackup(user?.uid);

      try {
        if (!favoritesDocRef) {
          if (!cancelled) setFavorites(backup);
          return;
        }

        const snap = await getDoc(favoritesDocRef);
        const data = snap.exists() ? (snap.data() as any) : null;
        const fav = Array.isArray(data?.favorites)
          ? data.favorites.filter((x: any) => typeof x === "string")
          : backup;
        writeFavoritesBackup(fav, user?.uid);
        if (!cancelled) setFavorites(fav);
      } catch {
        if (!cancelled) setFavorites(backup);
      } finally {
        if (!cancelled) {
          setFavoritesHydrated(true);
        }
      }
    };

    load();

    return () => {
      cancelled = true;
    };
  }, [favoritesDocRef]);

  // Persist favorites (Firestore per-user, localStorage fallback)
  useEffect(() => {
    // Do not write back until we've loaded existing favorites (prevents wiping on refresh)
    if (!favoritesHydrated) return;

    writeFavoritesBackup(favorites, user?.uid);

    if (!favoritesDocRef) {
      return;
    }

    setDoc(favoritesDocRef, { favorites }, { merge: true }).catch(() => {
      // ignore
    });
  }, [favorites, favoritesDocRef, favoritesHydrated, user?.uid]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const moveFavoriteTo = (
    draggedId: string,
    targetId: string,
    position: "before" | "after"
  ) => {
    setFavorites((prev) => {
      if (draggedId === targetId) return prev;

      const fromIndex = prev.indexOf(draggedId);
      const targetIndex = prev.indexOf(targetId);
      if (fromIndex === -1 || targetIndex === -1) return prev;

      const insertionBase = targetIndex - (fromIndex < targetIndex ? 1 : 0);
      const insertionIndex = position === "after" ? insertionBase + 1 : insertionBase;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);

      const clampedIndex = Math.max(0, Math.min(insertionIndex, next.length));
      next.splice(clampedIndex, 0, moved);
      return next;
    });
  };

  return { favorites, toggleFavorite, moveFavoriteTo };
}
