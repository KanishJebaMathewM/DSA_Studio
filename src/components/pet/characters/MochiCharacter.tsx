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
  SharedBodyAccessory,
  shouldShowHappyArcs,
  SparklyEyeAccent,
} from "./CustomizationLayers";
import { CompanionMoodFx, type CompanionCharacterProps } from "./types";

/**
 * Mochi — a calm, curious baby kitten with customizable coat palettes,
 * tabby stripes/spots/patches, expressive eyes, whiskers, swaying tail, and
 * compatible collars, scarves, bow ties, hats, eyewear, and effects.
 */
export function MochiCharacter({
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
  walkCycleMs = 1120,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("mochi");
  const schema = COMPANION_STUDIO_SCHEMAS.mochi;
  const colors = resolveCustomizationColors("mochi", cfg);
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
  const furGradId = `mochi-fur-${uid}`;
  const chestGradId = `mochi-chest-${uid}`;
  const blushGradId = `mochi-blush-${uid}`;
  const irisGradId = `mochi-iris-${uid}`;
  const earGradId = `mochi-ear-${uid}`;
  const shadowGradId = `mochi-shadow-${uid}`;
  const eyeLeftClipId = `mochi-eye-l-${uid}`;
  const eyeRightClipId = `mochi-eye-r-${uid}`;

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
          ? Math.min(0.76, baseBlush + 0.08)
          : mood === "missing"
            ? Math.max(0.24, baseBlush - 0.12)
            : baseBlush;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 132 132"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="mochi"
      data-animation-style="cat"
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
          <stop offset="0%" stopColor="#5C4A3B" stopOpacity="0.22" />
          <stop offset="68%" stopColor="#5C4A3B" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#5C4A3B" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={furGradId} cx="42%" cy="28%" r="75%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="52%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <radialGradient id={chestGradId} cx="50%" cy="35%" r="65%">
          <stop offset="0%" stopColor={colors.belly.value} stopOpacity="0.96" />
          <stop offset="75%" stopColor={colors.belly.value} stopOpacity="0.52" />
          <stop offset="100%" stopColor={colors.body.value} stopOpacity="0" />
        </radialGradient>

        <linearGradient id={earGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#F5C7C2" />
          <stop offset="100%" stopColor="#E6ABA9" />
        </linearGradient>

        <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.blush.color} stopOpacity="0.9" />
          <stop offset="65%" stopColor={colors.blush.color} stopOpacity="0.4" />
          <stop offset="100%" stopColor={colors.blush.color} stopOpacity="0" />
        </radialGradient>

        <radialGradient id={irisGradId} cx="50%" cy="80%" r="74%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="40%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeLeftClipId}>
          <ellipse cx="45" cy="64" rx={eyeRx} ry={eyeRy} />
        </clipPath>
        <clipPath id={eyeRightClipId}>
          <ellipse cx="79" cy="64" rx={eyeRx} ry={eyeRy} />
        </clipPath>
      </defs>

      <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />

      <ellipse
        className="byte-layer-shadow"
        cx="62"
        cy="114.5"
        rx="30"
        ry="5.8"
        fill={`url(#${shadowGradId})`}
      />

      <g className="byte-layer-facing">
        <g className="byte-layer-root">
          {/* Curving plush tail swaying calmly behind Mochi */}
          <g className="pet-layer-tail">
            <path
              d="M90 94 C106 94, 114 82, 110 70 C107 62, 100 63, 102 70 C104 77, 100 84, 88 85"
              fill={colors.body.value}
              stroke={colors.body.outline}
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M110 70 C107 62, 100 63, 102 70 C103 73, 105 74, 109.5 74"
              fill={colors.body.shadow}
              stroke={colors.body.outline}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </g>

          {/* Soft alternating kitten paws */}
          <g className="byte-layer-foot-left" stroke={colors.body.outline} strokeWidth="1.45">
            <ellipse cx="48" cy="108" rx="7.6" ry="5.4" fill={colors.belly.value} />
            <path
              d="M45.8 108.5 V111.5 M50.2 108.5 V111.5"
              fill="none"
              stroke={colors.body.shadow}
              strokeWidth="1.05"
              strokeLinecap="round"
            />
          </g>
          <g className="byte-layer-foot-right" stroke={colors.body.outline} strokeWidth="1.45">
            <ellipse cx="76" cy="108" rx="7.6" ry="5.4" fill={colors.belly.value} />
            <path
              d="M73.8 108.5 V111.5 M78.2 108.5 V111.5"
              fill="none"
              stroke={colors.body.shadow}
              strokeWidth="1.05"
              strokeLinecap="round"
            />
          </g>

          {/* Plump seated kitten torso */}
          <g className="byte-layer-torso">
            <path
              d="M62 31 C80 31, 95 42, 99 58 C104 75, 100 98, 86 104.5 C78 108.5, 70 109, 62 109 C54 109, 46 108.5, 38 104.5 C24 98, 20 75, 25 58 C29 42, 44 31, 62 31 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
            />
            <ellipse cx="62" cy="91" rx="22" ry="15" fill={`url(#${chestGradId})`} />

            <CompanionPatternOverlay
              pattern={cfg.pattern}
              anchors={schema.anchors}
              tint={colors.body.shadow}
            />

            {/* Soft rounded side arms resting gently */}
            <path
              d="M32 82 C26 84, 24 91, 28 96 C31 99, 36.5 96, 37.5 90"
              fill={colors.body.value}
              stroke={colors.body.outline}
              strokeWidth="1.45"
              strokeLinecap="round"
            />
            <path
              d="M92 82 C98 84, 100 91, 96 96 C93 99, 87.5 96, 86.5 90"
              fill={colors.body.value}
              stroke={colors.body.outline}
              strokeWidth="1.45"
              strokeLinecap="round"
            />

            <SharedBodyAccessory
              bodyAccessory={cfg.bodyAccessory}
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
          </g>

          {/* Kitten head & ears */}
          <g className="byte-layer-head">
            <g className="pet-layer-ears">
              <path
                d="M31 48 C27 36, 30 22, 39 24 C45 25.5, 48 33, 48.5 38"
                fill={colors.body.value}
                stroke={colors.body.outline}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M34.5 41.5 C32.8 34, 34.5 27.5, 39.2 28.5 C42.5 29.2, 44 33.8, 44 37 Z"
                fill={`url(#${earGradId})`}
              />

              <path
                d="M93 48 C97 36, 94 22, 85 24 C79 25.5, 76 33, 75.5 38"
                fill={colors.body.value}
                stroke={colors.body.outline}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path
                d="M89.5 41.5 C91.2 34, 89.5 27.5, 84.8 28.5 C81.5 29.2, 80 33.8, 80 37 Z"
                fill={`url(#${earGradId})`}
              />
            </g>

            <HeadAccessoryLayer
              headAccessory={effectiveHead}
              anchors={schema.anchors}
              accent={colors.accent}
            />

            <g className="byte-layer-cheeks" opacity={blushOpacity}>
              <ellipse cx="35.5" cy="72" rx="8.4" ry="4.7" fill={`url(#${blushGradId})`} />
              <ellipse cx="88.5" cy="72" rx="8.4" ry="4.7" fill={`url(#${blushGradId})`} />
            </g>

            {/* Delicate minimal whiskers */}
            <g stroke="#9F846E" strokeWidth="1.15" strokeLinecap="round" opacity="0.72">
              <path d="M22.5 67 Q28 67.5 33.5 69" />
              <path d="M21.5 72.5 Q27.5 72 33 72" />
              <path d="M101.5 67 Q96 67.5 90.5 69" />
              <path d="M102.5 72.5 Q96.5 72 91 72" />
            </g>

            {mood === "missing" && (
              <g
                stroke={colors.body.outline}
                strokeWidth="1.5"
                fill="none"
                strokeLinecap="round"
                opacity="0.8"
              >
                <path d="M37 52.5 Q42.5 49.8 48 52" />
                <path d="M76 52 Q81.5 49.8 87 52.5" />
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
                <path d="M38 53 Q43 52.2 48.2 53" />
                <path d="M75.5 51.2 Q81 48.4 86.5 51" />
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

            {/* Eyes */}
            {showHappyArcs ? (
              <g stroke="#342620" strokeWidth="2.5" fill="none" strokeLinecap="round">
                <path d="M38.5 65.5 Q45 57.5 51.5 65.5" />
                <path d="M72.5 65.5 Q79 57.5 85.5 65.5" />
              </g>
            ) : (
              <g>
                <g className="byte-layer-eye-left">
                  <g clipPath={`url(#${eyeLeftClipId})`}>
                    <ellipse cx="45" cy="64" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="45"
                        cy="63.4"
                        rx={4.7 * eyeFactor}
                        ry={5 * eyeFactor}
                        fill="#17110F"
                      />
                      <ellipse
                        cx="42.1"
                        cy="60"
                        rx="2.9"
                        ry="3.2"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 42.1 60)"
                      />
                      <circle cx="48.3" cy="66.9" r="1.25" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={45} cy={64} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="47.4" cy="60" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M36 67 Q45 73.5 54 67 L54 74 L36 74 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M34 44 L56 44 L56 64.5 Q45 69.5 34 64.5 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M36.5 64.5 Q45 69 53.5 64.5"
                        fill="none"
                        stroke="#342620"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M34 64.5 Q45 69.5 56 64.5 L56 76 L34 76 Z"
                        fill={colors.body.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M36.6 59.5 Q40 55 45.2 55.4"
                      fill="none"
                      stroke="#342620"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                  {mood === "missing" && (
                    <path
                      d="M39.5 70 C37.8 72.5, 37.8 74.8, 39.6 74.8 C41.4 74.8, 41.2 72.5, 39.5 70 Z"
                      fill="#9BC8EE"
                      opacity="0.9"
                      className="byte-tear-drop"
                    />
                  )}
                </g>

                <g className="byte-layer-eye-right">
                  <g clipPath={`url(#${eyeRightClipId})`}>
                    <ellipse cx="79" cy="64" rx={eyeRx} ry={eyeRy} fill={`url(#${irisGradId})`} />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="79"
                        cy="63.4"
                        rx={4.7 * eyeFactor}
                        ry={5 * eyeFactor}
                        fill="#17110F"
                      />
                      <ellipse
                        cx="76.1"
                        cy="60"
                        rx="2.9"
                        ry="3.2"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 76.1 60)"
                      />
                      <circle cx="82.3" cy="66.9" r="1.25" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={79} cy={64} />}
                    </g>
                    {mood === "excited" && (
                      <circle cx="81.4" cy="60" r="1" fill="#FFF3A8" opacity="0.95" />
                    )}
                    {mood === "missing" && (
                      <path
                        d="M70 67 Q79 73.5 88 67 L88 74 L70 74 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}
                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M68 44 L90 44 L90 64.5 Q79 69.5 68 64.5 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M70.5 64.5 Q79 69 87.5 64.5"
                        fill="none"
                        stroke="#342620"
                        strokeWidth="2.1"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M68 64.5 Q79 69.5 90 64.5 L90 76 L68 76 Z"
                        fill={colors.body.value}
                      />
                    </g>
                  </g>
                  {cfg.eyelashes && (
                    <path
                      d="M87.4 59.5 Q84 55 78.8 55.4"
                      fill="none"
                      stroke="#342620"
                      strokeWidth="1.55"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            )}

            <FaceAccessoryLayer faceAccessory={cfg.faceAccessory} anchors={schema.anchors} />

            {/* Tiny rose triangle nose & sweet kitten 'ω' mouth */}
            <g className="byte-layer-beak">
              <path
                d="M59.2 66.2 Q62 64.8 64.8 66.2 Q63.2 68.8 62 69 Q60.8 68.8 59.2 66.2 Z"
                fill="#EC9FA7"
                stroke="#9C6067"
                strokeWidth="0.9"
                strokeLinejoin="round"
              />
              {mood === "excited" || isReacting ? (
                <path
                  d="M57 70 Q59.5 72.5 62 69.5 Q64.5 72.5 67 70 Q66 76 62 76 Q58 76 57 70 Z"
                  fill="#D67C89"
                  stroke="#6F4C46"
                  strokeWidth="1.05"
                  strokeLinejoin="round"
                />
              ) : mood === "sleepy" ? (
                <ellipse
                  cx="62"
                  cy="72"
                  rx="2.6"
                  ry="3"
                  fill="#C47882"
                  stroke="#6F4C46"
                  strokeWidth="1"
                  className="byte-yawn-mouth"
                />
              ) : mood === "missing" ? (
                <path
                  d="M58 72.5 Q62 69.8 66 72.5"
                  fill="none"
                  stroke={colors.body.outline}
                  strokeWidth="1.35"
                  strokeLinecap="round"
                />
              ) : (
                <path
                  d="M56.8 69.8 Q59.4 73.2 62 69.6 Q64.6 73.2 67.2 69.8"
                  fill="none"
                  stroke={colors.body.outline}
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
        sparklePrimary={colors.accent.value}
        sparkleSecondary="#F0C764"
      />
    </svg>
  );
}
