import { useId, useRef } from "react";
import {
  COMPANION_STUDIO_SCHEMAS,
  EYE_SCALE_FACTORS,
  getDefaultCustomization,
  resolveCustomizationColors,
} from "@/lib/pet/companion-customization";
import { useLivingBehavior } from "@/lib/pet/useLivingBehavior";
import { cn } from "@/lib/utils";
import { AuraBackLayer, EffectAccessoryLayer } from "./CustomizationLayers";
import {
  CompanionGradCap,
  CompanionHeart,
  CompanionSparkle,
  type CompanionCharacterProps,
} from "./types";

/**
 * Rex — a bulky, powerful, majestic young alpha wolf with broad barrel-chested
 * timber-wolf anatomy, lush layered silver/charcoal/cream fur coat flowing seamlessly
 * around the shoulders and chest, four stout muscular legs with wide paws, plush
 * extra-thick bushy tail, customizable ear detail, strong muzzle, and piercing eyes.
 */
export function RexCharacter({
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
  walkCycleMs = 920,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("rex");
  const schema = COMPANION_STUDIO_SCHEMAS.rex;
  const colors = resolveCustomizationColors("rex", cfg);
  const eyeFactor = EYE_SCALE_FACTORS[cfg.eyeScale].factor;
  const earDetail = cfg.earDetail ?? "tufted";
  const effectiveHead =
    cfg.headAccessory !== "none"
      ? cfg.headAccessory
      : accessory === "grad-cap"
        ? "grad-cap"
        : "none";

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const furGradId = `rex-fur-${uid}`;
  const furDarkGradId = `rex-fur-dk-${uid}`;
  const creamGradId = `rex-cream-${uid}`;
  const maneGradId = `rex-mane-${uid}`;
  const irisGradId = `rex-iris-${uid}`;
  const shadowGradId = `rex-shadow-${uid}`;
  const eyeClipId = `rex-eye-${uid}`;

  const isBlinking = !isDragging && blinkPhase === "closed";
  const isExcited = mood === "excited" || isReacting;

  const eyeShiftX =
    mood === "thinking"
      ? 1.3
      : motion === "curious" && lookDirection === "left"
        ? -1.2
        : motion === "curious" && lookDirection === "right"
          ? 1.2
          : quirk === "look-left"
            ? -1.1
            : quirk === "look-right"
              ? 1.1
              : 0;
  const eyeShiftY = isDragging || (motion === "curious" && lookDirection === "up") ? -1 : 0;

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 180 180"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      data-companion="rex"
      data-animation-style="wolf"
      data-anim-personality={cfg.animationPersonality}
      data-ear-detail={earDetail}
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
          <stop offset="0%" stopColor="#1B2533" stopOpacity="0.3" />
          <stop offset="68%" stopColor="#1B2533" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#1B2533" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={furGradId} cx="40%" cy="24%" r="82%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="52%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <linearGradient id={furDarkGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.outline} />
        </linearGradient>

        <linearGradient id={creamGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.belly.value} />
          <stop offset="100%" stopColor={colors.body.highlight} />
        </linearGradient>

        <linearGradient id={maneGradId} x1="25%" y1="0%" x2="75%" y2="100%">
          <stop offset="0%" stopColor={colors.belly.value} />
          <stop offset="58%" stopColor={colors.body.highlight} />
          <stop offset="100%" stopColor={colors.body.value} />
        </linearGradient>

        <radialGradient id={irisGradId} cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="58%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeClipId}>
          <path
            d={`M${128 - 5.2 * eyeFactor} 56.5 Q134 ${50.2 - 1.2 * eyeFactor} ${142.5 + 3.2 * eyeFactor} 54.4 Q141.5 ${59.6 + 1.2 * eyeFactor} 134 60.4 Q129.6 59.8 ${128 - 5.2 * eyeFactor} 56.5 Z`}
          />
        </clipPath>
      </defs>

      <g transform="translate(28 24) scale(0.95)">
        <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />
      </g>

      {/* Wide grounded shadow matching bulky direwolf stance */}
      <ellipse
        className="byte-layer-shadow wolf-shadow"
        cx="89"
        cy="151"
        rx="54"
        ry="7.2"
        fill={`url(#${shadowGradId})`}
      />

      <g className="byte-layer-facing wolf-facing">
        <g className="byte-layer-root wolf-root">
          {/* 1. Extra-Thick Plush Bushy Alpha Tail */}
          <g className="wolf-tail">
            <path
              d="M58 84 C34 80, 18 68, 12 46 C8 64, 7 82, 16 96 C12 103, 20 112, 32 109 C44 116, 58 109, 64 98 Z"
              fill={`url(#${furDarkGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Lush mid silver fur plumes sweeping softly */}
            <path
              d="M52 89 C37 86, 26 78, 18 64 C20 74, 21 82, 16 88 C22 96, 28 102, 37 104 L42 108 C50 107, 56 101, 60 95 Z"
              fill={`url(#${furGradId})`}
            />
            {/* Soft full cream tail tip */}
            <path
              d="M12 46 C15 58, 22 68, 32 74 L24 78 C18 73, 13 65, 11 56 Z"
              fill={colors.belly.value}
            />
          </g>

          {/* 2. Far Heavy Muscular Legs */}
          <g className="wolf-leg-back-far">
            <path
              d="M62 94 C54 108, 60 123, 70 128 L66 141 L58 144 C56 149, 61 150, 77 150 C85 150, 87 144, 79 138 L82 121 C89 112, 86 96, 75 91 Z"
              fill={`url(#${furDarkGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </g>
          <g className="wolf-leg-front-far">
            <path
              d="M106 90 L114 128 L116 140 C120 143, 122 150, 110 150 C102 150, 99 145, 105 138 L103 118 L96 94 Z"
              fill={`url(#${furDarkGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          </g>

          {/* 3. Massive Broad-Chested Muscular Alpha Wolf Torso + Lush Flowing Back Coat */}
          <g className="wolf-torso">
            <path
              d="M42 90 C44 70, 68 62, 98 62 C118 62, 135 72, 134 94 C132 112, 118 122, 100 123 C82 124, 68 116, 56 112 C44 108, 40 100, 42 90 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.95"
              strokeLinejoin="round"
            />
            {/* Plush cream underbelly & rib fluff */}
            <path
              d="M58 110 C72 116, 86 122, 106 120 L114 104 C98 108, 76 106, 58 98 Z"
              fill={`url(#${creamGradId})`}
            />
            {/* Thick layered curved charcoal dorsal coat sweeping back-to-shoulder */}
            <path
              d="M46 82 C54 71, 64 68, 70 72 C76 63, 88 61, 94 67 C102 58, 116 58, 124 68 C110 74, 96 76, 86 80 C74 84, 58 88, 46 90 Z"
              fill={colors.body.outline}
              opacity="0.48"
            />
            {/* Flowing secondary layered fur tufts along flank */}
            <path
              d="M56 90 C68 83, 82 80, 94 84 C84 89, 72 93, 60 96 Z"
              fill={colors.body.shadow}
              opacity="0.28"
            />
            <path
              d="M66 96 C78 90, 90 88, 100 92"
              fill="none"
              stroke={colors.body.highlight}
              strokeWidth="2.2"
              strokeLinecap="round"
              opacity="0.5"
            />
            {cfg.pattern === "spots" && (
              <g fill={colors.body.outline} opacity="0.22">
                <circle cx="68" cy="86" r="3.6" />
                <circle cx="82" cy="81" r="4" />
                <circle cx="96" cy="88" r="3.2" />
                <circle cx="78" cy="96" r="3" />
              </g>
            )}
            {cfg.pattern === "patches" && (
              <g fill={colors.body.outline} opacity="0.28">
                <ellipse cx="74" cy="84" rx="12" ry="6" transform="rotate(-10 74 84)" />
                <ellipse cx="97" cy="91" rx="9" ry="5.5" transform="rotate(8 97 91)" />
              </g>
            )}
          </g>

          {/* 4. Bulky Muscular Near Legs (wide haunches, thick feathering & big sturdy paws) */}
          <g className="wolf-leg-back-near">
            <path
              d="M44 86 C34 99, 36 116, 48 124 L42 130 L56 132 L52 141 L44 144 C42 149, 48 150, 64 150 C73 150, 76 144, 67 137 L69 119 C77 108, 76 89, 63 83 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M50 135 L46 144 C48 148, 54 149, 63 149 C70 149, 71 144, 65 138 L64 134 Z"
              fill={`url(#${creamGradId})`}
            />
            <path
              d="M54 149 L54 145 M61 149 L61 145"
              stroke={colors.body.outline}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>
          <g className="wolf-leg-front-near">
            <path
              d="M87 82 C88 96, 88 114, 88 128 L82 134 L89 138 L88 142 C83 145, 85 150, 102 150 C112 150, 115 144, 106 136 L106 112 C115 98, 115 84, 106 79 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <path
              d="M91 132 L89 142 C86 145, 90 149, 101 149 C109 149, 110 144, 104 138 L104 131 Z"
              fill={`url(#${creamGradId})`}
            />
            <path
              d="M95 149 L95 145 M102 149 L102 145"
              stroke={colors.body.outline}
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </g>

          {/* 5. Seamless Broad Alpha Shoulder & Chest Mane (wraps naturally into torso & neck!) */}
          <g className="wolf-mane">
            {/* Outer thick charcoal-silver shoulder mantle */}
            <path
              d="M84 72 C92 58, 112 56, 128 66 C138 74, 141 84, 134 90 C140 96, 136 106, 126 106 C128 114, 120 124, 110 116 C106 124, 96 122, 92 110 C84 114, 79 102, 84 94 C78 88, 79 78, 84 72 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.85"
              strokeLinejoin="round"
            />
            {/* Soft mid layered silver-cream chest ruff */}
            <path
              d="M96 68 C110 64, 126 68, 134 80 C130 85, 134 95, 124 98 C126 107, 118 114, 109 106 C105 113, 97 109, 95 99 C88 100, 86 90, 92 84 Z"
              fill={`url(#${maneGradId})`}
            />
            {/* Bright plush inner chest fur highlight */}
            <path
              d="M110 72 C122 72, 130 78, 130 88 C124 92, 126 102, 116 102 C110 108, 104 100, 104 90 C102 82, 104 75, 110 72 Z"
              fill={colors.belly.value}
              opacity="0.92"
            />
          </g>

          {/* Optional Fitted Alpha Wolf Gear */}
          {cfg.bodyAccessory === "bandana" && (
            <g>
              <path
                d="M92 78 Q114 89 135 79 L131 92 L114 106 L97 90 Z"
                fill={colors.accent.value}
                stroke={colors.accent.stroke}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M95 79 L80 76 L85 86 L95 85 Z"
                fill={colors.accent.light}
                stroke={colors.accent.stroke}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </g>
          )}
          {cfg.bodyAccessory === "scarf" && (
            <g>
              <path
                d="M90 79 C108 90, 124 90, 137 78 L134 89 C121 98, 104 98, 89 89 Z"
                fill={colors.accent.value}
                stroke={colors.accent.stroke}
                strokeWidth="1.5"
                strokeLinejoin="round"
              />
              <path
                d="M95 86 C82 94, 72 90, 64 98 L71 106 C80 98, 89 100, 100 92 Z"
                fill={colors.accent.light}
                stroke={colors.accent.stroke}
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
            </g>
          )}
          {cfg.bodyAccessory === "hoodie" && (
            <g>
              <path
                d="M66 72 C84 62, 106 65, 120 74 L112 98 C94 104, 76 102, 62 94 Z"
                fill={colors.accent.value}
                stroke={colors.accent.stroke}
                strokeWidth="1.65"
                strokeLinejoin="round"
              />
              <path
                d="M88 66 C78 56, 70 61, 74 74 L94 78 Z"
                fill={colors.accent.light}
                stroke={colors.accent.stroke}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
              <path
                d="M108 77 L111 92 M115 76 L118 89"
                stroke="#FFFDF6"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* 6. Broad Powerful Alpha Wolf Head, Thick Cheek Ruffs & Sturdy Muzzle */}
          <g className="wolf-head">
            <g className="wolf-ears">
              {/* Far ear recessed slightly behind broad forehead */}
              <path
                d="M124 44 C126 30, 128 22, 132 19 C137 24, 141 34, 142 44 Z"
                fill={`url(#${furDarkGradId})`}
                stroke={colors.body.outline}
                strokeWidth="1.6"
                strokeLinejoin="round"
              />
              <path d="M129 39 L132 26 L137 39 Z" fill={colors.belly.value} opacity="0.6" />

              {/* Broad sturdy near ear (classic / tufted / notched) */}
              {earDetail === "notched" ? (
                <path
                  d="M104 46 C105 30, 109 18, 114 14 L120 26 L125 23 C128 31, 130 38, 131 45 Z"
                  fill={`url(#${furGradId})`}
                  stroke={colors.body.outline}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              ) : earDetail === "tufted" ? (
                <path
                  d="M102 47 C103 31, 107 20, 108 13 L114 17 L116 9 L121 19 C126 28, 129 36, 131 46 Z"
                  fill={`url(#${furGradId})`}
                  stroke={colors.body.outline}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              ) : (
                <path
                  d="M104 46 C105 30, 109 19, 114 15 C121 24, 127 34, 130 45 Z"
                  fill={`url(#${furGradId})`}
                  stroke={colors.body.outline}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
              )}
              <path
                d="M110 43 C111 33, 113 26, 115 23 C120 29, 123 36, 125 42 Z"
                fill={`url(#${creamGradId})`}
                stroke={colors.body.outline}
                strokeWidth="1"
                opacity="0.94"
              />
            </g>

            {/* Strong Broad Wolf Cranium & Full Sturdy Muzzle (zero skinny jackal snout!) */}
            <path
              d="M101 52 C104 38, 122 35, 138 43 L149 48 L164 51 C169 53, 169 61, 163 64 L144 68 L128 73 L106 72 L96 66 L104 60 Z"
              fill={`url(#${furGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Thick dark charcoal crown/forehead wolf marking */}
            <path
              d="M108 42 C119 38, 133 41, 144 49 L132 52 L111 51 Z"
              fill={colors.body.outline}
              opacity="0.34"
            />
            {/* Full heavy cream lower muzzle & strong jaw */}
            <path
              d={
                isExcited
                  ? "M125 60 L162 60 L158 75 C150 78, 136 77, 123 70 Z"
                  : mood === "sleepy"
                    ? "M125 60 L161 60 L157 70 C148 73, 135 72, 123 68 Z"
                    : "M125 59 L163 59 L159 69 C149 72, 136 71, 123 67 Z"
              }
              fill={`url(#${creamGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            {isExcited ? (
              <g>
                <path d="M136 62 L160 63 L156 71 L136 67 Z" fill="#632D35" />
                <path d="M147 62.5 L149.5 67 L152 62.8 Z" fill="#FFFDF6" />
              </g>
            ) : (
              <path
                d="M136 62.5 Q149 65 161 62"
                fill="none"
                stroke={colors.body.outline}
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            )}

            {/* Thick Plush Layered Cheek Fur Ruffs merging seamlessly into massive mane */}
            <path
              d="M112 52 C102 53, 94 55, 92 59 C96 62, 92 67, 89 70 C97 72, 100 76, 100 80 C112 78, 124 76, 130 68 Z"
              fill={`url(#${creamGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M113 57 C106 58, 100 60, 99 64 C103 66, 101 70, 100 73 C108 72, 115 71, 120 67 Z"
              fill={colors.body.highlight}
              opacity="0.72"
            />

            {/* Broad textured dark wolf nose */}
            <path
              d="M160 51 C165 50.5, 169 53, 167 57 C165 60, 159.5 59.5, 158.5 56 C158 53.5, 158.5 52, 160 51 Z"
              fill="#1E2633"
            />
            <ellipse cx="164" cy="53.5" rx="1.8" ry="0.9" fill="#8EA2BA" opacity="0.82" />

            {/* Deep-Set Sharp Intelligent Alpha Wolf Eye */}
            <g>
              <g clipPath={`url(#${eyeClipId})`}>
                <path
                  d={`M${128 - 5.2 * eyeFactor} 56.5 Q134 ${50.2 - 1.2 * eyeFactor} ${142.5 + 3.2 * eyeFactor} 54.4 Q141.5 ${59.6 + 1.2 * eyeFactor} 134 60.4 Q129.6 59.8 ${128 - 5.2 * eyeFactor} 56.5 Z`}
                  fill={`url(#${irisGradId})`}
                />
                <g transform={`translate(${eyeShiftX} ${eyeShiftY})`}>
                  <circle cx="136.5" cy="55.8" r="3" fill="#0F141D" />
                  <circle cx="134.8" cy="54" r="1.4" fill="#FFFFFF" opacity="0.96" />
                </g>
                <g className="byte-layer-eyelid-top">
                  <path d="M120 42 L149 42 L149 56.8 L120 56.8 Z" fill={colors.body.value} />
                  <path
                    d="M122 56.7 L145 56.7"
                    stroke={colors.body.outline}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </g>
                <g className="byte-layer-eyelid-bottom">
                  <path d="M120 56.8 L149 56.8 L149 65 L120 65 Z" fill={colors.belly.value} />
                </g>
              </g>
              {/* Thick bold charcoal lupine brow ridge */}
              <path
                d={
                  mood === "missing"
                    ? "M124 54.2 Q134 51 144 49.5"
                    : mood === "sleepy"
                      ? "M124 53.6 Q134 54 144 54.8"
                      : "M122 50.2 Q133 49 145 54.2"
                }
                fill="none"
                stroke={colors.body.outline}
                strokeWidth="2.6"
                strokeLinecap="round"
              />
              {mood === "missing" && (
                <path
                  d="M132 60 C130.6 62, 130.6 64.2, 132.2 64.2 C133.8 64.2, 133.6 62, 132 60 Z"
                  fill="#9BC8EE"
                  opacity="0.9"
                  className="byte-tear-drop"
                />
              )}
            </g>

            {/* Optional Head Accessories cleanly positioned between ears */}
            {effectiveHead === "grad-cap" && (
              <CompanionGradCap x={schema.anchors.headX} y={schema.anchors.headY} rotate={-6} />
            )}
            {effectiveHead === "crown" && (
              <g
                transform={`translate(${schema.anchors.headX} ${schema.anchors.headY + 5}) rotate(-6)`}
              >
                <path
                  d="M-11 5 L-13 -6 L-6 -1 L0 -10 L6 -1 L13 -6 L11 5 Z"
                  fill="#F4CB59"
                  stroke="#7D5812"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="1.2" r="1.7" fill="#4A86C8" />
              </g>
            )}
          </g>
        </g>
      </g>

      <g transform="translate(28 24) scale(0.95)">
        <EffectAccessoryLayer effect={cfg.effectAccessory} accentColor={colors.accent.value} />
      </g>
      <g className="byte-layer-fx">
        {isExcited && (
          <g>
            <CompanionSparkle
              x={22}
              y={36}
              scale={1.0}
              fill={colors.accent.value}
              className="byte-sparkle"
            />
            <CompanionSparkle
              x={156}
              y={32}
              scale={1.02}
              fill="#FBB040"
              className="byte-sparkle byte-sparkle-delay"
            />
            {mood === "excited" && hasSparkleBurst && (
              <CompanionSparkle
                x={146}
                y={16}
                scale={0.9}
                fill="#A8C9EC"
                className="byte-sparkle-spin"
              />
            )}
          </g>
        )}
        {mood === "sleepy" && (
          <g fontFamily="ui-sans-serif, system-ui, sans-serif" fontWeight="600" fill="#7B879B">
            <text x="148" y="42" fontSize="13" className="byte-zzz-1">
              z
            </text>
            <text x="159" y="28" fontSize="18" className="byte-zzz-2">
              Z
            </text>
          </g>
        )}
        {mood === "missing" && <CompanionHeart x={152} y={32} scale={1.0} className="byte-heart" />}
        {mood === "thinking" && (
          <g>
            <circle
              cx="148"
              cy="44"
              r="3"
              fill="#E2E8F0"
              stroke="#64748B"
              strokeWidth="1.1"
              className="byte-thought-dot"
            />
            <circle
              cx="156"
              cy="34"
              r="4.5"
              fill="#F1F5F9"
              stroke="#64748B"
              strokeWidth="1.1"
              className="byte-thought-dot byte-thought-dot-2"
            />
            <circle
              cx="166"
              cy="22"
              r="6.8"
              fill="#FFFFFF"
              stroke="#64748B"
              strokeWidth="1.1"
              className="byte-thought-dot byte-thought-dot-3"
            />
          </g>
        )}
      </g>
    </svg>
  );
}
