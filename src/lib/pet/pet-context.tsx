import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type PetSignalEvent = "encourage";

type PetSignalListener = (event: PetSignalEvent) => void;

interface PetActivityContextValue {
  isPracticing: boolean;
  setPracticing: (ownerId: string, practicing: boolean) => void;
  emitPetEvent: (event: PetSignalEvent) => void;
  subscribePetEvent: (listener: PetSignalListener) => () => void;
}

const PetActivityContext = createContext<PetActivityContextValue | null>(null);

export function PetActivityProvider({ children }: { children: ReactNode }) {
  const [activeSources, setActiveSources] = useState<Set<string>>(() => new Set());
  const listenersRef = useRef<Set<PetSignalListener>>(new Set());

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

  const emitPetEvent = useCallback((event: PetSignalEvent) => {
    listenersRef.current.forEach((listener) => listener(event));
  }, []);

  const subscribePetEvent = useCallback((listener: PetSignalListener) => {
    listenersRef.current.add(listener);
    return () => {
      listenersRef.current.delete(listener);
    };
  }, []);

  const value = useMemo<PetActivityContextValue>(
    () => ({
      isPracticing: activeSources.size > 0,
      setPracticing,
      emitPetEvent,
      subscribePetEvent,
    }),
    [activeSources, setPracticing, emitPetEvent, subscribePetEvent],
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

export function useReportPetEvent(): (event: PetSignalEvent) => void {
  const emitPetEvent = useContext(PetActivityContext)?.emitPetEvent;
  return useCallback(
    (event: PetSignalEvent) => {
      emitPetEvent?.(event);
    },
    [emitPetEvent],
  );
}

export function usePetEventListener(listener: PetSignalListener): void {
  const subscribe = useContext(PetActivityContext)?.subscribePetEvent;
  const listenerRef = useRef(listener);
  listenerRef.current = listener;

  useEffect(() => {
    if (!subscribe) return;
    return subscribe((event) => listenerRef.current(event));
  }, [subscribe]);
}
