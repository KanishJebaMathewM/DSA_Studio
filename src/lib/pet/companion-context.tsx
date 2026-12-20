import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useProgressAccess } from "@/lib/progress-store";
import {
  DEFAULT_COMPANION_ID,
  getCompanionDefinition,
  type CompanionDefinition,
  type CompanionId,
} from "./companion-registry";
import {
  computeEffectiveReducedMotion,
  DEFAULT_COMPANION_PREFERENCES,
  getCompanionPrefsStorageKey,
  parseCompanionPreferences,
  serializeCompanionPreferences,
  type CompanionPreferences,
  type MotionPreference,
} from "./companion-preferences";
import {
  DEFAULT_NORMALIZED_HOME,
  getMovementStorageKey,
  getPositionStorageKey,
  isDefaultHome,
  parseNormalizedHome,
  parsePetMovementMode,
  type PetMovementMode,
} from "./pet-movement";
import {
  getCustomizationsStorageKey,
  getDefaultCustomization,
  parseCustomizationsMap,
  sanitizePetName,
  serializeCustomizationsMap,
  validateCustomization,
  type CompanionCustomization,
  type CompanionCustomizationMap,
} from "./companion-customization";

export interface CompanionContextValue {
  preferences: CompanionPreferences;
  companion: CompanionDefinition;
  customizations: CompanionCustomizationMap;
  activeCustomization: CompanionCustomization;
  displayName: string;
  getCompanionCustomization: (id: CompanionId) => CompanionCustomization;
  getCompanionDisplayName: (id: CompanionId) => string;
  saveCustomization: (id: CompanionId, config: CompanionCustomization) => void;
  resetCustomization: (id: CompanionId) => void;
  movementMode: PetMovementMode;
  effectiveMovementMode: PetMovementMode;
  systemReducedMotion: boolean;
  effectiveReducedMotion: boolean;
  isAtDefaultHome: boolean;
  resetPositionNonce: number;
  setEnabled: (enabled: boolean) => void;
  setCharacterId: (id: CompanionId) => void;
  setMotionPreference: (preference: MotionPreference) => void;
  setMovementMode: (mode: PetMovementMode) => void;
  requestResetPosition: () => void;
  notifyPositionDefaultChange: (isDefault: boolean) => void;
}

const CompanionContext = createContext<CompanionContextValue | null>(null);

function readStoredPrefs(owner: string): CompanionPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_COMPANION_PREFERENCES };
  try {
    return parseCompanionPreferences(
      window.localStorage.getItem(getCompanionPrefsStorageKey(owner)),
    );
  } catch {
    return { ...DEFAULT_COMPANION_PREFERENCES };
  }
}

function writeStoredPrefs(owner: string, prefs: CompanionPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getCompanionPrefsStorageKey(owner),
      serializeCompanionPreferences(prefs),
    );
  } catch {
    // Storage may be unavailable or full.
  }
}

function readStoredMovementMode(owner: string): PetMovementMode {
  if (typeof window === "undefined") return "static";
  try {
    return parsePetMovementMode(window.localStorage.getItem(getMovementStorageKey(owner)));
  } catch {
    return "static";
  }
}

function writeStoredMovementMode(owner: string, mode: PetMovementMode): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getMovementStorageKey(owner), mode);
  } catch {
    // Storage may be unavailable or full.
  }
}

function readIsDefaultPosition(owner: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    const parsed = parseNormalizedHome(window.localStorage.getItem(getPositionStorageKey(owner)));
    return isDefaultHome(parsed ?? DEFAULT_NORMALIZED_HOME);
  } catch {
    return true;
  }
}

function clearStoredPosition(owner: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(getPositionStorageKey(owner));
  } catch {
    // Ignore storage failures.
  }
}

function readStoredCustomizations(owner: string): CompanionCustomizationMap {
  if (typeof window === "undefined") return {};
  try {
    return parseCustomizationsMap(window.localStorage.getItem(getCustomizationsStorageKey(owner)));
  } catch {
    return {};
  }
}

