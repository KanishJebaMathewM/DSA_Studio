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
} from "./characters/CustomizationLayers";
import type { CompanionCharacterProps } from "./characters/types";

type PetCharacterProps = CompanionCharacterProps;

function SubtleSparkle({
  x,
  y,
  scale = 1,
  fill = "#DFB455",
  className,
}: {
  x: number;
  y: number;
  scale?: number;
  fill?: string;
  className?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M0 -6 L1.3 -1.3 L6 0 L1.3 1.3 L0 6 L-1.3 1.3 L-6 0 L-1.3 -1.3 Z"
        fill={fill}
        className={className}
      />
    </g>
  );
}

function SubtleHeart({
  x,
  y,
  scale = 1,
  fill = "#E49BA8",
  stroke = "#B06878",
  className,
}: {
  x: number;
  y: number;
  scale?: number;
  fill?: string;
  stroke?: string;
  className?: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M0 4.6 C-6 -0.6 -7.8 -6.2 -3.6 -8.4 C-1.5 -9.5 0 -7.5 0 -7.5 C0 -7.5 1.5 -9.5 3.6 -8.4 C7.8 -6.2 6 -0.6 0 4.6 Z"
        fill={fill}
        stroke={stroke}
        strokeWidth="1.05"
        strokeLinejoin="round"
        className={className}
      />
    </g>
  );
}

/**
 * Adorable, studio-grade kawaii vector illustration of Byte — a chubby
 * mochi-round butter-cream baby chick with low-set glossy boba eyes, warm
 * peach-pink cheeks, curly downy crown tufts, tiny rounded stubby wings & feet,
 * a soft powder-blue explorer backpack, clip-masked blinking eyelids, and
 * decoupled positioning/body/part animation layers.
 */
