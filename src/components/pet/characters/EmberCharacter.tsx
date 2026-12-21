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
 * Ember — a bulky, muscular, noble young fantasy dragon with full-body quadruped
 * anatomy: broad barreled chest, seamless arched neck, four stout clawed limbs,
 * thick muscular spade tail, sculpted veined fantasy wings with integrated wrist
 * claws, customizable horns, fierce glowing slit eye, and controlled ember breath.
 */
export function EmberCharacter({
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
  walkCycleMs = 980,
  size = 78,
  className,
}: CompanionCharacterProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const { blinkPhase, quirk, paused } = useLivingBehavior(mood, !isDragging, svgRef, reducedMotion);

  const cfg = customization ?? getDefaultCustomization("ember");
  const schema = COMPANION_STUDIO_SCHEMAS.ember;
  const colors = resolveCustomizationColors("ember", cfg);
  const eyeFactor = EYE_SCALE_FACTORS[cfg.eyeScale].factor;
  const hornStyle = cfg.hornStyle ?? "curved";
  const effectiveHead =
    cfg.headAccessory !== "none"
      ? cfg.headAccessory
      : accessory === "grad-cap"
        ? "grad-cap"
        : "none";

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const scaleGradId = `ember-scale-${uid}`;
  const scaleDarkGradId = `ember-scale-dk-${uid}`;
  const bellyGradId = `ember-belly-${uid}`;
  const wingMemNearId = `ember-mem-near-${uid}`;
  const wingMemFarId = `ember-mem-far-${uid}`;
  const hornGradId = `ember-horn-${uid}`;
  const flameGradId = `ember-flame-${uid}`;
  const irisGradId = `ember-iris-${uid}`;
  const shadowGradId = `ember-shadow-${uid}`;
  const eyeClipId = `ember-eye-${uid}`;

  const isBlinking = !isDragging && blinkPhase === "closed";
  const isRoaring = mood === "excited" || isReacting;
  const isFlying = motion === "hovering" || motion === "taking_off" || motion === "landing";

  const eyeShiftX =
    mood === "thinking"
      ? 1.4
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
      data-companion="ember"
      data-animation-style="dragon"
      data-anim-personality={cfg.animationPersonality}
      data-horn-style={hornStyle}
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
          <stop offset="0%" stopColor="#0E241C" stopOpacity="0.3" />
          <stop offset="68%" stopColor="#0E241C" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#0E241C" stopOpacity="0" />
        </radialGradient>

        <radialGradient id={scaleGradId} cx="38%" cy="22%" r="82%">
          <stop offset="0%" stopColor={colors.body.highlight} />
          <stop offset="48%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.shadow} />
        </radialGradient>

        <linearGradient id={scaleDarkGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={colors.body.value} />
          <stop offset="100%" stopColor={colors.body.outline} />
        </linearGradient>

        <linearGradient id={bellyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.belly.value} />
          <stop offset="100%" stopColor="#CBB27A" />
        </linearGradient>

        <linearGradient id={wingMemNearId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.accent.light} stopOpacity="0.96" />
          <stop offset="56%" stopColor={colors.accent.value} stopOpacity="0.92" />
          <stop offset="100%" stopColor={colors.accent.stroke} stopOpacity="0.96" />
        </linearGradient>

        <linearGradient id={wingMemFarId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={colors.accent.value} stopOpacity="0.82" />
          <stop offset="100%" stopColor={colors.body.outline} stopOpacity="0.92" />
        </linearGradient>

        <linearGradient id={hornGradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#FAF0D7" />
          <stop offset="55%" stopColor="#C9B086" />
          <stop offset="100%" stopColor="#5C4A36" />
        </linearGradient>

        <linearGradient id={flameGradId} x1="0%" y1="50%" x2="100%" y2="50%">
          <stop offset="0%" stopColor="#FFF7B8" />
          <stop offset="38%" stopColor="#FBB040" />
          <stop offset="82%" stopColor="#E65A2E" />
          <stop offset="100%" stopColor="#E65A2E" stopOpacity="0" />
        </linearGradient>

        <radialGradient id={irisGradId} cx="50%" cy="55%" r="60%">
          <stop offset="0%" stopColor={colors.iris.glow} />
          <stop offset="55%" stopColor={colors.iris.mid} />
          <stop offset="100%" stopColor={colors.iris.top} />
        </radialGradient>

        <clipPath id={eyeClipId}>
          <path
            d={`M${129 - 6.8 * eyeFactor} 58.5 Q134 ${50.8 - 1.5 * eyeFactor} ${143.5 + 3.5 * eyeFactor} 55 Q142.5 ${61.2 + 1.2 * eyeFactor} 134 62 Q130 61.5 ${129 - 6.8 * eyeFactor} 58.5 Z`}
          />
        </clipPath>
      </defs>

      <g transform="translate(28 24) scale(0.95)">
        <AuraBackLayer effect={cfg.effectAccessory} color={colors.accent.value} />
      </g>

      {/* Broad grounded contact shadow beneath bulky stance */}
      <ellipse
        className="byte-layer-shadow dragon-shadow"
        cx="89"
        cy="151"
        rx="52"
        ry="7.2"
        fill={`url(#${shadowGradId})`}
      />

      <g className="byte-layer-facing dragon-facing">
        <g className="byte-layer-root dragon-root">
          {/* 1. Far Sculpted Fantasy Wing (depth-offset behind back) */}
          <g className="dragon-wing-far">
            <path
              d="M90 78 C84 62, 76 46, 62 32 C50 38, 40 38, 30 36 C38 48, 38 60, 29 68 C42 70, 50 78, 52 88 C66 84, 78 82, 92 84 Z"
              fill={`url(#${wingMemFarId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            {/* Tapered far wing bones */}
            <path
              d="M89 80 C82 62, 73 46, 62 32 L68 38 C76 50, 84 64, 92 78 Z"
              fill={colors.body.shadow}
              stroke={colors.body.outline}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            <path
              d="M62 32 L30 36 M62 32 L29 68 M62 32 L52 88"
              fill="none"
              stroke={colors.body.outline}
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </g>

          {/* 2. Thick Muscular Tapering Dragon Tail with Armored Under-Plates & Spade Tip */}
          <g className="dragon-tail">
            <path
              d="M60 92 C36 98, 22 108, 18 100 C15 92, 18 82, 26 76 L32 84 C27 89, 27 96, 32 100 C40 107, 56 116, 64 114 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            <path
              d="M60 112 C40 124, 16 126, 12 108 C10 96, 15 84, 24 78 L28 84 C22 90, 20 98, 24 105 C31 114, 48 112, 62 101 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
            {/* Thick cream-gold ventral tail armor */}
            <path
              d="M58 113 C41 124, 19 124, 14 108"
              fill="none"
              stroke="#E8D298"
              strokeWidth="4.4"
              strokeLinecap="round"
              opacity="0.88"
            />
            {/* Bold dorsal tail ridge spines */}
            <path
              d="M48 103 L44 93 L54 99 Z M34 109 L29 99 L40 106 Z M20 108 L12 102 L22 101 Z"
              fill={colors.accent.value}
              stroke={colors.body.outline}
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
            {/* Large muscular spade blade tip */}
            <path
              d="M25 81 C14 78, 11 66, 23 61 C28 68, 35 72, 33 83 L27 83 Z"
              fill={colors.accent.value}
              stroke={colors.body.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            <path d="M23 66 L26 78" stroke="#FFF4C4" strokeWidth="1.5" opacity="0.82" />
          </g>

          {/* 3. Far Heavy Legs (shaded dark emerald behind deep chest/belly) */}
          <g className="dragon-leg-back-far">
            <path
              d="M66 98 C56 108, 60 124, 70 128 L66 142 L58 145 C56 149, 60 150, 76 150 C84 150, 86 144, 79 138 L82 122 C88 114, 86 100, 76 96 Z"
              fill={`url(#${scaleDarkGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M78 146 L85 150 M76 142 L83 145"
              stroke="#E6D9B8"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>
          <g className="dragon-leg-front-far">
            <path
              d="M104 94 C112 102, 116 116, 118 134 L123 143 C126 147, 122 150, 110 150 C103 150, 100 146, 106 139 L105 120 L98 100 Z"
              fill={`url(#${scaleDarkGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            <path
              d="M120 146 L127 150 M118 142 L125 145"
              stroke="#E6D9B8"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </g>

          {/* 4. Bulky Muscular Barrel-Chested Torso + Seamless Neck Arch */}
          <g className="dragon-torso">
            <path
              d="M44 98 C46 78, 68 70, 94 72 C108 73, 120 79, 126 92 C131 104, 124 120, 104 126 C86 131, 64 128, 52 118 C45 112, 43 105, 44 98 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.95"
              strokeLinejoin="round"
            />
            {/* Thick darker dorsal mantle highlight along muscular back */}
            <path
              d="M52 86 C68 74, 94 72, 114 78"
              fill="none"
              stroke={colors.body.outline}
              strokeWidth="6"
              strokeLinecap="round"
              opacity="0.28"
            />
            {/* Strong dorsal spine ridge plates */}
            <path
              d="M58 80 L54 70 L66 76 Z M74 74 L72 62 L83 72 Z M90 73 L91 61 L101 73 Z M105 74 L109 64 L115 77 Z"
              fill={colors.accent.value}
              stroke={colors.body.outline}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            {/* Deep armored cream-gold chest & belly plates */}
            <path
              d="M62 122 C84 132, 112 126, 126 106 L122 92 C109 109, 86 115, 62 110 Z"
              fill={`url(#${bellyGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.35"
              strokeLinejoin="round"
            />
            <g stroke="#B89B62" strokeWidth="1.35" fill="none" strokeLinecap="round" opacity="0.85">
              <path d="M72 113 L69 124" />
              <path d="M84 115 L83 127" />
              <path d="M97 113 L98 125" />
              <path d="M110 107 L113 118" />
              <path d="M118 99 L123 108" />
            </g>
            {/* Subtle muscle & scale plate chevrons on flank/shoulder */}
            <g
              stroke={colors.body.highlight}
              strokeWidth="1.4"
              fill="none"
              strokeLinecap="round"
              opacity="0.38"
            >
              <path d="M64 94 Q71 99 77 94" />
              <path d="M78 88 Q85 93 91 88" />
              <path d="M92 92 Q99 97 105 92" />
              <path d="M70 104 Q77 109 83 104" />
              <path d="M86 102 Q93 107 99 102" />
            </g>
            {/* Optional studio patterns across torso */}
            {cfg.pattern === "spots" && (
              <g fill={colors.body.highlight} opacity="0.3">
                <circle cx="68" cy="96" r="3.6" />
                <circle cx="84" cy="90" r="4" />
                <circle cx="99" cy="98" r="3.2" />
                <circle cx="58" cy="105" r="3" />
              </g>
            )}
            {cfg.pattern === "patches" && (
              <g fill={colors.body.outline} opacity="0.22">
                <ellipse cx="76" cy="91" rx="11" ry="6" transform="rotate(-10 76 91)" />
                <ellipse cx="101" cy="98" rx="9" ry="5.5" transform="rotate(14 101 98)" />
              </g>
            )}
          </g>

          {/* 5. Bulky Muscular Near Legs (thick bulging thighs, forearms & stout ivory claws) */}
          <g className="dragon-leg-back-near">
            <path
              d="M46 92 C35 104, 37 123, 52 130 L45 142 L39 145 C37 149, 41 150, 62 150 C71 150, 74 144, 66 137 L70 121 C78 110, 74 92, 58 88 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Sculpted thigh muscle sheen */}
            <path
              d="M48 102 C46 112, 50 120, 57 123"
              fill="none"
              stroke={colors.body.highlight}
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.48"
            />
            {/* Three chunky splayed ivory claws */}
            <path
              d="M64 145 L74 150 L63 150 Z M60 141 L70 144 L61 146 Z M51 146 L56 150 L49 150 Z"
              fill="#FAF0D7"
              stroke={colors.body.outline}
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
          </g>
          <g className="dragon-leg-front-near">
            <path
              d="M90 88 C95 102, 95 119, 91 136 L87 143 C84 148, 89 150, 104 150 C112 150, 116 145, 108 137 L108 116 C116 102, 114 87, 102 84 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Bulging shoulder & forearm highlight */}
            <path
              d="M98 96 C101 108, 101 120, 98 132"
              fill="none"
              stroke={colors.body.highlight}
              strokeWidth="2.8"
              strokeLinecap="round"
              opacity="0.48"
            />
            {/* Heavy ivory front claws */}
            <path
              d="M107 145 L117 150 L106 150 Z M103 141 L113 144 L104 146 Z M92 146 L97 150 L90 150 Z"
              fill="#FAF0D7"
              stroke={colors.body.outline}
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
          </g>

          {/* 6. Thick Muscular Neck Flowing Seamlessly into Broad Fierce Dragon Skull */}
          <g className="dragon-head">
            {/* Curved wide neck blending organically into broad chest (zero boxy corners!) */}
            <path
              d="M101 86 C103 70, 108 55, 116 47 L136 52 C133 68, 132 82, 126 101 C116 112, 102 108, 101 86 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.85"
              strokeLinejoin="round"
            />
            {/* Seamless golden-cream armored throat plates flowing down into chest */}
            <path
              d="M122 100 C128 84, 132 68, 136 56 L141 62 C136 78, 133 93, 126 104 Z"
              fill={`url(#${bellyGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.2"
            />
            <g stroke="#B89B62" strokeWidth="1.25" opacity="0.82">
              <path d="M126 93 L134 94" />
              <path d="M129 83 L137 84" />
              <path d="M132 72 L139 73" />
            </g>
            {/* Neck crest dorsal spikes */}
            <path
              d="M106 72 L97 64 L109 62 Z M110 60 L102 52 L114 51 Z"
              fill={colors.accent.value}
              stroke={colors.body.outline}
              strokeWidth="1.15"
              strokeLinejoin="round"
            />

            {/* Optional Neck Bandana / Battle Scarf wrapped smoothly around thick neck */}
            {cfg.bodyAccessory === "bandana" && (
              <g>
                <path
                  d="M100 81 Q117 91 132 82 L129 94 L114 106 L101 92 Z"
                  fill={colors.accent.value}
                  stroke={colors.accent.stroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M103 82 L88 79 L92 88 L103 87 Z"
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
                  d="M99 83 C112 92, 125 91, 133 81 L130 91 C121 98, 108 99, 98 91 Z"
                  fill={colors.accent.value}
                  stroke={colors.accent.stroke}
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M103 89 C90 96, 80 91, 72 99 L78 106 C87 99, 95 101, 106 94 Z"
                  fill={colors.accent.light}
                  stroke={colors.accent.stroke}
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
              </g>
            )}

            {/* Back Horn (thick sculpted depth offset) */}
            {hornStyle === "swept" ? (
              <path
                d="M126 48 L112 22 L103 18 L117 46 Z"
                fill="#7D6B50"
                stroke={colors.body.outline}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            ) : hornStyle === "crowned" ? (
              <path
                d="M126 48 L117 24 L123 30 L127 20 L132 45 Z"
                fill="#8C7756"
                stroke={colors.body.outline}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            ) : (
              <path
                d="M126 48 C122 34, 116 26, 107 24 C113 33, 117 41, 120 50 Z"
                fill="#8C7756"
                stroke={colors.body.outline}
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            )}

            {/* Broad Muscular Dragon Skull, Heavy Brow & Tapered Fierce Snout */}
            <path
              d="M111 54 C114 42, 129 39, 143 46 L160 54 C168 57, 171 63, 166 67 C160 70, 148 70, 140 67 L119 69 L109 74 L114 65 L104 66 L111 59 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            {/* Thick cheek armor crest spikes framing jaw */}
            <path
              d="M118 48 L104 38 L114 54 Z M114 58 L98 54 L112 64 Z"
              fill={colors.body.shadow}
              stroke={colors.body.outline}
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Strong heavy lower jaw */}
            <path
              d={
                isRoaring
                  ? "M124 65 L146 72 L160 77 C161 81, 152 82, 138 79 L122 71 Z"
                  : mood === "sleepy"
                    ? "M125 65 L147 70 L158 72 C158 76, 148 76, 136 74 L123 69 Z"
                    : "M124 63 L147 67 L161 68 C161 72, 151 75, 137 74 L122 69 Z"
              }
              fill={`url(#${bellyGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.65"
              strokeLinejoin="round"
            />
            {/* Crisp fangs & roaring mouth interior */}
            {isRoaring ? (
              <g>
                <path d="M136 65 L162 69 L156 76 L136 70 Z" fill="#63262A" />
                <path
                  d="M144 66 L146.5 71 L149 66.5 Z M153 67.5 L155.5 72 L158 68 Z"
                  fill="#FFFDF6"
                />
                <path d="M147 75 L149.5 70.5 L152 75 Z" fill="#FFFDF6" />
              </g>
            ) : (
              <g>
                <path
                  d="M134 64.5 L160 66.5"
                  stroke={colors.body.outline}
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
                <path
                  d="M144 65 L146 69.5 L148.5 65.2 Z M153 66 L154.8 69.2 L156.8 66.2 Z"
                  fill="#FFFDF6"
                  stroke={colors.body.outline}
                  strokeWidth="0.65"
                  strokeLinejoin="round"
                />
              </g>
            )}
            {/* Nasal ridge highlight & sculpted nostril */}
            <path
              d="M143 51 Q154 52 164 58"
              fill="none"
              stroke={colors.body.highlight}
              strokeWidth="1.9"
              strokeLinecap="round"
              opacity="0.68"
            />
            <ellipse cx="159.5" cy="59.2" rx="2.3" ry="1.3" fill={colors.body.outline} />

            {/* Prominent Near Horn (thick & solid!) */}
            {hornStyle === "swept" ? (
              <g>
                <path
                  d="M121 48 C112 36, 101 25, 89 16 C96 29, 104 41, 112 52 Z"
                  fill={`url(#${hornGradId})`}
                  stroke={colors.body.outline}
                  strokeWidth="1.55"
                  strokeLinejoin="round"
                />
                <path
                  d="M110 36 L104 38 M103 28 L98 30"
                  stroke="#5C4A36"
                  strokeWidth="1.2"
                  opacity="0.68"
                />
              </g>
            ) : hornStyle === "crowned" ? (
              <path
                d="M120 49 L105 22 L113 30 L116 16 L123 30 L129 20 L128 48 Z"
                fill={`url(#${hornGradId})`}
                stroke={colors.body.outline}
                strokeWidth="1.55"
                strokeLinejoin="round"
              />
            ) : (
              <g>
                <path
                  d="M121 49 C117 33, 109 22, 96 20 C103 31, 109 40, 112 51 Z"
                  fill={`url(#${hornGradId})`}
                  stroke={colors.body.outline}
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
                <path
                  d="M115 39 L108 41 M111 31 L104 33"
                  stroke="#5C4A36"
                  strokeWidth="1.2"
                  opacity="0.62"
                />
              </g>
            )}

            {/* Sharp Glowing Slit Dragon Eye with Thick Sculpted Brow Ridge */}
            <g>
              <g clipPath={`url(#${eyeClipId})`}>
                <path
                  d={`M${129 - 6.8 * eyeFactor} 58.5 Q134 ${50.8 - 1.5 * eyeFactor} ${143.5 + 3.5 * eyeFactor} 55 Q142.5 ${61.2 + 1.2 * eyeFactor} 134 62 Q130 61.5 ${129 - 6.8 * eyeFactor} 58.5 Z`}
                  fill={`url(#${irisGradId})`}
                />
                <g transform={`translate(${eyeShiftX} ${eyeShiftY})`}>
                  <ellipse cx="137" cy="57.2" rx="1.9" ry="5" fill="#0B1110" />
                  <circle cx="134.8" cy="55" r="1.4" fill="#FFFFFF" opacity="0.96" />
                </g>
                <g className="byte-layer-eyelid-top">
                  <path d="M121 44 L150 44 L150 58.4 L121 58.4 Z" fill={colors.body.value} />
                  <path
                    d="M123 58.3 L146 58.3"
                    stroke={colors.body.outline}
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </g>
                <g className="byte-layer-eyelid-bottom">
                  <path d="M121 58.4 L150 58.4 L150 66 L121 66 Z" fill={colors.body.value} />
                </g>
              </g>
              {/* Thick fierce brow ridge */}
              <path
                d={
                  mood === "missing"
                    ? "M125 56 Q135 52.8 145 51.2"
                    : mood === "sleepy"
                      ? "M125 55.2 Q135 55.6 145 56.6"
                      : "M123 52 Q134 50.8 146 56"
                }
                fill="none"
                stroke={colors.body.outline}
                strokeWidth="2.7"
                strokeLinecap="round"
              />
              {mood === "missing" && (
                <path
                  d="M132 62 C130.6 64, 130.6 66.2, 132.2 66.2 C133.8 66.2, 133.6 64, 132 62 Z"
                  fill="#9BC8EE"
                  opacity="0.9"
                  className="byte-tear-drop"
                />
              )}
            </g>

            {/* Optional Head Accessories cleanly positioned between horns */}
            {effectiveHead === "grad-cap" && (
              <CompanionGradCap x={schema.anchors.headX} y={schema.anchors.headY} rotate={-10} />
            )}
            {effectiveHead === "crown" && (
              <g
                transform={`translate(${schema.anchors.headX} ${schema.anchors.headY + 2}) rotate(-10)`}
              >
                <path
                  d="M-11 5 L-13 -6 L-6 -1 L0 -10 L6 -1 L13 -6 L11 5 Z"
                  fill="#F4CB59"
                  stroke="#7D5812"
                  strokeWidth="1.3"
                  strokeLinejoin="round"
                />
                <circle cx="0" cy="1.2" r="1.7" fill="#D94C4C" />
              </g>
            )}

            {/* Controlled ember flame burst when excited; faint warm smoke wisp otherwise */}
            {isRoaring ? (
              <g className="dragon-flame-burst">
                <path
                  d="M160 69 C168 65, 174 63, 179 69 C174 76, 166 77, 160 72 Z"
                  fill={`url(#${flameGradId})`}
                />
                <circle cx="171" cy="61" r="1.8" fill="#FFE082" />
                <circle cx="176" cy="76" r="1.5" fill="#FF9E44" />
              </g>
            ) : mood !== "sleepy" ? (
              <g className="dragon-smoke-puff">
                <circle cx="164" cy="54" r="2.2" fill="#E2E8F0" opacity="0.7" />
                <circle cx="169" cy="49" r="3.1" fill="#F1F5F9" opacity="0.58" />
                <circle cx="165" cy="56" r="1.1" fill="#FBB040" opacity="0.88" />
              </g>
            ) : null}
          </g>

          {/* 7. Showstopper Broad Fantasy Wing (thick tapered wing-arm, integrated claw & curved bays) */}
          <g className="dragon-wing-near">
            {/* Concave translucent fantasy membranes staying cleanly inside frame */}
            <path
              d="M84 80 C77 62, 68 44, 54 27 C40 34, 26 34, 14 29 C22 44, 20 56, 12 66 C26 70, 32 82, 30 94 C44 86, 52 90, 56 102 C68 92, 76 89, 86 92 Z"
              fill={`url(#${wingMemNearId})`}
              stroke={colors.body.outline}
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Delicate translucent wing veins */}
            <g stroke="#FFF6D6" strokeWidth="1.1" opacity="0.34" fill="none" strokeLinecap="round">
              <path d="M58 46 C44 45, 30 45, 19 46" />
              <path d="M58 58 C46 62, 34 68, 24 76" />
              <path d="M64 68 C56 76, 48 84, 44 91" />
            </g>
            {/* Thick sculpted muscular leading wing-arm & thumb claw */}
            <path
              d="M85 82 C78 62, 67 42, 54 27 L58 20 C60 22, 60 25, 60 28 C72 44, 83 62, 89 79 Z"
              fill={`url(#${scaleGradId})`}
              stroke={colors.body.outline}
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Solid tapered bone fingers (no flat stick lines!) */}
            <path
              d="M54 29 L14 29 L52 34 Z M57 34 L12 66 L54 39 Z M62 40 L30 94 L59 45 Z M68 48 L56 102 L66 53 Z"
              fill={colors.body.outline}
              opacity="0.88"
            />
            {/* Curved integrated ivory thumb claw */}
            <path
              d="M54 27 C54 22, 57 18, 60 19 C60 23, 59 26, 58 29 Z"
              fill="#FAF0D7"
              stroke={colors.body.outline}
              strokeWidth="1.15"
              strokeLinejoin="round"
            />
          </g>
        </g>
      </g>

      <g transform="translate(28 24) scale(0.95)">
        <EffectAccessoryLayer effect={cfg.effectAccessory} accentColor={colors.accent.value} />
      </g>
      <g className="byte-layer-fx">
        {isRoaring && (
          <g>
            <CompanionSparkle x={22} y={32} scale={1.0} fill="#FBB040" className="byte-sparkle" />
            <CompanionSparkle
              x={156}
              y={30}
              scale={1.05}
              fill={colors.accent.value}
              className="byte-sparkle byte-sparkle-delay"
            />
            {mood === "excited" && hasSparkleBurst && (
              <CompanionSparkle
                x={148}
                y={16}
                scale={0.9}
                fill="#FFE082"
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
        {isFlying && <circle cx="0" cy="0" r="0" opacity="0" data-dragon-flight="true" />}
      </g>
    </svg>
  );
}