function writeStoredCustomizations(owner: string, map: CompanionCustomizationMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      getCustomizationsStorageKey(owner),
      serializeCustomizationsMap(map),
    );
  } catch {
    // Storage may be unavailable or full.
  }
}

export function CompanionProvider({ children }: { children: ReactNode }) {
  const { owner } = useProgressAccess();
  const [preferences, setPreferences] = useState<CompanionPreferences>(() =>
    readStoredPrefs(owner),
  );
  const [customizations, setCustomizations] = useState<CompanionCustomizationMap>(() =>
    readStoredCustomizations(owner),
  );
  const [movementMode, setMovementModeState] = useState<PetMovementMode>(() =>
    readStoredMovementMode(owner),
  );
  const [systemReducedMotion, setSystemReducedMotion] = useState(false);
  const [isAtDefaultHome, setIsAtDefaultHome] = useState(() => readIsDefaultPosition(owner));
  const [resetPositionNonce, setResetPositionNonce] = useState(0);

  // Sync preferences when account/guest owner changes.
  useEffect(() => {
    setPreferences(readStoredPrefs(owner));
    setCustomizations(readStoredCustomizations(owner));
    setMovementModeState(readStoredMovementMode(owner));
    setIsAtDefaultHome(readIsDefaultPosition(owner));
  }, [owner]);

  // Listen to OS prefers-reduced-motion preference dynamically.
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setSystemReducedMotion(media.matches);
    update();
    media.addEventListener?.("change", update);
    return () => media.removeEventListener?.("change", update);
  }, []);

  // Cross-tab synchronization for companion preferences and movement mode.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const prefsKey = getCompanionPrefsStorageKey(owner);
    const customKey = getCustomizationsStorageKey(owner);
    const modeKey = getMovementStorageKey(owner);
    const posKey = getPositionStorageKey(owner);

    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === prefsKey) {
        setPreferences(readStoredPrefs(owner));
      }
      if (event.key === null || event.key === customKey) {
        setCustomizations(readStoredCustomizations(owner));
      }
      if (event.key === null || event.key === modeKey) {
        setMovementModeState(readStoredMovementMode(owner));
      }
      if (event.key === null || event.key === posKey) {
        setIsAtDefaultHome(readIsDefaultPosition(owner));
      }
    };

    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [owner]);

  const updatePrefs = useCallback(
    (updater: (prev: CompanionPreferences) => CompanionPreferences) => {
      setPreferences((prev) => {
        const next = updater(prev);
        writeStoredPrefs(owner, next);
        return next;
      });
    },
    [owner],
  );

  const setEnabled = useCallback(
    (enabled: boolean) => {
      updatePrefs((prev) => (prev.enabled === enabled ? prev : { ...prev, enabled }));
    },
    [updatePrefs],
  );

  const setCharacterId = useCallback(
    (characterId: CompanionId) => {
      updatePrefs((prev) => (prev.characterId === characterId ? prev : { ...prev, characterId }));
    },
    [updatePrefs],
  );

  const setMotionPreference = useCallback(
    (motionPreference: MotionPreference) => {
      updatePrefs((prev) =>
        prev.motionPreference === motionPreference ? prev : { ...prev, motionPreference },
      );
    },
    [updatePrefs],
  );

  const setMovementMode = useCallback(
    (mode: PetMovementMode) => {
      setMovementModeState(mode);
      writeStoredMovementMode(owner, mode);
    },
    [owner],
  );

  const requestResetPosition = useCallback(() => {
    clearStoredPosition(owner);
    setIsAtDefaultHome(true);
    setResetPositionNonce((prev) => prev + 1);
  }, [owner]);

  const notifyPositionDefaultChange = useCallback((isDefault: boolean) => {
    setIsAtDefaultHome(isDefault);
  }, []);

  const getCompanionCustomization = useCallback(
    (id: CompanionId): CompanionCustomization =>
      customizations[id]
        ? validateCustomization(id, customizations[id])
        : getDefaultCustomization(id),
    [customizations],
  );

  const getCompanionDisplayName = useCallback(
    (id: CompanionId): string => {
      const def = getCompanionDefinition(id);
      return sanitizePetName(customizations[id]?.customName, def.name);
    },
    [customizations],
  );

  const saveCustomization = useCallback(
    (id: CompanionId, config: CompanionCustomization) => {
      const sanitized = validateCustomization(id, config);
      setCustomizations((prev) => {
        const next: CompanionCustomizationMap = { ...prev, [id]: sanitized };
        writeStoredCustomizations(owner, next);
        return next;
      });
    },
    [owner],
  );

  const resetCustomization = useCallback(
    (id: CompanionId) => {
      setCustomizations((prev) => {
        const next: CompanionCustomizationMap = { ...prev };
        delete next[id];
        writeStoredCustomizations(owner, next);
        return next;
      });
    },
    [owner],
  );

  const effectiveReducedMotion = computeEffectiveReducedMotion(
    systemReducedMotion,
    preferences.motionPreference,
  );
  const effectiveMovementMode: PetMovementMode = effectiveReducedMotion ? "static" : movementMode;
  const companion = getCompanionDefinition(preferences.characterId);
  const activeCustomization = getCompanionCustomization(companion.id);
  const displayName = sanitizePetName(activeCustomization.customName, companion.name);

  const value = useMemo<CompanionContextValue>(
    () => ({
      preferences,
      companion,
      customizations,
      activeCustomization,
      displayName,
      getCompanionCustomization,
      getCompanionDisplayName,
      saveCustomization,
      resetCustomization,
      movementMode,
      effectiveMovementMode,
      systemReducedMotion,
      effectiveReducedMotion,
      isAtDefaultHome,
      resetPositionNonce,
      setEnabled,
      setCharacterId,
      setMotionPreference,
      setMovementMode,
      requestResetPosition,
      notifyPositionDefaultChange,
    }),
    [
      preferences,
      companion,
      customizations,
      activeCustomization,
      displayName,
      getCompanionCustomization,
      getCompanionDisplayName,
      saveCustomization,
      resetCustomization,
      movementMode,
      effectiveMovementMode,
      systemReducedMotion,
      effectiveReducedMotion,
      isAtDefaultHome,
      resetPositionNonce,
      setEnabled,
      setCharacterId,
      setMotionPreference,
      setMovementMode,
      requestResetPosition,
      notifyPositionDefaultChange,
    ],
  );

  return <CompanionContext.Provider value={value}>{children}</CompanionContext.Provider>;
}

