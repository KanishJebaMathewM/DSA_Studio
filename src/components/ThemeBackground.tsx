import { useTheme, getThemePreset } from "@/lib/theme";
import { Snowfall } from "@/components/Snowfall";

export function ThemeBackground() {
  const {
    mode,
    preset,
    isArtworkEnabled,
    isSnowfallEnabled,
    isPreferenceRestored,
    customBackgroundUrl,
  } = useTheme();
  const artworkSrc =
    isPreferenceRestored && isArtworkEnabled
      ? (customBackgroundUrl ?? getThemePreset(preset).background?.[mode])
      : undefined;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[var(--canvas)] select-none"
    >
      {artworkSrc && (
        <>
          <img
            src={artworkSrc}
            alt=""
            decoding="async"
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-white/10 dark:bg-black/25" />
        </>
      )}
      {isPreferenceRestored && <Snowfall enabled={isSnowfallEnabled} />}
    </div>
  );
}
