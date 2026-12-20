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
  CompanionCustomBrows,
  CompanionPatternOverlay,
  EffectAccessoryLayer,
  FaceAccessoryLayer,
  HeadAccessoryLayer,
  isCustomSleepyEyes,
  SharedBackpackLayer,
  SharedBodyAccessory,
  shouldShowHappyArcs,
  SparklyEyeAccent,
} from "./CustomizationLayers";
import { CompanionMoodFx, type CompanionCharacterProps } from "./types";

/**
 * Pippin — a gentle, happy baby penguin with customizable slate/pastel plumage,
 * creamy snow-white heart face & tummy, stubby flippers, apricot feet, and
 * compatible scarves, bow ties, explorer backpacks, headwear, eyewear, and FX.
 */
export function PippinCharacter({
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
  walkCycleMs = 1020,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("pippin");
  const schema = COMPANION_STUDIO_SCHEMAS.pippin;
  const colors = resolveCustomizationColors("pippin", cfg);
  const eyeFactor = EYE_SCALE_FACTORS[cfg.eyeScale].factor;
  const eyeRx = schema.anchors.eyeRx * eyeFactor;
  const eyeRy =
    (cfg.eyeStyle === "oval" ? schema.anchors.eyeRy * 1.12 : schema.anchors.eyeRy) * eyeFactor;
  const effectiveHead =
    cfg.headAccessory !== "none"
      ? cfg.headAccessory
      : accessory === "grad-cap"
        ? "grad-cap"
        : "none";
  const hasStarPin = accessory === "star-pin";
  const customSleepy = isCustomSleepyEyes(mood, cfg.eyeStyle);

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const coatGradId = `pippin-coat-${uid}`;
  const bellyGradId = `pippin-belly-${uid}`;
  const beakGradId = `pippin-beak-${uid}`;
  const blushGradId = `pippin-blush-${uid}`;
  const irisGradId = `pippin-iris-${uid}`;
  const shadowGradId = `pippin-shadow-${uid}`;
  const eyeLeftClipId = `pippin-eye-l-${uid}`;
  const eyeRightClipId = `pippin-eye-r-${uid}`;

  const smileEyes = !isDragging && (mood === "idle" || mood === "happy") && quirk === "smile";
  const showHappyArcs = shouldShowHappyArcs(mood, cfg.eyeStyle, smileEyes, isDragging);
  const isBlinking = !isDragging && blinkPhase === "closed";

  const eyeGaze = isDragging
    ? "up"
    : mood === "thinking"
      ? "up-right"
      : motion === "curious" && lookDirection === "up"
        ? "up"
        : motion === "curious" && (lookDirection === "left" || lookDirection === "right")
          ? lookDirection
          : quirk === "look-left"
            ? "left"
            : quirk === "look-right"
              ? "right"
              : "center";

  const baseBlush = colors.blush.opacity;
  const blushOpacity =
    baseBlush === 0
      ? 0
      : mood === "excited" || isReacting
        ? Math.min(0.84, baseBlush + 0.14)
        : mood === "happy" || showHappyArcs
          ? Math.min(0.72, baseBlush + 0.08)
          : mood === "missing"
            ? Math.max(0.24, baseBlush - 0.12)
            : baseBlush * 0.85;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 132 132"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="pippin"
      data-animation-style="penguin"
      data-anim-personality={cfg.animationPersonality}
      data-custom-sleepy={customSleepy ? "true" : "false"}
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
          <stop offset="0%" stopColor="#263345" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#263345" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#263345" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={coatGradId} cx="42%" cy="22%" r="78%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="56%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <radialGradient id={bellyGradId} cx="50%" cy="32%" r="72%">
          <stop offset="0%" stopColor={colors.belly.value} />
          <stop offset="100%" stopColor={colors.belly.value} stopOpacity="0.92" />
        </radialGradient>

        <linearGradient id={beakGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F9B476" />
          <stop offset="100%" stopColor="#E4884B" />
        </linearGradient>

        <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.blush.color} stopOpacity="0.9" />
          <stop offset="68%" stopColor={colors.blush.color} stopOpacity="0.38" />
          <stop offset="100%" stopColor={colors.blush.color} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={irisGradId} cx="50%" cy="80%" r="72%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="38%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeLeftClipId}>
          <ellipse cx="45.5" cy="59" rx={eyeRx} ry={eyeRy} />
        </clipPath>
        <clipPath id={eyeRightClipId}>
          <ellipse cx="78.5" cy="59" rx={eyeRx} ry={eyeRy} />
        </clipPath>
      </defs>

      <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />

      <ellipse
        className="byte-layer-shadow"
        cx="62"
        cy="114.5"
        rx="29"
        ry="5.8"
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

          {/* Tiny rounded apricot penguin feet */}
          <g
            className="byte-layer-foot-left"
            stroke="#9B562E"
            strokeWidth="1.4"
            strokeLinejoin="round"
          >
            <ellipse cx="49" cy="109.5" rx="8.2" ry="4.6" fill="#F29E63" />
          </g>
          <g
            className="byte-layer-foot-right"
            stroke="#9B562E"
            strokeWidth="1.4"
            strokeLinejoin="round"
          >
            <ellipse cx="75" cy="109.5" rx="8.2" ry="4.6" fill="#F29E63" />
          </g>

          {/* Soft slate-charcoal round penguin silhouette */}
          <g className="byte-layer-torso">
            <path
              d="M62 27 C80 27, 94 39, 97 58 C100 76, 98 97, 86 105 C78 109.5, 70 110, 62 110 C54 110, 46 109.5, 38 105 C26 97, 24 76, 27 58 C30 39, 44 27, 62 27 Z"
              fill={`url(#${coatGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
            />
            <CompanionPatternOverlay
              pattern={cfg.pattern}
              anchors={schema.anchors}
              tint={colors.body.highlight}
            />
            <ellipse
              cx="50"
              cy="37"
              rx="12.5"
              ry="4.2"
              fill="#FFFFFF"
              opacity="0.22"
              transform="rotate(-12 50 37)"
            />
            {/* Creamy snow-white heart face + round tummy patch */}
            <path
              d="M62 49 C55 41, 34 42, 33 59 C32.5 67, 36.5 73.5, 40 76 C33.5 84, 34 99, 45 105 C51 108, 57 108.5, 62 108.5 C67 108.5, 73 108, 79 105 C90 99, 90.5 84, 84 76 C87.5 73.5, 91.5 67, 91 59 C90 42, 69 41, 62 49 Z"
              fill={`url(#${bellyGradId})`}
            />
          </g>

          {/* Stubby round slate flippers */}
          <g className="byte-layer-wing-left">
            <path
              d="M27.5 69 C18 75, 16.5 89, 23 95 C27 98.5, 33 93.5, 33.5 83 C33.8 76, 31 70, 27.5 69 Z"
              fill={colors.body.value}
              stroke={colors.body.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>
          <g className="byte-layer-wing-right">
            <path
              d="M96.5 69 C106 75, 107.5 89, 101 95 C97 98.5, 91 93.5, 90.5 83 C90.2 76, 93 70, 96.5 69 Z"
              fill={colors.body.value}
              stroke={colors.body.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </g>

          <SharedBodyAccessory
            bodyAccessory={cfg.bodyAccessory}
            anchors={schema.anchors}
            accent={colors.accent}
            hasStarPin={hasStarPin}
          />

          {/* Head features */}
          <g className="byte-layer-head">
            <path
              d="M60.5 27.5 C59.5 22, 62.5 18.5, 65.5 20.5 C67 21.5, 66 24.5, 63.5 27.5 Z"
              fill={colors.body.highlight}
              stroke={colors.body.outline}
              strokeWidth="1.3"
              strokeLinejoin="round"
            />

            <HeadAccessoryLayer
              headAccessory={effectiveHead}
              anchors={schema.anchors}
              accent={colors.accent}
            />

            <g className="byte-layer-cheeks" opacity={blushOpacity}>
              <ellipse cx="37" cy="67.5" rx="7.6" ry="4.4" fill={`url(#${blushGradId})`} />
              <ellipse cx="87" cy="67.5" rx="7.6" ry="4.4" fill={`url(#${blushGradId})`} />
            </g>

            {mood === "missing" && (
              <g
                stroke={colors.body.outline}
                strokeWidth="1.5"
                fill="none"
                strokeLinecap="round"
                opacity="0.8"
              >
                <path d="M38 48.8 Q43 46.2 48.5 48.2" />
                <path d="M75.5 48.2 Q81 46.2 86 48.8" />
              </g>
            )}
            {mood === "thinking" && (
              <g
                stroke={colors.body.outline}
                strokeWidth="1.5"
                fill="none"
                strokeLinecap="round"
                opacity="0.78"
              >
                <path d="M38.5 49.5 Q43.5 48.8 48.5 49.5" />
                <path d="M75.5 47.8 Q81 45 86.5 47.5" />
              </g>
            )}

            <CompanionCustomBrows
              browStyle={cfg.browStyle}
              mood={mood}
              leftEyeX={schema.anchors.leftEyeX}
              rightEyeX={schema.anchors.rightEyeX}
              eyeY={schema.anchors.eyeY}
              color={colors.body.outline}
            />

            {showHappyArcs ? (
              <g stroke="#222B36" strokeWidth="2.5" fill="none" strokeLinecap="round">
                <path d="M39 60.5 Q45.5 52.5 52 60.5" />
                <path d="M72 60.5 Q78.5 52.5 85 60.5" />
              </g>
            ) : (
              <g>
                <g className="byte-layer-eye-left">
                  <g clipPath={`url(#${eyeLeftClipId})`}>
                    <ellipse cx="45.5" cy="59" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="45.5"
                        cy="58.4"
                        rx={4.6 * eyeFactor}
                        ry={4.9 * eyeFactor}
                        fill="#10141A"
                      />
                      <ellipse
                        cx="42.7"
                        cy="55.1"
                        rx="2.8"
                        ry="3.1"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 42.7 55.1)"
                      />
                      <circle cx="48.8" cy="61.9" r="1.25" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={45.5} cy={59} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="47.8" cy="55.2" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M37 62 Q45.5 68.2 54 62 L54 69 L37 69 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M34.5 39 L56.5 39 L56.5 59.5 Q45.5 64.5 34.5 59.5 Z"
                        fill={colors.belly.value}
                      />
                      <path
                        d="M37 59.5 Q45.5 64 54 59.5"
                        fill="none"
                        stroke="#222B36"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M34.5 59.5 Q45.5 64.5 56.5 59.5 L56.5 71 L34.5 71 Z"
                        fill={colors.belly.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M37.2 54.6 Q40.6 50.4 45.8 50.7"
                      fill="none"
                      stroke="#222B36"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                  {mood === "missing" && (
                    <path
                      d="M40 65 C38.3 67.5, 38.3 69.8, 40.1 69.8 C41.9 69.8, 41.7 67.5, 40 65 Z"
                      fill="#9BC8EE"
                      opacity="0.9"
                      className="byte-tear-drop"
                    />
                  )}
                </g>

                <g className="byte-layer-eye-right">
                  <g clipPath={`url(#${eyeRightClipId})`}>
                    <ellipse cx="78.5" cy="59" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="78.5"
                        cy="58.4"
                        rx={4.6 * eyeFactor}
                        ry={4.9 * eyeFactor}
                        fill="#10141A"
                      />
                      <ellipse
                        cx="75.7"
                        cy="55.1"
                        rx="2.8"
                        ry="3.1"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 75.7 55.1)"
                      />
                      <circle cx="81.8" cy="61.9" r="1.25" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={78.5} cy={59} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="80.8" cy="55.2" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M70 62 Q78.5 68.2 87 62 L87 69 L70 69 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M67.5 39 L89.5 39 L89.5 59.5 Q78.5 64.5 67.5 59.5 Z"
                        fill={colors.belly.value}
                      />
                      <path
                        d="M70 59.5 Q78.5 64 87 59.5"
                        fill="none"
                        stroke="#222B36"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M67.5 59.5 Q78.5 64.5 89.5 59.5 L89.5 71 L67.5 71 Z"
                        fill={colors.belly.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M86.8 54.6 Q83.4 50.4 78.2 50.7"
                      fill="none"
                      stroke="#222B36"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            )}

            <FaceAccessoryLayer faceAccessory={cfg.faceAccessory} anchors={schema.anchors} />

            {/* Rounded tiny apricot penguin bill */}
            <g className="byte-layer-beak">
              {mood === "excited" || isReacting ? (
                <g>
                  <path
                    d="M56 62 Q62 57.5 68 62 Q66.8 69.5 62 70.2 Q57.2 69.5 56 62 Z"
                    fill="#F2985E"
                    stroke="#9B562E"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <path d="M58.4 63.8 Q62 68.2 65.6 63.8 Z" fill="#D46978" />
                </g>
              ) : mood === "sleepy" ? (
                <ellipse
                  cx="62"
                  cy="65.2"
                  rx="3.2"
                  ry="3.6"
                  fill="#F0945C"
                  stroke="#9B562E"
                  strokeWidth="1.1"
                  className="byte-yawn-mouth"
                />
              ) : (
                <g>
                  <path
                    d="M55.8 62.6 C57.2 58.6, 66.8 58.6, 68.2 62.6 C68.6 65, 65.4 67.6, 62 67.6 C58.6 67.6, 55.4 65, 55.8 62.6 Z"
                    fill={`url(#${beakGradId})`}
                    stroke="#9B562E"
                    strokeWidth="1.15"
                    strokeLinejoin="round"
                  />
                  <ellipse cx="60.4" cy="61.5" rx="1.9" ry="0.8" fill="#FFE0C2" opacity="0.85" />
                </g>
              )}
            </g>
          </g>
        </g>
      </g>

      <EffectAccessoryLayer effect={cfg.effectAccessory} accentColor={colors.accent.value} />
      <CompanionMoodFx
        mood={mood}
        isReacting={isReacting}
        hasSparkleBurst={hasSparkleBurst}
        sparklePrimary={colors.accent.value}
        sparkleSecondary="#F2C864"
      />
    </svg>
  );
}
