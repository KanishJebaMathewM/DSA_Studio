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
 * Pixel — a clever, adventurous baby fox with customizable coat palettes,
 * fluffy cream-tipped tail, espresso-tipped ears, cheek ruffs, and compatible
 * bandanas, backpacks, scarves, hats, eyewear, and ambient effects.
 */
export function PixelCharacter({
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
  walkCycleMs = 880,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("pixel");
  const schema = COMPANION_STUDIO_SCHEMAS.pixel;
  const colors = resolveCustomizationColors("pixel", cfg);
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
  const furGradId = `pixel-fur-${uid}`;
  const cheekGradId = `pixel-cheek-${uid}`;
  const tailGradId = `pixel-tail-${uid}`;
  const blushGradId = `pixel-blush-${uid}`;
  const irisGradId = `pixel-iris-${uid}`;
  const shadowGradId = `pixel-shadow-${uid}`;
  const eyeLeftClipId = `pixel-eye-l-${uid}`;
  const eyeRightClipId = `pixel-eye-r-${uid}`;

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
        ? Math.min(0.76, baseBlush + 0.1)
        : mood === "happy" || showHappyArcs
          ? Math.min(0.66, baseBlush + 0.05)
          : mood === "missing"
            ? Math.max(0.2, baseBlush - 0.12)
            : baseBlush * 0.72;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 132 132"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="pixel"
      data-animation-style="fox"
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
          <stop offset="0%" stopColor="#523724" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#523724" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#523724" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={furGradId} cx="42%" cy="26%" r="76%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="50%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <linearGradient id={tailGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </linearGradient>

        <radialGradient id={cheekGradId} cx="50%" cy="35%" r="70%">
          <stop offset="0%" stopColor={colors.belly.value} />
          <stop offset="100%" stopColor={colors.belly.value} stopOpacity="0.88" />
        </radialGradient>

        <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.blush.color} stopOpacity="0.86" />
          <stop offset="68%" stopColor={colors.blush.color} stopOpacity="0.34" />
          <stop offset="100%" stopColor={colors.blush.color} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={irisGradId} cx="50%" cy="80%" r="74%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="40%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeLeftClipId}>
          <ellipse cx="45.5" cy="63" rx={eyeRx} ry={eyeRy} />
        </clipPath>
        <clipPath id={eyeRightClipId}>
          <ellipse cx="78.5" cy="63" rx={eyeRx} ry={eyeRy} />
        </clipPath>
      </defs>

      <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />

      <ellipse
        className="byte-layer-shadow"
        cx="62"
        cy="114.5"
        rx="31"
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

          {/* Fluffy cream-tipped fox tail */}
          <g className="pet-layer-tail">
            <path
              d="M84 96 C103 99, 117 86, 117 69 C117 59, 108 55, 101 62 C93 70, 89 80, 82 88 Z"
              fill={`url(#${tailGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M117 69 C117 59, 108 55, 101 62 C104 67, 108 71, 116 74 Z"
              fill={colors.belly.value}
              stroke={colors.body.outline}
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
          </g>

          {/* Agile little cocoa paws */}
          <g className="byte-layer-foot-left" stroke={colors.body.outline} strokeWidth="1.4">
            <path
              d="M44 102 C43 107, 42 112.5, 48.5 112.5 C54.5 112.5, 55 107, 53.5 102 Z"
              fill={colors.body.outline}
            />
          </g>
          <g className="byte-layer-foot-right" stroke={colors.body.outline} strokeWidth="1.4">
            <path
              d="M70.5 102 C69 107, 69.5 112.5, 75.5 112.5 C82 112.5, 81 107, 80 102 Z"
              fill={colors.body.outline}
            />
          </g>

          {/* Compact torso with fluffy cream chest */}
          <g className="byte-layer-torso">
            <path
              d="M39 76 C33 88, 35 102, 46 106.5 C55 109.5, 69 109.5, 78 106.5 C89 102, 91 88, 85 76 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            <ellipse cx="62" cy="94" rx="16.5" ry="13.5" fill={`url(#${cheekGradId})`} />

            <SharedBodyAccessory
              bodyAccessory={cfg.bodyAccessory}
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
          </g>

          {/* Sculpted rounded fox head with cheek-fluff tufts & tall ears */}
          <g className="byte-layer-head">
            <g className="pet-layer-ears">
              <path
                d="M27 53 C21 36, 23 18, 33 17 C41 16, 48 29, 50 37"
                fill={`url(#${furGradId})`}
                stroke={colors.body.outline}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M24.2 31 C24.8 22, 28 17.5, 33 17 C36.2 16.8, 39.2 20, 41.2 25 C35 26, 28.5 27.8, 24.2 31 Z"
                fill={colors.body.outline}
              />
              <path
                d="M31.5 47 C28.5 37, 30.2 27.5, 35 26.5 C39.5 25.5, 43.2 32.5, 44.5 37.5 Z"
                fill={colors.belly.value}
              />

              <path
                d="M97 53 C103 36, 101 18, 91 17 C83 16, 76 29, 74 37"
                fill={`url(#${furGradId})`}
                stroke={colors.body.outline}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M99.8 31 C99.2 22, 96 17.5, 91 17 C87.8 16.8, 84.8 20, 82.8 25 C89 26, 95.5 27.8, 99.8 31 Z"
                fill={colors.body.outline}
              />
              <path
                d="M92.5 47 C95.5 37, 93.8 27.5, 89 26.5 C84.5 25.5, 80.8 32.5, 79.5 37.5 Z"
                fill={colors.belly.value}
              />
            </g>

            {/* Head with soft cheek ruffs */}
            <path
              d="M62 32 C80 32, 95 43, 98 57 C103 63, 104 69, 98 71 C99.5 74.5, 95.5 78.5, 89 79.5 C80 84, 71 86, 62 86 C53 86, 44 84, 35 79.5 C28.5 78.5, 24.5 74.5, 26 71 C20 69, 21 63, 26 57 C29 43, 44 32, 62 32 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            <CompanionPatternOverlay
              pattern={cfg.pattern}
              anchors={schema.anchors}
              tint={colors.body.shadow}
            />
            {/* Cream fox muzzle & lower cheeks */}
            <path
              d="M27.5 64 C32 60, 44 65, 53 62 C57 60.5, 67 60.5, 71 62 C80 65, 92 60, 96.5 64 C100 67.5, 98 74.5, 89 78.5 C79 83, 70.5 85, 62 85 C53.5 85, 45 83, 35 78.5 C26 74.5, 24 67.5, 27.5 64 Z"
              fill={`url(#${cheekGradId})`}
            />
            <ellipse
              cx="53"
              cy="41"
              rx="12"
              ry="4.2"
              fill="#FFFFFF"
              opacity="0.34"
              transform="rotate(-12 53 41)"
            />

            <HeadAccessoryLayer
              headAccessory={effectiveHead}
              anchors={schema.anchors}
              accent={colors.accent}
            />

            <g className="byte-layer-cheeks" opacity={blushOpacity}>
              <ellipse cx="36" cy="70.5" rx="7.6" ry="4.4" fill={`url(#${blushGradId})`} />
              <ellipse cx="88" cy="70.5" rx="7.6" ry="4.4" fill={`url(#${blushGradId})`} />
            </g>

            {mood === "missing" && (
              <g
                stroke={colors.body.outline}
                strokeWidth="1.5"
                fill="none"
                strokeLinecap="round"
                opacity="0.8"
              >
                <path d="M37.5 51.8 Q43 49.2 48.5 51.2" />
                <path d="M75.5 51.2 Q81 49.2 86.5 51.8" />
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
                <path d="M38.5 52.5 Q43.5 51.8 48.5 52.5" />
                <path d="M75.5 50.8 Q81 48 86.5 50.5" />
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
              <g stroke="#32221B" strokeWidth="2.5" fill="none" strokeLinecap="round">
                <path d="M39 64.5 Q45.5 56.5 52 64.5" />
                <path d="M72 64.5 Q78.5 56.5 85 64.5" />
              </g>
            ) : (
              <g>
                <g className="byte-layer-eye-left">
                  <g clipPath={`url(#${eyeLeftClipId})`}>
                    <ellipse cx="45.5" cy="63" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="45.5"
                        cy="62.4"
                        rx={4.6 * eyeFactor}
                        ry={4.8 * eyeFactor}
                        fill="#17100F"
                      />
                      <ellipse
                        cx="42.7"
                        cy="59.2"
                        rx="2.8"
                        ry="3.1"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 42.7 59.2)"
                      />
                      <circle cx="48.8" cy="65.8" r="1.2" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={45.5} cy={63} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="47.8" cy="59.2" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M37 66 Q45.5 72.2 54 66 L54 73 L37 73 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M34.5 43 L56.5 43 L56.5 63.5 Q45.5 68.5 34.5 63.5 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M37 63.5 Q45.5 68 54 63.5"
                        fill="none"
                        stroke="#32221B"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M34.5 63.5 Q45.5 68.5 56.5 63.5 L56.5 75 L34.5 75 Z"
                        fill={colors.belly.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M37.2 58.6 Q40.6 54.4 45.8 54.7"
                      fill="none"
                      stroke="#32221B"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                  {mood === "missing" && (
                    <path
                      d="M40 69 C38.3 71.5, 38.3 73.8, 40.1 73.8 C41.9 73.8, 41.7 71.5, 40 69 Z"
                      fill="#9BC8EE"
                      opacity="0.9"
                      className="byte-tear-drop"
                    />
                  )}
                </g>

                <g className="byte-layer-eye-right">
                  <g clipPath={`url(#${eyeRightClipId})`}>
                    <ellipse cx="78.5" cy="63" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="78.5"
                        cy="62.4"
                        rx={4.6 * eyeFactor}
                        ry={4.8 * eyeFactor}
                        fill="#17100F"
                      />
                      <ellipse
                        cx="75.7"
                        cy="59.2"
                        rx="2.8"
                        ry="3.1"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 75.7 59.2)"
                      />
                      <circle cx="81.8" cy="65.8" r="1.2" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={78.5} cy={63} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="80.8" cy="59.2" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M70 66 Q78.5 72.2 87 66 L87 73 L70 73 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M67.5 43 L89.5 43 L89.5 63.5 Q78.5 68.5 67.5 63.5 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M70 63.5 Q78.5 68 87 63.5"
                        fill="none"
                        stroke="#32221B"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M67.5 63.5 Q78.5 68.5 89.5 63.5 L89.5 75 L67.5 75 Z"
                        fill={colors.belly.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M86.8 58.6 Q83.4 54.4 78.2 54.7"
                      fill="none"
                      stroke="#32221B"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            )}

            <FaceAccessoryLayer faceAccessory={cfg.faceAccessory} anchors={schema.anchors} />

            {/* Cute dark cocoa fox nose & smile */}
            <g className="byte-layer-beak">
              <path
                d="M58.4 67.2 Q62 65 65.6 67.2 Q63.8 70.6 62 71 Q60.2 70.6 58.4 67.2 Z"
                fill="#472E22"
              />
              <ellipse cx="60.8" cy="66.6" rx="1.2" ry="0.65" fill="#9E7C6A" opacity="0.8" />
              {mood === "excited" || isReacting ? (
                <path
                  d="M57 72.2 Q62 74.5 67 72.2 Q66 78 62 78 Q58 78 57 72.2 Z"
                  fill="#D67C89"
                  stroke="#5A3927"
                  strokeWidth="1.05"
                  strokeLinejoin="round"
                />
              ) : mood === "sleepy" ? (
                <ellipse
                  cx="62"
                  cy="74"
                  rx="2.6"
                  ry="2.8"
                  fill="#B96F79"
                  stroke="#5A3927"
                  strokeWidth="1"
                  className="byte-yawn-mouth"
                />
              ) : mood === "missing" ? (
                <path
                  d="M58 74.5 Q62 71.8 66 74.5"
                  fill="none"
                  stroke="#5A3927"
                  strokeWidth="1.35"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M57 72 Q59.5 74.8 62 71.6 Q64.5 74.8 67 72"
                  fill="none"
                  stroke="#5A3927"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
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
        sparklePrimary={colors.body.value}
        sparkleSecondary={colors.accent.value}
      />
    </svg>
  );
}