export function PetCharacter({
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
  walkCycleMs = 1040,
  size = 78,
  className,
}: PetCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("byte");
  const schema = COMPANION_STUDIO_SCHEMAS.byte;
  const colors = resolveCustomizationColors("byte", cfg);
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
  const bodyGradId = `byte-body-${uid}`;
  const bellyGradId = `byte-belly-${uid}`;
  const blushGradId = `byte-blush-${uid}`;
  const packGradId = `byte-pack-${uid}`;
  const beakGradId = `byte-beak-${uid}`;
  const irisGradId = `byte-iris-${uid}`;
  const wingGradId = `byte-wing-${uid}`;
  const shadowGradId = `byte-shadow-${uid}`;
  const eyeLeftClipId = `byte-eye-l-${uid}`;
  const eyeRightClipId = `byte-eye-r-${uid}`;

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
        ? Math.min(0.88, baseBlush + 0.14)
        : mood === "happy" || showHappyArcs
          ? Math.min(0.8, baseBlush + 0.08)
          : mood === "missing"
            ? Math.max(0.24, baseBlush - 0.14)
            : baseBlush;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 132 132"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="byte"
      data-animation-style="duck"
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
          <stop offset="0%" stopColor="#5A4028" stopOpacity="0.24" />
          <stop offset="68%" stopColor="#5A4028" stopOpacity="0.09" />
          <stop offset="100%" stopColor="#5A4028" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={bodyGradId} cx="42%" cy="28%" r="74%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="46%" stopColor={colors.body.value} />
          <stop offset="82%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <radialGradient id={bellyGradId} cx="50%" cy="35%" r="64%">
          <stop offset="0%" stopColor={colors.belly.value} stopOpacity="0.98" />
          <stop offset="72%" stopColor={colors.belly.value} stopOpacity="0.58" />
          <stop offset="100%" stopColor={colors.body.value} stopOpacity="0" />
        </radialGradient>

        <linearGradient id={wingGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </linearGradient>

        <radialGradient id={blushGradId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.blush.color} stopOpacity="0.92" />
          <stop offset="62%" stopColor={colors.blush.color} stopOpacity="0.46" />
          <stop offset="100%" stopColor={colors.blush.color} stopOpacity="0" />
        </radialGradient>

        <linearGradient id={packGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.accent.light} />
          <stop offset="100%" stopColor={colors.accent.value} />
        </linearGradient>

        <linearGradient id={beakGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FFB37D" />
          <stop offset="100%" stopColor="#EC844E" />
        </linearGradient>

        <radialGradient id={irisGradId} cx="50%" cy="82%" r="74%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="38%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeLeftClipId}>
          <ellipse cx="44.5" cy="64.5" rx={eyeRx} ry={eyeRy} />
        </clipPath>
        <clipPath id={eyeRightClipId}>
          <ellipse cx="79.5" cy="64.5" rx={eyeRx} ry={eyeRy} />
        </clipPath>
      </defs>

      <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />

      {/* Layer 1: Ground contact shadow responding to elevation & stride */}
      <ellipse
        className="byte-layer-shadow"
        cx="62"
        cy="114.5"
        rx="30"
        ry="5.8"
        fill={`url(#${shadowGradId})`}
      />

      {/* Layer 2: Facing wrapper keeps FX glyphs upright while mirroring direction */}
      <g className="byte-layer-facing">
        <g className="byte-layer-root">
          {/* Layer 3: Explorer backpack (shown only when selected as body accessory) */}
          {cfg.bodyAccessory === "backpack" && (
            <SharedBackpackLayer
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
          )}

          {/* Layer 4: Tiny plump stubby apricot chick feet (grounded stance-and-swing) */}
          <g
            className="byte-layer-foot-left"
            stroke="#9B5330"
            strokeWidth="1.4"
            strokeLinejoin="round"
          >
            <path
              d="M48 103.5 C46 106.5, 43.5 110.2, 46 112.6 C47.7 114.2, 50.1 112.5, 51.3 112.5 C52.7 114.2, 55.6 114, 56.2 111.5 C56.7 109.2, 55 106, 53.5 103.5 Z"
              fill="#F5A168"
            />
          </g>
          <g
            className="byte-layer-foot-right"
            stroke="#9B5330"
            strokeWidth="1.4"
            strokeLinejoin="round"
          >
            <path
              d="M70.5 103.5 C69 106, 67.3 109.2, 67.8 111.5 C68.4 114, 71.3 114.2, 72.7 112.5 C73.9 112.5, 76.3 114.2, 78 112.6 C80.5 110.2, 78 106.5, 76 103.5 Z"
              fill="#F5A168"
            />
          </g>

          {/* Layer 5: Chubby mochi-round baby-chick silhouette */}
          <g className="byte-layer-torso">
            <path
              d="M62 29 C80 29, 95 40, 100 57 C105.5 75, 102 95, 89 102.5 C80 107.5, 71 108.5, 62 108.5 C53 108.5, 44 107.5, 35 102.5 C22 95, 18.5 75, 24 57 C29 40, 44 29, 62 29 Z"
              fill={`url(#${bodyGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
            />
            <CompanionPatternOverlay
              pattern={cfg.pattern}
              anchors={schema.anchors}
              tint={colors.body.shadow}
            />
            {/* Cozy soft cream mochi belly puff */}
            <ellipse cx="62" cy="87.5" rx="26.5" ry="18.5" fill={`url(#${bellyGradId})`} />
            {/* Tiny subtle downy chest fluff scalloped line */}
            <path
              d="M55 83 Q58.5 85.8 62 83 Q65.5 85.8 69 83"
              fill="none"
              stroke={colors.body.shadow}
              strokeWidth="1.15"
              strokeLinecap="round"
              opacity="0.58"
            />
            {/* Soft blue explorer strap hugging the plump outer shoulder */}
            {cfg.bodyAccessory === "backpack" && (
              <>
                <path
                  d="M97.5 62.5 C102.2 70.5, 102.2 82.5, 96 95.5"
                  fill="none"
                  stroke={colors.accent.value}
                  strokeWidth="3.6"
                  strokeLinecap="round"
                />
                <path
                  d="M97.5 62.5 C102.2 70.5, 102.2 82.5, 96 95.5"
                  fill="none"
                  stroke={colors.accent.stroke}
                  strokeWidth="0.95"
                  strokeLinecap="round"
                />
              </>
            )}
            <SharedBodyAccessory
              bodyAccessory={cfg.bodyAccessory}
              anchors={schema.anchors}
              accent={colors.accent}
              hasStarPin={hasStarPin}
            />
            {/* Velvety crown highlight sheen */}
            <ellipse
              cx="50"
              cy="39.5"
              rx="14.5"
              ry="5"
              fill="#FFFFFF"
              opacity="0.56"
              transform="rotate(-12 50 39.5)"
            />
          </g>

          {/* Layer 6: Plump stubby little flipper-wings (under face so cheeks & eyes stay clear) */}
          <g className="byte-layer-wing-left">
            <path
              d="M27.5 71 C17.5 73.5, 13.5 82.5, 19.5 90 C23.5 94.8, 30.8 92, 33.8 84 C35.5 79, 32.5 72, 27.5 71 Z"
              fill={`url(#${wingGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.55"
              strokeLinejoin="round"
            />
            <path
              d="M22.5 83.2 C24.5 86.2, 27.2 86.8, 29.5 84.5"
              fill="none"
              stroke={colors.body.shadow}
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </g>
          <g className="byte-layer-wing-right">
            <path
              d="M96.5 71 C106.5 73.5, 110.5 82.5, 104.5 90 C100.5 94.8, 93.2 92, 90.2 84 C88.5 79, 91.5 72, 96.5 71 Z"
              fill={`url(#${wingGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.55"
              strokeLinejoin="round"
            />
            <path
              d="M101.5 83.2 C99.5 86.2, 96.8 86.8, 94.5 84.5"
              fill="none"
              stroke={colors.body.shadow}
              strokeWidth="1.15"
              strokeLinecap="round"
            />
          </g>

          {/* Layer 7: Round baby head & sweet Kindchenschema features */}
          <g className="byte-layer-head">
            {/* Two tiny plump curly baby-chick crown tufts (no rabbit-ear V!) */}
            <g
              className="byte-layer-tufts"
              stroke={colors.body.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            >
              {/* Larger gentle right-leaning curl */}
              <path
                d="M57 29.5 C56.5 22, 62.5 16.5, 67.5 18.5 C71 19.8, 69.5 24, 65.5 24.5 C63.5 24.8, 63 27.5, 63.2 29.5 Z"
                fill={colors.body.value}
              />
              {/* Tiny companion fluff puff */}
              <path
                d="M54 30 C51 25.5, 52.5 21, 56 21.8 C58.5 22.4, 59 26.2, 58.5 29.6 Z"
                fill={colors.body.shadow}
              />
            </g>

            {/* Head accessory (supports unlocked Grad Cap or Studio headwear) */}
            <HeadAccessoryLayer
              headAccessory={effectiveHead}
              anchors={schema.anchors}
              accent={colors.accent}
            />

            {/* Cozy rosy strawberry-peach mochi cheeks tucked below eyes */}
            <g className="byte-layer-cheeks" opacity={blushOpacity}>
              <ellipse cx="35" cy="73.5" rx="8.8" ry="5.1" fill={`url(#${blushGradId})`} />
              <ellipse cx="89" cy="73.5" rx="8.8" ry="5.1" fill={`url(#${blushGradId})`} />
              {(mood === "happy" || mood === "excited" || isReacting || smileEyes) && (
                <g stroke="#F07D89" strokeWidth="0.9" strokeLinecap="round" opacity="0.45">
                  <line x1="31.5" y1="74.6" x2="33" y2="72.5" />
                  <line x1="35" y1="74.9" x2="36.5" y2="72.8" />
                  <line x1="87.5" y1="74.9" x2="89" y2="72.8" />
                  <line x1="91" y1="74.6" x2="92.5" y2="72.5" />
                </g>
              )}
            </g>

            {/* Tender subtle brows only for missing / thinking */}
            {mood === "missing" && (
              <g
                stroke="#7C5A3E"
                strokeWidth="1.55"
                fill="none"
                strokeLinecap="round"
                opacity="0.8"
              >
                <path d="M36.5 52.8 Q42 50 47.8 52" />
                <path d="M76.2 52 Q82 50 87.5 52.8" />
              </g>
            )}
            {mood === "thinking" && (
              <g
                stroke="#7C5A3E"
                strokeWidth="1.55"
                fill="none"
                strokeLinecap="round"
                opacity="0.78"
              >
                <path d="M37.5 53.2 Q43 52.5 48 53.2" />
                <path d="M75.5 51.5 Q81 48.5 87 51.2" />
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

            {/* Layer 8: Low-set plump glossy boba eyes with clip-masked blinking eyelids */}
            {showHappyArcs ? (
              <g stroke="#34231C" strokeWidth="2.6" fill="none" strokeLinecap="round">
                <path d="M37.5 66 Q44.5 58 51.5 66" />
                <path d="M72.5 66 Q79.5 58 86.5 66" />
              </g>
            ) : (
              <g>
                {/* Left Eye */}
                <g className="byte-layer-eye-left">
                  <g clipPath={`url(#${eyeLeftClipId})`}>
                    <ellipse
                      cx="44.5"
                      cy="64.5"
                      rx={eyeRx}
                      ry={eyeRy}
                      fill={`url(#${irisGradId})`}
                    />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="44.5"
                        cy="63.9"
                        rx={4.9 * eyeFactor}
                        ry={5.2 * eyeFactor}
                        fill="#17100E"
                      />
                      {/* Plump sparkling primary catchlight */}
                      <ellipse
                        cx="41.4"
                        cy="60.4"
                        rx="3.05"
                        ry="3.35"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 41.4 60.4)"
                      />
                      {/* Tiny crisp secondary twinkle */}
                      <circle cx="48.0" cy="67.5" r="1.35" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={44.5} cy={64.5} />}
                      {/* Soft bottom glassy bounce light */}
                      <path
                        d="M40.8 69.5 Q44.5 71.2 48.2 69.5"
                        fill="none"
                        stroke={colors.iris.glow}
                        strokeWidth="1.2"
                        strokeLinecap="round"
                        opacity="0.45"
                      />
                    </g>

                    {mood === "excited" && (
                      <circle cx="47.2" cy="60.5" r="1.05" fill="#FFF3A8" opacity="0.95" />
                    )}

                    {mood === "missing" && (
                      <path
                        d="M35.5 67.8 Q44.5 74.2 53.5 67.8 L53.5 75 L35.5 75 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}

                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M33.5 44 L55.5 44 L55.5 65 Q44.5 70 33.5 65 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M36 65 Q44.5 69.5 53 65"
                        fill="none"
                        stroke="#34231C"
                        strokeWidth="2.15"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M33.5 65 Q44.5 70 55.5 65 L55.5 77 L33.5 77 Z"
                        fill={colors.body.value}
                      />
                    </g>
                  </g>

                  {cfg.eyelashes && (
                    <path
                      d="M35.8 60 Q39.5 55.2 45 55.5"
                      fill="none"
                      stroke="#34231C"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  )}
                  {mood === "missing" && (
                    <path
                      d="M39 70.6 C37.2 73.2, 37.2 75.5, 39.1 75.5 C41 75.5, 40.8 73.2, 39 70.6 Z"
                      fill="#9BC8EE"
                      opacity="0.92"
                      className="byte-tear-drop"
                    />
                  )}
                </g>

                {/* Right Eye */}
                <g className="byte-layer-eye-right">
                  <g clipPath={`url(#${eyeRightClipId})`}>
                    <ellipse
                      cx="79.5"
                      cy="64.5"
                      rx={eyeRx}
                      ry={eyeRy}
                      fill={`url(#${irisGradId})`}
                    />
                    <g className="byte-eye-gaze" data-gaze={eyeGaze}>
                      <ellipse
                        cx="79.5"
                        cy="63.9"
                        rx={4.9 * eyeFactor}
                        ry={5.2 * eyeFactor}
                        fill="#17100E"
                      />
                      <ellipse
                        cx="76.4"
                        cy="60.4"
                        rx="3.05"
                        ry="3.35"
                        fill="#FFFFFF"
                        opacity="0.98"
                        transform="rotate(-14 76.4 60.4)"
                      />
                      <circle cx="83.0" cy="67.5" r="1.35" fill="#FFFFFF" opacity="0.92" />
                      {cfg.eyeStyle === "sparkly" && <SparklyEyeAccent cx={79.5} cy={64.5} />}
                      <path
                        d="M75.8 69.5 Q79.5 71.2 83.2 69.5"
                        fill="none"
                        stroke={colors.iris.glow}
                        strokeWidth="1.2"
                        strokeLinecap="round"
                        opacity="0.45"
                      />
                    </g>

                    {mood === "excited" && (
                      <circle cx="82.2" cy="60.5" r="1.05" fill="#FFF3A8" opacity="0.95" />
                    )}

                    {mood === "missing" && (
                      <path
                        d="M70.5 67.8 Q79.5 74.2 88.5 67.8 L88.5 75 L70.5 75 Z"
                        fill="#BEE0FA"
                        opacity="0.72"
                      />
                    )}

                    <g className="byte-layer-eyelid-top">
                      <path
                        d="M68.5 44 L90.5 44 L90.5 65 Q79.5 70 68.5 65 Z"
                        fill={colors.body.value}
                      />
                      <path
                        d="M71 65 Q79.5 69.5 88 65"
                        fill="none"
                        stroke="#34231C"
                        strokeWidth="2.15"
                        strokeLinecap="round"
                      />
                    </g>
                    <g className="byte-layer-eyelid-bottom">
                      <path
                        d="M68.5 65 Q79.5 70 90.5 65 L90.5 77 L68.5 77 Z"
                        fill={colors.body.value}
                      />
                    </g>
                  </g>

                  {cfg.eyelashes && (
                    <path
                      d="M88.2 60 Q84.5 55.2 79 55.5"
                      fill="none"
                      stroke="#34231C"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  )}
                </g>
              </g>
            )}

            <FaceAccessoryLayer faceAccessory={cfg.faceAccessory} anchors={schema.anchors} />

            {/* Layer 9: Tiny plump sweet apricot-peach chick beak nestled between the eyes */}
            <g className="byte-layer-beak">
              {mood === "excited" || isReacting ? (
                <g>
                  <path
                    d="M55.6 66.2 Q62 61.5 68.4 66.2 Q67.2 74.5 62 75.2 Q56.8 74.5 55.6 66.2 Z"
                    fill="#F2945B"
                    stroke="#9B5330"
                    strokeWidth="1.25"
                    strokeLinejoin="round"
                  />
                  <path d="M58 68.1 Q62 73.2 66 68.1 Z" fill="#D46676" />
                  <ellipse cx="62" cy="71.6" rx="2.7" ry="1.45" fill="#FFACB5" />
                </g>
              ) : mood === "sleepy" ? (
                <g className="byte-yawn-mouth">
                  <ellipse
                    cx="62"
                    cy="69.8"
                    rx="3.4"
                    ry="4"
                    fill="#F0945C"
                    stroke="#9B5330"
                    strokeWidth="1.15"
                  />
                  <ellipse cx="62" cy="70.4" rx="1.9" ry="2.2" fill="#B85665" />
                </g>
              ) : mood === "missing" ? (
                <g>
                  <path
                    d="M56.5 68.8 Q62 64.2 67.5 68.8 Q62 72.2 56.5 68.8 Z"
                    fill={`url(#${beakGradId})`}
                    stroke="#9B5330"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M58.8 69.7 Q62 67.9 65.2 69.7"
                    fill="none"
                    stroke="#9B5330"
                    strokeWidth="1.05"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <g>
                  <path
                    d="M56 66.8 C57.2 62.6, 66.8 62.6, 68 66.8 C68.5 69.2, 65.5 72.4, 62 72.4 C58.5 72.4, 55.5 69.2, 56 66.8 Z"
                    fill={`url(#${beakGradId})`}
                    stroke="#9B5330"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M58.4 67.7 Q62 69.8 65.6 67.7"
                    fill="none"
                    stroke="#9B5330"
                    strokeWidth="1.05"
                    strokeLinecap="round"
                  />
                  {/* Soft tiny glossy highlight pill on upper bill */}
                  <ellipse cx="60.4" cy="65.6" rx="1.9" ry="0.85" fill="#FFE0C2" opacity="0.82" />
                </g>
              )}
            </g>
          </g>
        </g>
      </g>

      {/* Layer 11: Restrained upright mood & celebration accents */}
      <EffectAccessoryLayer effect={cfg.effectAccessory} accentColor={colors.accent.value} />
      <g className="byte-layer-fx">
        {(mood === "excited" || isReacting) && (
          <g>
            <SubtleSparkle x={16} y={38} scale={1.0} fill="#F2BE4A" className="byte-sparkle" />
            <SubtleSparkle
              x={110}
              y={32}
              scale={1.02}
              fill="#7FA9DB"
              className="byte-sparkle byte-sparkle-delay"
            />
            {mood === "excited" && (
              <SubtleHeart x={18} y={70} scale={0.84} className="byte-float-heart-fx" />
            )}
            {mood === "excited" && hasSparkleBurst && (
              <SubtleSparkle
                x={106}
                y={19}
                scale={0.9}
                fill="#EE9963"
                className="byte-sparkle-spin"
              />
            )}
          </g>
        )}

        {mood === "sleepy" && (
          <g fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="600" fill="#7B879B">
            <text x="98" y="45" fontSize="12" className="byte-zzz-1">
              z
            </text>
            <text x="108" y="32" fontSize="16" className="byte-zzz-2">
              Z
            </text>
          </g>
        )}

        {mood === "missing" && <SubtleHeart x={104} y={35} scale={0.96} className="byte-heart" />}

        {mood === "thinking" && (
          <g>
            <circle
              cx="100"
              cy="46"
              r="2.6"
              fill="#E2E8F0"
              stroke="#64748B"
              strokeWidth="1.05"
              className="byte-thought-dot"
            />
            <circle
              cx="107"
              cy="37"
              r="4.2"
              fill="#F1F5F9"
              stroke="#64748B"
              strokeWidth="1.05"
              className="byte-thought-dot byte-thought-dot-2"
            />
            <circle
              cx="115.5"
              cy="27"
              r="6.4"
              fill="#FFFFFF"
              stroke="#64748B"
              strokeWidth="1.05"
              className="byte-thought-dot byte-thought-dot-3"
            />
            <circle
              cx="113.4"
              cy="27"
              r="1"
              fill="#64748B"
              className="byte-thought-dot byte-thought-dot-3"
            />
            <circle
              cx="115.5"
              cy="27"
              r="1"
              fill="#64748B"
              className="byte-thought-dot byte-thought-dot-3"
            />
            <circle
              cx="117.6"
              cy="27"
              r="1"
              fill="#64748B"
              className="byte-thought-dot byte-thought-dot-3"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
