"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

const STORAGE_KEY = "kanhaiya_loved_products";

interface LovedProductsContextValue {
  lovedIds: string[];
  hydrated: boolean;
  isLoved: (productId: string) => boolean;
  toggleLove: (productId: string) => boolean;
  addLovedBatch: (productIds: string[]) => number;
  removeLoved: (productId: string) => void;
  pruneInvalidLovedIds: (validActiveIds: Set<string>) => void;
}

const LovedProductsContext = createContext<LovedProductsContextValue | null>(null);

export function parseStoredLovedIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const clean: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string") {
        const trimmed = item.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          clean.push(trimmed);
        }
      }
    }
    return clean;
  } catch {
    return [];
  }
}

function writeStoredIds(ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota or private-browsing errors safely
  }
}

export function LovedProductsProvider({ children }: { children: React.ReactNode }) {
  const [lovedIds, setLovedIds] = useState<string[]>([]);
  const lovedIdsRef = useRef<string[]>([]);
  const [hydrated, setHydrated] = useState(false);

  // Hydrate once on client mount to guarantee SSR consistency
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const initial = parseStoredLovedIds(window.localStorage.getItem(STORAGE_KEY));
      lovedIdsRef.current = initial;
      setLovedIds(initial);
    } catch {
      lovedIdsRef.current = [];
      setLovedIds([]);
    }
    setHydrated(true);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) {
        const synced = parseStoredLovedIds(event.newValue);
        lovedIdsRef.current = synced;
        setLovedIds(synced);
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const isLoved = useCallback(
    (productId: string): boolean => {
      if (!productId) return false;
      return lovedIds.includes(productId);
    },
    [lovedIds]
  );

  const toggleLove = useCallback((productId: string): boolean => {
    const cleanId = (productId || "").trim();
    if (!cleanId) return false;

    const prev = lovedIdsRef.current;
    const exists = prev.includes(cleanId);
    const next = exists
      ? prev.filter((id) => id !== cleanId)
      : [cleanId, ...prev.filter((id) => id !== cleanId)];
    const nextActive = !exists;

    lovedIdsRef.current = next;
    writeStoredIds(next);
    setLovedIds(next);
    return nextActive;
  }, []);

  const addLovedBatch = useCallback((productIds: string[]): number => {
    const cleanIncoming = productIds
      .map((id) => (id || "").trim())
      .filter((id) => id.length > 0);
    if (cleanIncoming.length === 0) return 0;

    const prev = lovedIdsRef.current;
    const prevSet = new Set(prev);
    const newlyAdded: string[] = [];
    for (const id of cleanIncoming) {
      if (!prevSet.has(id)) {
        prevSet.add(id);
        newlyAdded.push(id);
      }
    }

    if (newlyAdded.length === 0) return 0;

    const next = [...newlyAdded, ...prev];
    lovedIdsRef.current = next;
    writeStoredIds(next);
    setLovedIds(next);
    return newlyAdded.length;
  }, []);

  const removeLoved = useCallback((productId: string) => {
    const cleanId = (productId || "").trim();
    if (!cleanId) return;
    const prev = lovedIdsRef.current;
    if (!prev.includes(cleanId)) return;
    const next = prev.filter((id) => id !== cleanId);
    lovedIdsRef.current = next;
    writeStoredIds(next);
    setLovedIds(next);
  }, []);

  const pruneInvalidLovedIds = useCallback((validActiveIds: Set<string>) => {
    if (!validActiveIds || validActiveIds.size === 0) return;
    const prev = lovedIdsRef.current;
    if (prev.length === 0) return;
    const filtered = prev.filter((id) => validActiveIds.has(id));
    if (filtered.length === prev.length) return;
    lovedIdsRef.current = filtered;
    writeStoredIds(filtered);
    setLovedIds(filtered);
  }, []);

  return (
    <LovedProductsContext.Provider
      value={{
        lovedIds,
        hydrated,
        isLoved,
        toggleLove,
        addLovedBatch,
        removeLoved,
        pruneInvalidLovedIds,
      }}
    >
      {children}
    </LovedProductsContext.Provider>
  );
}

export function useLovedProducts(): LovedProductsContextValue {
  const ctx = useContext(LovedProductsContext);
  if (!ctx) {
    return {
      lovedIds: [],
      hydrated: false,
      isLoved: () => false,
      toggleLove: () => false,
      addLovedBatch: () => 0,
      removeLoved: () => {},
      pruneInvalidLovedIds: () => {},
    };
  }
  return ctx;
}
