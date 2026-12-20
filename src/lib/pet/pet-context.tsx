import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface PetActivityContextValue {
  isPracticing: boolean;
  setPracticing: (ownerId: string, practicing: boolean) => void;
}

const PetActivityContext = createContext<PetActivityContextValue | null>(null);

export function PetActivityProvider({ children }: { children: ReactNode }) {
  const [activeSources, setActiveSources] = useState<Set<string>>(() => new Set());

  const setPracticing = useCallback((ownerId: string, practicing: boolean) => {
    setActiveSources((prev) => {
      const has = prev.has(ownerId);
      if (has === practicing) return prev;
      const next = new Set(prev);
      if (practicing) next.add(ownerId);
      else next.delete(ownerId);
      return next;
    });
  }, []);

  const value = useMemo<PetActivityContextValue>(
    () => ({
      isPracticing: activeSources.size > 0,
      setPracticing,
    }),
    [activeSources, setPracticing],
  );

  return <PetActivityContext.Provider value={value}>{children}</PetActivityContext.Provider>;
}

export function usePetPracticing(): boolean {
  return useContext(PetActivityContext)?.isPracticing ?? false;
}

export function useReportPetPracticing(sourceId: string, active: boolean): void {
  const context = useContext(PetActivityContext);
  const setPracticing = context?.setPracticing;

  useEffect(() => {
    if (!setPracticing) return;
    setPracticing(sourceId, active);
    return () => setPracticing(sourceId, false);
  }, [setPracticing, sourceId, active]);
}