const FALLBACK_COMPANION_CONTEXT: CompanionContextValue = {
  preferences: DEFAULT_COMPANION_PREFERENCES,
  companion: getCompanionDefinition(DEFAULT_COMPANION_ID),
  customizations: {},
  activeCustomization: getDefaultCustomization(DEFAULT_COMPANION_ID),
  displayName: getCompanionDefinition(DEFAULT_COMPANION_ID).name,
  getCompanionCustomization: (id) => getDefaultCustomization(id),
  getCompanionDisplayName: (id) => getCompanionDefinition(id).name,
  saveCustomization: () => {},
  resetCustomization: () => {},
  movementMode: "static",
  effectiveMovementMode: "static",
  systemReducedMotion: false,
  effectiveReducedMotion: false,
  isAtDefaultHome: true,
  resetPositionNonce: 0,
  setEnabled: () => {},
  setCharacterId: () => {},
  setMotionPreference: () => {},
  setMovementMode: () => {},
  requestResetPosition: () => {},
  notifyPositionDefaultChange: () => {},
};

export function useCompanionContext(): CompanionContextValue | null {
  return useContext(CompanionContext);
}

export function useCompanionPreferences(): CompanionContextValue {
  return useContext(CompanionContext) ?? FALLBACK_COMPANION_CONTEXT;
}
