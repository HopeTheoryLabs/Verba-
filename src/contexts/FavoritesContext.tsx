import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  isTurnFavorited,
  loadFavoritePhrases,
  removeFavoriteById,
  saveFavoritePhrases,
  toggleFavoritePhrase,
  type FavoriteCandidate,
  type FavoritePhrase,
} from '../utils/favorites';
import type { ConversationTurn } from '../utils/interpreterState';

interface FavoritesContextValue {
  favorites: FavoritePhrase[];
  isFavorited: (
    turn: Pick<ConversationTurn, 'sourceLang' | 'targetLang' | 'sourceText' | 'translatedText'>,
  ) => boolean;
  toggleFavorite: (candidate: FavoriteCandidate) => boolean;
  removeFavorite: (id: string) => void;
}

const FavoritesContext = createContext<FavoritesContextValue>({
  favorites: [],
  isFavorited: () => false,
  toggleFavorite: () => false,
  removeFavorite: () => undefined,
});

export function FavoritesProvider({ children }: { children: ReactNode }) {
  const [favorites, setFavorites] = useState<FavoritePhrase[]>(() => loadFavoritePhrases());

  useEffect(() => {
    saveFavoritePhrases(favorites);
  }, [favorites]);

  const isFavorited = useCallback(
    (turn: Pick<ConversationTurn, 'sourceLang' | 'targetLang' | 'sourceText' | 'translatedText'>) =>
      isTurnFavorited(favorites, turn),
    [favorites],
  );

  const toggleFavorite = useCallback((candidate: FavoriteCandidate) => {
    let added = false;
    setFavorites((prev) => {
      const result = toggleFavoritePhrase(prev, candidate);
      added = result.added;
      return result.next;
    });
    return added;
  }, []);

  const removeFavorite = useCallback((id: string) => {
    setFavorites((prev) => removeFavoriteById(prev, id));
  }, []);

  const value = useMemo<FavoritesContextValue>(
    () => ({ favorites, isFavorited, toggleFavorite, removeFavorite }),
    [favorites, isFavorited, toggleFavorite, removeFavorite],
  );

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

export function useFavorites(): FavoritesContextValue {
  return useContext(FavoritesContext);
}
