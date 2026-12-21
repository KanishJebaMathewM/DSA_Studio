import { useId, useRef } from "react";
import {
  COMPANION_STUDIO_SCHEMAS,
  EYE_SCALE_FACTORS,
  getDefaultCustomization,
  resolveCustomizationColors,
} from "@/lib/pet/companion-customization";
import { useLivingBehavior } from "@/lib/pet/useLivingBehavior";
import { cn } from "@/lib/utils";
import {
  AuraBackLayer,
  CompanionPatternOverlay,
  EffectAccessoryLayer,
  FaceAccessoryLayer,
  HeadAccessoryLayer,
  SharedBackpackLayer,
  SharedBodyAccessory,
} from "./CustomizationLayers";
import { CompanionMoodFx, type CompanionCharacterProps } from "./types";

/**
 * Gizmo — an ultra-round, squishy porcelain orb companion inspired by Muse/Dots:
 * one seamless chubby mochi-sphere silhouette, whisper-soft lighting, velvety
 * obsidian face lens, giant luminous baby-proportioned LED eyes with blurred rosy
 * cheek glows, tiny tucked stubby bean nubs, and a tiny floating dewdrop orb above
 * its crown. Zero clunky boxes, zero harsh outlines — maximum round cuteness.
 */
export function GizmoCharacter({
  mood,
  accessory = null,
  customization,
  hasSparkleBurst = false,
  isReacting = false,
  interaction = "none",
  isHovered = false,
  isDragging = false,
  reducedMotion = false,
  motion = "idle",
  facing = "right",
  lookDirection = "center",
  walkCycleMs = 940,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("gizmo");
  const schema = COMPANION_STUDIO_SCHEMAS.gizmo;
  const colors = resolveCustomizationColors("gizmo", cfg);
  const eyeFactor = EYE_SCALE_FACTORS[cfg.eyeScale].factor;
  const effectiveHead =
    cfg.headAccessory !== "none"
      ? cfg.headAccessory
      : accessory === "grad-cap"
        ? "grad-cap"
        : "none";
  const hasStarPin = accessory === "star-pin";

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const orbGradId = `gizmo-orb-${uid}`;
  const rimGradId = `gizmo-rim-${uid}`;
  const visorGradId = `gizmo-visor-${uid}`;
  const visorSheenId = `gizmo-sheen-${uid}`;
  const ledGlowId = `gizmo-ledglow-${uid}`;
  const blushGradId = `gizmo-blush-${uid}`;
  const shadowGradId = `gizmo-shadow-${uid}`;
  const thrusterGradId = `gizmo-thruster-${uid}`;
  const nubGradId = `gizmo-nub-${uid}`;

  const smileEyes =
    !isDragging &&
    (mood === "idle" || mood === "happy" || cfg.eyeStyle === "happy") &&
    (quirk === "smile" || mood === "excited" || isReacting || cfg.eyeStyle === "happy");
  const isBlinking = !isDragging && blinkPhase === "closed";

  const ledColor =
    mood === "missing"
      ? "#A8D0FF"
      : cfg.irisColor === "amber"
        ? "#FFD57A"
        : cfg.irisColor === "sage"
          ? "#8BF0C6"
          : cfg.irisColor === "berry"
            ? "#FFAAD9"
            : cfg.irisColor === "slate"
              ? "#CFE0F2"
              : "#85EEFF";

  const eyeShiftX =
    mood === "thinking"
      ? 2.8
      : motion === "curious" && lookDirection === "left"
        ? -2.8
        : motion === "curious" && lookDirection === "right"
          ? 2.8
          : quirk === "look-left"
            ? -2.2
            : quirk === "look-right"
              ? 2.2
              : 0;
  const eyeShiftY =
    isDragging || (motion === "curious" && lookDirection === "up")
      ? -2.6
      : mood === "thinking"
        ? -2.2
        : 0;

  const showThrusters =
    motion === "hovering" ||
    motion === "taking_off" ||
    motion === "landing" ||
    mood === "excited" ||
    isDragging;

  const baseBlush = colors.blush.opacity;
  const blushOpacity =
    baseBlush === 0
      ? 0
      : mood === "excited" || isReacting
        ? 0.96
        : mood === "happy" || smileEyes
          ? 0.86
          : Math.min(0.76, baseBlush + 0.14);

  const eyeRx = 7.4 * eyeFactor;
  const eyeRy = (cfg.eyeStyle === "oval" ? 9.2 : 8.1) * eyeFactor;
  // Whisper-soft tinted outline instead of harsh black linework
  const softStroke = colors.body.shadow;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 132 132"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="gizmo"
      data-animation-style="robot"
      data-anim-personality={cfg.animationPersonality}
      data-custom-sleepy={cfg.eyeStyle === "sleepy" ? "true" : "false"}
      data-mood={mood}
      data-motion={motion}
      data-facing={facing}
      data-look={lookDirection}
      data-quirk={quirk}
      data-blinking={isBlinking ? "true" : "false"}
      data-reacting={isReacting ? "true" : "false"}
      data-interaction={interaction}
      data-hovered={isHovered ? "true" : "false"}
      data-dragging={isDragging ? "true" : "false"}
      data-paused={paused ? "true" : "false"}
      data-motion-pref={reducedMotion ? "reduced" : "normal"}
      data-accessory={accessory ?? "none"}
      style={{ "--byte-walk-cycle": `${walkCycleMs}ms` } as React.CSSProperties}
      className={cn("byte-svg shrink-0", className)}
    >
      <defs>
        <radialGradient id={shadowGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#5C7699" stopOpacity="0.24" />
          <stop offset="65%" stopColor="#5C7699" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#5C7699" stopOpacity="0" />
        </radialGradient>

        {/* Silky pearlescent marshmallow sphere gradient */}
        <radialGradient id={orbGradId} cx="36%" cy="24%" r="78%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="48%" stopColor={colors.body.highlight} />
          <stop offset="80%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        {/* Dreamy pastel ambient under-rim bounce light */}
        <radialGradient id={rimGradId} cx="50%" cy="94%" r="52%">
          <stop offset="0%" stopColor={ledColor} stopOpacity="0.24" />
          <stop offset="100%" stopColor={ledColor} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={nubGradId} cx="38%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="56%" stopColor={colors.accent.light} />
          <stop offset="100%" stopColor={colors.accent.value} />
        </radialGradient>

        {/* Velvety deep midnight obsidian glass face lens */}
        <radialGradient id={visorGradId} cx="50%" cy="26%" r="78%">
          <stop offset="0%" stopColor="#2B3952" />
          <stop offset="52%" stopColor="#162033" />
          <stop offset="100%" stopColor="#0E1524" />
        </radialGradient>

        <linearGradient id={visorSheenId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <radialGradient id={ledGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={ledColor} stopOpacity="0.54" />
          <stop offset="58%" stopColor={ledColor} stopOpacity="0.16" />
          <stop offset="100%" stopColor={ledColor} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FF96B5" stopOpacity="0.92" />
          <stop offset="58%" stopColor="#FF96B5" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#FF96B5" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={thrusterGradId} cx="50%" cy="20%" r="75%">
          <stop offset="0%" stopColor={ledColor} stopOpacity="0.88" />
          <stop offset="55%" stopColor={ledColor} stopOpacity="0.26" />
          <stop offset="100%" stopColor={ledColor} stopOpacity="0" />
        </radialGradient>
      </defs>

      <AuraBackLayer effect={cfg.effectAccessory} color={ledColor} />

      {/* Dreamy soft ambient float shadow */}
      <ellipse
        className="byte-layer-shadow"
        cx="62"
        cy="115"
        rx="28"
        ry="5.5"
        fill={`url(#${shadowGradId})`}
      />

      <g className="byte-layer-facing">
        <g className="byte-layer-root">
          {cfg.bodyAccessory === "backpack" && (
            <SharedBackpackLayer
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
          )}

          {/* Soft translucent levitation glow right under the squishy orb */}
          <g className={cn("robot-thruster", showThrusters && "robot-thruster-active")}>
            <ellipse cx="62" cy="112" rx="22" ry="8.5" fill={`url(#${thrusterGradId})`} />
            <ellipse cx="62" cy="108.5" rx="11" ry="2.2" fill="#FFFFFF" opacity="0.68" />
          </g>

          {/* Teeny squishy stubby nub feet tucked right into bottom curve */}
          <g className="byte-layer-foot-left">
            <ellipse
              cx="49"
              cy="104.5"
              rx="7.5"
              ry="5"
              fill={`url(#${nubGradId})`}
              stroke={softStroke}
              strokeWidth="1.1"
            />
          </g>
          <g className="byte-layer-foot-right">
            <ellipse
              cx="75"
              cy="104.5"
              rx="7.5"
              ry="5"
              fill={`url(#${nubGradId})`}
              stroke={softStroke}
              strokeWidth="1.1"
            />
          </g>

          {/* Teeny plump round marshmallow nub hands hugging sides */}
          <g className="byte-layer-wing-left">
            <ellipse
              cx="23.5"
              cy="80"
              rx="6.8"
              ry="6.4"
              fill={`url(#${orbGradId})`}
              stroke={softStroke}
              strokeWidth="1.15"
            />
            <circle cx="21.5" cy="77.8" r="2" fill="#FFFFFF" opacity="0.88" />
          </g>
          <g className="byte-layer-wing-right">
            <ellipse
              cx="100.5"
              cy="80"
              rx="6.8"
              ry="6.4"
              fill={`url(#${orbGradId})`}
              stroke={softStroke}
              strokeWidth="1.15"
            />
            <circle cx="98.5" cy="77.8" r="2" fill="#FFFFFF" opacity="0.88" />
          </g>

          {/* Single Seamless Round Squishy Mochi-Orb Body & Head */}
          <g className="byte-layer-head">
            {/* Soft tiny glowing floating dewdrop dot bobbing above crown */}
            <g className="robot-antenna">
              <circle cx="62" cy="18.5" r="8.8" fill={`url(#${ledGlowId})`} />
              <circle
                cx="62"
                cy="18.5"
                r="4.8"
                fill={ledColor}
                stroke="#FFFFFF"
                strokeWidth="1.3"
              />
              <circle cx="60.4" cy="16.9" r="1.6" fill="#FFFFFF" opacity="0.96" />
            </g>

            {/* Flush soft pearl side bumps (zero clunky rectangular ear muffs!) */}
            <circle
              cx="20.5"
              cy="64.5"
              r="7.4"
              fill={`url(#${nubGradId})`}
              stroke={softStroke}
              strokeWidth="1.05"
            />
            <circle
              cx="103.5"
              cy="64.5"
              r="7.4"
              fill={`url(#${nubGradId})`}
              stroke={softStroke}
              strokeWidth="1.05"
            />

            {/* Main chubby ultra-round mochi pearl orb! */}
            <ellipse
              cx="62"
              cy="68.5"
              rx="42.5"
              ry="38.5"
              fill={`url(#${orbGradId})`}
              stroke={softStroke}
              strokeWidth="1.25"
            />
            {/* Dreamy bottom pastel rim bounce glow */}
            <ellipse cx="62" cy="68.5" rx="42" ry="38" fill={`url(#${rimGradId})`} />

            {/* Silky glossy pearl top highlight bloom */}
            <ellipse
              cx="46"
              cy="38.5"
              rx="13.5"
              ry="4.2"
              fill="#FFFFFF"
              opacity="0.92"
              transform="rotate(-14 46 38.5)"
            />
            <circle cx="62.5" cy="34.5" r="2.2" fill="#FFFFFF" opacity="0.78" />

            <CompanionPatternOverlay
              pattern={cfg.pattern}
              anchors={schema.anchors}
              tint={colors.accent.value}
            />

            {/* Soft rounded velvety midnight-obsidian face lens */}
            <ellipse cx="62" cy="62" rx="33.5" ry="23.5" fill={`url(#${visorGradId})`} />
            {/* Silky top curved glass sheen inside lens */}
            <path
              d="M36 53 C44 41.5, 80 41.5, 88 53 C79 47.5, 45 47.5, 36 53 Z"
              fill={`url(#${visorSheenId})`}
            />

            {/* Super-soft glowing blurred rosy blush cheeks */}
            <g opacity={blushOpacity}>
              <ellipse cx="38.5" cy="70.5" rx="8.6" ry="5.2" fill={`url(#${blushGradId})`} />
              <ellipse cx="85.5" cy="70.5" rx="8.6" ry="5.2" fill={`url(#${blushGradId})`} />
            </g>

            {/* Giant Ultra-Cute Liquid-Soft Luminous OLED Eyes */}
            <g transform={`translate(${eyeShiftX} ${eyeShiftY})`} fill={ledColor} stroke={ledColor}>
              {mood === "sleepy" || cfg.eyeStyle === "sleepy" ? (
                <g fill="none" strokeLinecap="round">
                  <path d="M40.5 62.5 Q47 67 53.5 62.5" strokeWidth="3.8" />
                  <path d="M70.5 62.5 Q77 67 83.5 62.5" strokeWidth="3.8" />
                </g>
              ) : isBlinking ? (
                <g fill="none" strokeLinecap="round">
                  <path d="M40.5 62.5 L53.5 62.5" strokeWidth="3.8" />
                  <path d="M70.5 62.5 L83.5 62.5" strokeWidth="3.8" />
                </g>
              ) : mood === "missing" ? (
                <g fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <ellipse
                    cx="47"
                    cy="61.5"
                    rx="13"
                    ry="13"
                    fill={`url(#${ledGlowId})`}
                    stroke="none"
                  />
                  <ellipse
                    cx="77"
                    cy="61.5"
                    rx="13"
                    ry="13"
                    fill={`url(#${ledGlowId})`}
                    stroke="none"
                  />
                  <path
                    d="M47 68.5 C39.8 63, 39.2 56.2, 43.2 55 C45.2 54.4, 47 56.8, 47 56.8 C47 56.8, 48.8 54.4, 50.8 55 C54.8 56.2, 54.2 63, 47 68.5 Z"
                    fill={ledColor}
                    strokeWidth="0.6"
                  />
                  <path
                    d="M77 68.5 C69.8 63, 69.2 56.2, 73.2 55 C75.2 54.4, 77 56.8, 77 56.8 C77 56.8, 78.8 54.4, 80.8 55 C84.8 56.2, 84.2 63, 77 68.5 Z"
                    fill={ledColor}
                    strokeWidth="0.6"
                  />
                  <circle cx="44.2" cy="58.4" r="1.7" fill="#FFFFFF" stroke="none" opacity="0.95" />
                  <circle cx="74.2" cy="58.4" r="1.7" fill="#FFFFFF" stroke="none" opacity="0.95" />
                </g>
              ) : smileEyes ? (
                <g fill="none" strokeLinecap="round">
                  <ellipse
                    cx="47"
                    cy="61"
                    rx="13"
                    ry="11"
                    fill={`url(#${ledGlowId})`}
                    stroke="none"
                  />
                  <ellipse
                    cx="77"
                    cy="61"
                    rx="13"
                    ry="11"
                    fill={`url(#${ledGlowId})`}
                    stroke="none"
                  />
                  <path d="M39 64 Q47 54 55 64" strokeWidth="4.4" />
                  <path d="M69 64 Q77 54 85 64" strokeWidth="4.4" />
                </g>
              ) : (
                <g stroke="none">
                  {/* Soft luminous halo */}
                  <ellipse
                    cx="47"
                    cy="61.5"
                    rx={eyeRx + 6.5}
                    ry={eyeRy + 6.5}
                    fill={`url(#${ledGlowId})`}
                  />
                  <ellipse
                    cx="77"
                    cy="61.5"
                    rx={eyeRx + 6.5}
                    ry={eyeRy + 6.5}
                    fill={`url(#${ledGlowId})`}
                  />

                  {/* Huge plump squishy mochi LED eyes */}
                  <rect
                    x={47 - eyeRx}
                    y={61.5 - eyeRy}
                    width={eyeRx * 2}
                    height={eyeRy * 2}
                    rx={eyeRx}
                  />
                  <rect
                    x={77 - eyeRx}
                    y={61.5 - eyeRy}
                    width={eyeRx * 2}
                    height={eyeRy * 2}
                    rx={eyeRx}
                  />

                  {/* Big dreamy double sparkle reflections */}
                  <ellipse
                    cx={44.2}
                    cy={57.6}
                    rx={3 * eyeFactor}
                    ry={3.4 * eyeFactor}
                    fill="#FFFFFF"
                    opacity="0.98"
                    transform="rotate(-14 44.2 57.6)"
                  />
                  <circle cx={49.8} cy={65.4} r={1.5 * eyeFactor} fill="#FFFFFF" opacity="0.92" />
                  <ellipse
                    cx={74.2}
                    cy={57.6}
                    rx={3 * eyeFactor}
                    ry={3.4 * eyeFactor}
                    fill="#FFFFFF"
                    opacity="0.98"
                    transform="rotate(-14 74.2 57.6)"
                  />
                  <circle cx={79.8} cy={65.4} r={1.5 * eyeFactor} fill="#FFFFFF" opacity="0.92" />

                  {cfg.eyeStyle === "sparkly" && (
                    <>
                      <path
                        d="M50 53.5 L50.7 55.3 L52.5 56 L50.7 56.7 L50 58.5 L49.3 56.7 L47.5 56 L49.3 55.3 Z"
                        fill="#FFFDE2"
                      />
                      <path
                        d="M80 53.5 L80.7 55.3 L82.5 56 L80.7 56.7 L80 58.5 L79.3 56.7 L77.5 56 L79.3 55.3 Z"
                        fill="#FFFDE2"
                      />
                    </>
                  )}
                </g>
              )}

              {/* Sweet tiny innocent micro-mouth */}
              {mood === "excited" || isReacting ? (
                <path
                  d="M57.6 70 Q62 76.2 66.4 70"
                  fill={ledColor}
                  stroke={ledColor}
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              ) : mood === "missing" ? (
                <path
                  d="M58.6 73.2 Q62 70.6 65.4 73.2"
                  fill="none"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              ) : mood === "thinking" ? (
                <g fill={ledColor} stroke="none" opacity="0.95">
                  <circle cx="56.8" cy="71.6" r="1.35" className="byte-thought-dot" />
                  <circle
                    cx="62"
                    cy="71.6"
                    r="1.35"
                    className="byte-thought-dot byte-thought-dot-2"
                  />
                  <circle
                    cx="67.2"
                    cy="71.6"
                    r="1.35"
                    className="byte-thought-dot byte-thought-dot-3"
                  />
                </g>
              ) : isDragging ? (
                <ellipse cx="62" cy="71.6" rx="2.5" ry="2.9" fill={ledColor} stroke="none" />
              ) : (
                <path
                  d="M57.2 70.4 Q59.6 73.4 62 71 Q64.4 73.4 66.8 70.4"
                  fill="none"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </g>

            {/* Tiny glowing belly heart dot tucked gently below face lens */}
            <path
              d="M62 96.4 C58.8 94, 58.2 91.2, 60 90.6 C61.2 90.2, 62 91.6, 62 91.6 C62 91.6, 62.8 90.2, 64 90.6 C65.8 91.2, 65.2 94, 62 96.4 Z"
              fill={ledColor}
              opacity="0.72"
            />

            <SharedBodyAccessory
              bodyAccessory={cfg.bodyAccessory}
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
            <HeadAccessoryLayer
              headAccessory={effectiveHead}
              anchors={schema.anchors}
              accent={colors.accent}
            />
            <FaceAccessoryLayer faceAccessory={cfg.faceAccessory} anchors={schema.anchors} />
          </g>
        </g>
      </g>

      <EffectAccessoryLayer effect={cfg.effectAccessory} accentColor={ledColor} />
      <CompanionMoodFx
        mood={mood}
        isReacting={isReacting}
        hasSparkleBurst={hasSparkleBurst}
        sparklePrimary={ledColor}
        sparkleSecondary="#FFAAD9"
      />
    </svg>
  );
}
