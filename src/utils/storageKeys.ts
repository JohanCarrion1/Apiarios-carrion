import { useAuth } from '../context/AuthContext';
import { useActiveApiary } from '../context/ActiveApiaryContext';
import { entityKey, loadData, saveData } from '../utils/storage';

export function useStorageKeys() {
  const { user } = useAuth();
  const { activeApiaryId } = useActiveApiary();

  const userId = user?.uid || null;

  const getUserKey = (key: string): string => {
    if (!userId) return entityKey(key);
    return entityKey(key, { userId });
  };

  const getApiaryKey = (key: string): string => {
    if (!userId) return entityKey(key);
    if (!activeApiaryId) return entityKey(key);
    return entityKey(key, { userId, apiaryId: activeApiaryId });
  };

  const hasActiveApiary = (): boolean => {
    return userId !== null && activeApiaryId !== null;
  };

  return {
    userId,
    activeApiaryId,
    getUserKey,
    getApiaryKey,
    hasActiveApiary,
  };
}

export const userStorage = {
  save: <T>(key: string, userId: string, data: T): void => {
    saveData(key, data, { userId, force: true });
  },

  load: <T>(key: string, userId: string, defaultValue: T): T => {
    return loadData(key, defaultValue, { userId });
  },

  remove: (key: string, userId: string): void => {
    localStorage.removeItem(entityKey(key, { userId }));
  },
};

export const apiaryStorage = {
  save: <T>(key: string, userId: string, apiaryId: string, data: T): void => {
    saveData(key, data, { userId, apiaryId, force: true });
  },

  load: <T>(key: string, userId: string, apiaryId: string, defaultValue: T): T => {
    return loadData(key, defaultValue, { userId, apiaryId });
  },

  remove: (key: string, userId: string, apiaryId: string): void => {
    localStorage.removeItem(entityKey(key, { userId, apiaryId }));
  },
};

