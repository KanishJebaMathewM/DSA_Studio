import type {
  BodyAccessoryId,
  CompanionAccentSwatch,
  CompanionAnchorGeometry,
  CompanionBrowStyle,
  CompanionEyeStyle,
  CompanionPatternId,
  EffectAccessoryId,
  FaceAccessoryId,
  HeadAccessoryId,
} from "@/lib/pet/companion-customization";
import type { PetMood } from "@/lib/pet/pet-engine";
import { CompanionGradCap, CompanionHeart, CompanionSparkle, CompanionStarCharm } from "./types";

/** Subtle species-safe body patterns rendered inside the torso layer. */
export function CompanionPatternOverlay({
  pattern,
  anchors,
  tint,
  skipDefaultStripes = false,
}: {
  pattern: CompanionPatternId;
  anchors: CompanionAnchorGeometry;
  tint: string;
  skipDefaultStripes?: boolean;
}) {
  if (pattern === "plain") return null;

  if (pattern === "spots") {
    return (
      <g fill={tint} opacity="0.28">
        <circle cx={62 - anchors.patternRadiusX * 0.66} cy={anchors.patternCenterY + 6} r="3.4" />
        <circle cx={62 - anchors.patternRadiusX * 0.42} cy={anchors.patternCenterY + 13} r="2.2" />
        <circle cx={62 + anchors.patternRadiusX * 0.62} cy={anchors.patternCenterY + 4} r="3.1" />
        <circle cx={62 + anchors.patternRadiusX * 0.4} cy={anchors.patternCenterY + 12} r="2.1" />
        <circle cx={62} cy={anchors.patternCenterY - anchors.patternRadiusY * 0.4} r="2.5" />
      </g>
    );
  }

  if (pattern === "patches") {
    return (
      <g fill={tint} opacity="0.26">
        <ellipse
          cx={62 - anchors.patternRadiusX * 0.68}
          cy={anchors.patternCenterY + 5}
          rx="8"
          ry="6"
          transform={`rotate(-18 ${62 - anchors.patternRadiusX * 0.68} ${anchors.patternCenterY + 5})`}
        />
        <ellipse
          cx={62 + anchors.patternRadiusX * 0.7}
          cy={anchors.patternCenterY - 2}
          rx="7.5"
          ry="5.5"
          transform={`rotate(16 ${62 + anchors.patternRadiusX * 0.7} ${anchors.patternCenterY - 2})`}
        />
      </g>
    );
  }

  if (pattern === "stripes" && !skipDefaultStripes) {
    return (
      <g fill={tint} opacity="0.45">
        <rect x="55" y="34" width="3.2" height="7.5" rx="1.6" />
        <rect x="60.4" y="32.5" width="3.2" height="10" rx="1.6" />
        <rect x="65.8" y="34" width="3.2" height="7.5" rx="1.6" />
      </g>
    );
  }

  return null;
}

/** Optional soft brows layered cleanly above eyes while keeping mood brows intact. */
export function CompanionCustomBrows({
  browStyle,
  mood,
  leftEyeX,
  rightEyeX,
  eyeY,
  color,
}: {
  browStyle: CompanionBrowStyle;
  mood: PetMood;
  leftEyeX: number;
  rightEyeX: number;
  eyeY: number;
  color: string;
}) {
  if (mood === "missing" || mood === "thinking" || browStyle === "natural") {
    return null;
  }

  const y = eyeY - 12.2;
  if (browStyle === "soft") {
    return (
      <g stroke={color} strokeWidth="1.4" fill="none" strokeLinecap="round" opacity="0.62">
        <path d={`M${leftEyeX - 5} ${y} Q${leftEyeX} ${y - 2.4} ${leftEyeX + 5} ${y}`} />
        <path d={`M${rightEyeX - 5} ${y} Q${rightEyeX} ${y - 2.4} ${rightEyeX + 5} ${y}`} />
      </g>
    );
  }

  return (
    <g stroke={color} strokeWidth="1.85" fill="none" strokeLinecap="round" opacity="0.8">
      <path
        d={`M${leftEyeX - 5.6} ${y - 0.5} Q${leftEyeX} ${y - 4.2} ${leftEyeX + 5.2} ${y - 1}`}
      />
      <path
        d={`M${rightEyeX - 5.2} ${y - 1} Q${rightEyeX} ${y - 4.2} ${rightEyeX + 5.6} ${y - 0.5}`}
      />
    </g>
  );
}

/** Subtle sparkle overlay when user picks the Sparkly eye style. */
export function SparklyEyeAccent({ cx, cy }: { cx: number; cy: number }) {
  return (
    <g opacity="0.96">
      <path
        d={`M${cx + 3.2} ${cy - 4.6} L${cx + 3.9} ${cy - 3.0} L${cx + 5.5} ${cy - 2.3} L${cx + 3.9} ${cy - 1.6} L${cx + 3.2} ${cy} L${cx + 2.5} ${cy - 1.6} L${cx + 0.9} ${cy - 2.3} L${cx + 2.5} ${cy - 3.0} Z`}
        fill="#FFF7C2"
      />
      <circle cx={cx - 1.2} cy={cy + 4.4} r="1.15" fill="#FFFFFF" opacity="0.88" />
    </g>
  );
}

/** Determine whether eyes render as happy smiling arcs or open eyes (respecting mood!). */
export function shouldShowHappyArcs(
  mood: PetMood,
  eyeStyle: CompanionEyeStyle,
  quirkSmile: boolean,
  isDragging: boolean,
): boolean {
  if (isDragging) return false;
  if (mood === "sleepy" || mood === "missing" || mood === "thinking") return false;
  return quirkSmile || (eyeStyle === "happy" && mood !== "excited");
}

/** Eyelid offset modifier for custom Sleepy eye style without breaking real blinks/mood. */
export function isCustomSleepyEyes(mood: PetMood, eyeStyle: CompanionEyeStyle): boolean {
  return mood !== "excited" && eyeStyle === "sleepy";
}

/** Head accessory anchored directly to each character's head geometry. */
export function HeadAccessoryLayer({
  headAccessory,
  anchors,
  accent,
}: {
  headAccessory: HeadAccessoryId;
  anchors: CompanionAnchorGeometry;
  accent: CompanionAccentSwatch;
}) {
  if (headAccessory === "none") return null;

  if (headAccessory === "grad-cap") {
    return <CompanionGradCap x={anchors.headX} y={anchors.headY} rotate={anchors.headRotate} />;
  }

  if (headAccessory === "beanie") {
    return (
      <g transform={`translate(${anchors.headX} ${anchors.headY + 5})`}>
        <circle
          cx="0"
          cy="-16.5"
          r="5.2"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.35"
        />
        <path
          d="M-20 4 C-20 -13, 20 -13, 20 4 Z"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        <rect
          x="-22"
          y="0.5"
          width="44"
          height="8.2"
          rx="4.1"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.4"
        />
        <path
          d="M-12 1 V8.2 M-4 1 V8.2 M4 1 V8.2 M12 1 V8.2"
          stroke={accent.stroke}
          strokeWidth="0.9"
          opacity="0.45"
        />
      </g>
    );
  }

  if (headAccessory === "crown") {
    return (
      <g
        transform={`translate(${anchors.headX} ${anchors.headY - 1}) rotate(${anchors.headRotate})`}
      >
        <path
          d="M-14 6 L-16 -7 L-7 0 L0 -11 L7 0 L16 -7 L14 6 Z"
          fill="#F4CB59"
          stroke="#8F681C"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <circle cx="0" cy="1.8" r="1.9" fill="#E88D9F" stroke="#8A4454" strokeWidth="0.7" />
        <circle cx="-8.5" cy="2.6" r="1.4" fill="#7FA9DB" />
        <circle cx="8.5" cy="2.6" r="1.4" fill="#7FA9DB" />
      </g>
    );
  }

  if (headAccessory === "bow") {
    return (
      <g transform={`translate(${anchors.headX - 18} ${anchors.earClearanceY + 3}) rotate(-18)`}>
        <path
          d="M0 0 C-8 -8, -14 -3, -11 4 C-8 9, -2 4, 0 0 Z"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d="M0 0 C8 -8, 14 -3, 11 4 C8 9, 2 4, 0 0 Z"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <circle
          cx="0"
          cy="0.5"
          r="3.4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.2"
        />
      </g>
    );
  }

  if (headAccessory === "flower") {
    const fx = anchors.headX + 18;
    const fy = anchors.earClearanceY + 4;
    return (
      <g transform={`translate(${fx} ${fy}) rotate(12)`}>
        <circle
          cx="0"
          cy="-5.2"
          r="4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle
          cx="5"
          cy="-1.6"
          r="4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle
          cx="3.1"
          cy="4.2"
          r="4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle
          cx="-3.1"
          cy="4.2"
          r="4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle
          cx="-5"
          cy="-1.6"
          r="4"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle cx="0" cy="0" r="3.2" fill="#F4CB59" stroke="#8F681C" strokeWidth="0.95" />
      </g>
    );
  }

  // Headphones — developer studio signature accessory!
  return (
    <g>
      <path
        d={`M${anchors.leftEyeX - 18} ${anchors.eyeY - 12} C${anchors.leftEyeX - 18} ${anchors.headY - 8}, ${anchors.rightEyeX + 18} ${anchors.headY - 8}, ${anchors.rightEyeX + 18} ${anchors.eyeY - 12}`}
        fill="none"
        stroke={accent.stroke}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path
        d={`M${anchors.leftEyeX - 18} ${anchors.eyeY - 12} C${anchors.leftEyeX - 18} ${anchors.headY - 8}, ${anchors.rightEyeX + 18} ${anchors.headY - 8}, ${anchors.rightEyeX + 18} ${anchors.eyeY - 12}`}
        fill="none"
        stroke={accent.value}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <rect
        x={anchors.leftEyeX - 24}
        y={anchors.eyeY - 12}
        width="8.5"
        height="18"
        rx="4.2"
        fill={accent.value}
        stroke={accent.stroke}
        strokeWidth="1.35"
      />
      <rect
        x={anchors.rightEyeX + 15.5}
        y={anchors.eyeY - 12}
        width="8.5"
        height="18"
        rx="4.2"
        fill={accent.value}
        stroke={accent.stroke}
        strokeWidth="1.35"
      />
    </g>
  );
}

/** Eyewear mathematically centered on each companion's exact eye positions. */
export function FaceAccessoryLayer({
  faceAccessory,
  anchors,
}: {
  faceAccessory: FaceAccessoryId;
  anchors: CompanionAnchorGeometry;
}) {
  if (faceAccessory === "none") return null;

  const lx = anchors.leftEyeX;
  const rx = anchors.rightEyeX;
  const ey = anchors.eyeY;
  const r = Math.max(anchors.eyeRx, anchors.eyeRy) + 2.8;

  if (faceAccessory === "round-glasses") {
    return (
      <g fill="none" strokeLinecap="round">
        <circle
          cx={lx}
          cy={ey}
          r={r}
          fill="rgba(220,238,255,0.16)"
          stroke="#475569"
          strokeWidth="1.9"
        />
        <circle
          cx={rx}
          cy={ey}
          r={r}
          fill="rgba(220,238,255,0.16)"
          stroke="#475569"
          strokeWidth="1.9"
        />
        <path
          d={`M${lx + r} ${ey - 0.5} Q62 ${ey - 3.6} ${rx - r} ${ey - 0.5}`}
          stroke="#475569"
          strokeWidth="1.8"
        />
        <path
          d={`M${lx - r} ${ey - 1} L${lx - r - 5} ${ey - 2.5}`}
          stroke="#475569"
          strokeWidth="1.6"
        />
        <path
          d={`M${rx + r} ${ey - 1} L${rx + r + 5} ${ey - 2.5}`}
          stroke="#475569"
          strokeWidth="1.6"
        />
      </g>
    );
  }

  if (faceAccessory === "spectacles") {
    const w = r * 2.15;
    const h = r * 1.7;
    return (
      <g fill="none" strokeLinecap="round">
        <rect
          x={lx - w / 2}
          y={ey - h / 2}
          width={w}
          height={h}
          rx="5"
          fill="rgba(226,238,255,0.16)"
          stroke="#5B3F2E"
          strokeWidth="2.1"
        />
        <rect
          x={rx - w / 2}
          y={ey - h / 2}
          width={w}
          height={h}
          rx="5"
          fill="rgba(226,238,255,0.16)"
          stroke="#5B3F2E"
          strokeWidth="2.1"
        />
        <path
          d={`M${lx + w / 2} ${ey - 1.5} Q62 ${ey - 3.2} ${rx - w / 2} ${ey - 1.5}`}
          stroke="#5B3F2E"
          strokeWidth="1.9"
        />
      </g>
    );
  }

  // Sunglasses
  const sw = r * 2.25;
  const sh = r * 1.75;
  return (
    <g>
      <rect
        x={lx - sw / 2}
        y={ey - sh / 2}
        width={sw}
        height={sh}
        rx="6.2"
        fill="#243040"
        fillOpacity="0.88"
        stroke="#161D26"
        strokeWidth="1.9"
      />
      <rect
        x={rx - sw / 2}
        y={ey - sh / 2}
        width={sw}
        height={sh}
        rx="6.2"
        fill="#243040"
        fillOpacity="0.88"
        stroke="#161D26"
        strokeWidth="1.9"
      />
      <path
        d={`M${lx + sw / 2} ${ey - 2} Q62 ${ey - 4} ${rx - sw / 2} ${ey - 2}`}
        fill="none"
        stroke="#161D26"
        strokeWidth="2"
      />
      <path
        d={`M${lx - 5} ${ey - 3} L${lx + 2} ${ey - 6.5}`}
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.48"
      />
      <path
        d={`M${rx - 5} ${ey - 3} L${rx + 2} ${ey - 6.5}`}
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.48"
      />
    </g>
  );
}

/** Shared body/outfit accessories anchored to each character's neck & shoulders. */
export function SharedBodyAccessory({
  bodyAccessory,
  anchors,
  accent,
  hasStarPin,
}: {
  bodyAccessory: BodyAccessoryId;
  anchors: CompanionAnchorGeometry;
  accent: CompanionAccentSwatch;
  hasStarPin: boolean;
}) {
  if (bodyAccessory === "none" || bodyAccessory === "backpack") return null;

  const y = anchors.neckY;
  const w = anchors.neckHalfWidth;

  if (bodyAccessory === "scarf") {
    return (
      <g className="pet-layer-scarf">
        <path
          d={`M${62 + w - 11} ${y + 2} L${62 + w - 4} ${y + 18} Q${62 + w - 8} ${y + 20.5} ${62 + w - 13} ${y + 19} L${62 + w - 18} ${y + 3} Z`}
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path
          d={`M${62 - w} ${y - 2} Q62 ${y + 8} ${62 + w} ${y - 2} C${62 + w + 2} ${y + 1.5}, ${62 + w} ${y + 5}, ${62 + w - 3} ${y + 6.5} Q62 ${y + 15.5} ${62 - w + 3} ${y + 6.5} C${62 - w} ${y + 5}, ${62 - w - 2} ${y + 1.5}, ${62 - w} ${y - 2} Z`}
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          d={`M${62 - w + 8} ${y + 3.5} Q62 ${y + 10.5} ${62 + w - 8} ${y + 3.5}`}
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="1.15"
          strokeDasharray="2.2 2.6"
          strokeLinecap="round"
          opacity="0.72"
        />
        {hasStarPin && <CompanionStarCharm x={62 + w - 10} y={y + 11.5} scale={0.86} />}
      </g>
    );
  }

  if (bodyAccessory === "bow-tie") {
    return (
      <g transform={`translate(62 ${y + 4.5})`}>
        <path
          d="M0 0 L-10 -5.5 Q-12.5 0 -10 5.5 Z"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <path
          d="M0 0 L10 -5.5 Q12.5 0 10 5.5 Z"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <rect
          x="-3.2"
          y="-3.2"
          width="6.4"
          height="6.4"
          rx="2"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.2"
        />
        {hasStarPin && <CompanionStarCharm x={0} y={0} scale={0.62} />}
      </g>
    );
  }

  if (bodyAccessory === "collar-bell") {
    return (
      <g>
        <path
          d={`M${62 - w} ${y - 1} Q62 ${y + 8.5} ${62 + w} ${y - 1}`}
          fill="none"
          stroke={accent.value}
          strokeWidth="4.6"
          strokeLinecap="round"
        />
        <path
          d={`M${62 - w} ${y - 1} Q62 ${y + 8.5} ${62 + w} ${y - 1}`}
          fill="none"
          stroke={accent.stroke}
          strokeWidth="1"
          strokeLinecap="round"
        />
        {hasStarPin ? (
          <CompanionStarCharm x={62} y={y + 7} scale={0.96} />
        ) : (
          <g transform={`translate(62 ${y + 6.7})`}>
            <circle r="4.3" fill="#F0C764" stroke="#85631E" strokeWidth="1.05" />
            <circle cy="0.8" r="1.1" fill="#85631E" />
            <line x1="-2.8" y1="-0.8" x2="2.8" y2="-0.8" stroke="#85631E" strokeWidth="0.7" />
          </g>
        )}
      </g>
    );
  }

  if (bodyAccessory === "hoodie") {
    return (
      <g className="pet-layer-hoodie">
        {/* Soft pullover hoodie body hugging shoulders & torso */}
        <path
          d={`M${62 - w - 3} ${y + 1} C${62 - w - 5} ${y + 11}, ${62 - w - 2} ${y + 24}, ${62 - w + 4} ${y + 26} Q62 ${y + 29} ${62 + w - 4} ${y + 26} C${62 + w + 2} ${y + 24}, ${62 + w + 5} ${y + 11}, ${62 + w + 3} ${y + 1} Q62 ${y + 8} ${62 - w - 3} ${y + 1} Z`}
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.45"
          strokeLinejoin="round"
        />
        {/* Cozy hood collar rim */}
        <path
          d={`M${62 - w - 1} ${y + 1} Q62 ${y + 11} ${62 + w + 1} ${y + 1}`}
          fill="none"
          stroke={accent.light}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
        {/* Tiny drawstring cords */}
        <path
          d={`M56 ${y + 5.5} V${y + 13} M68 ${y + 5.5} V${y + 13}`}
          stroke="#FFFDF9"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="56" cy={y + 13.5} r="1.2" fill="#FFFDF9" />
        <circle cx="68" cy={y + 13.5} r="1.2" fill="#FFFDF9" />
        {/* Tiny kangaroo pocket */}
        <path
          d={`M51 ${y + 17.5} H73 L75.5 ${y + 24} Q62 ${y + 26} 48.5 ${y + 24} Z`}
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.05"
          strokeLinejoin="round"
          opacity="0.88"
        />
        {hasStarPin && <CompanionStarCharm x={75} y={y + 9} scale={0.72} />}
      </g>
    );
  }

  // Bandana
  return (
    <g>
      <path
        d={`M${62 - w} ${y - 1} Q62 ${y + 8} ${62 + w} ${y - 1} L62 ${y + 15.5} Z`}
        fill={accent.value}
        stroke={accent.stroke}
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d={`M${62 - w + 7} ${y + 2.3} Q62 ${y + 8.7} ${62 + w - 7} ${y + 2.3}`}
        fill="none"
        stroke={accent.light}
        strokeWidth="1"
        strokeDasharray="2 2.4"
        strokeLinecap="round"
      />
      {hasStarPin && <CompanionStarCharm x={62} y={y + 7.5} scale={0.9} />}
    </g>
  );
}

/** Shared mini explorer backpack rendered behind the right side of the torso. */
export function SharedBackpackLayer({
  anchors,
  accent,
  hasStarPin,
}: {
  anchors: CompanionAnchorGeometry;
  accent: CompanionAccentSwatch;
  hasStarPin: boolean;
}) {
  return (
    <g className="byte-layer-backpack">
      <g transform={`translate(${anchors.backpackX} ${anchors.backpackY}) rotate(13)`}>
        <path
          d="M6.5 2 C6.5 -4, 16.5 -4, 16.5 2"
          fill="none"
          stroke={accent.stroke}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <rect
          x="0"
          y="1"
          width="23"
          height="28"
          rx="9.5"
          fill={accent.value}
          stroke={accent.stroke}
          strokeWidth="1.55"
        />
        <path
          d="M1.6 9.5 Q11.5 4.2 21.4 9.5 L21.4 14.8 Q11.5 19.6 1.6 14.8 Z"
          fill={accent.light}
          stroke={accent.stroke}
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <rect
          x="5"
          y="18.8"
          width="13"
          height="6.8"
          rx="3.4"
          fill={accent.light}
          opacity="0.85"
          stroke={accent.stroke}
          strokeWidth="1.05"
        />
        <circle cx="11.5" cy="14" r="2.05" fill="#F4CD65" stroke="#8F691E" strokeWidth="0.85" />
        <circle cx="10.9" cy="13.3" r="0.65" fill="#FFFDF2" opacity="0.9" />
        {hasStarPin && <CompanionStarCharm x={17} y={8.5} scale={0.98} />}
      </g>
    </g>
  );
}

/** Optional ambient effect accessory behind/around the companion. */
export function EffectAccessoryLayer({
  effect,
  accentColor,
}: {
  effect: EffectAccessoryId;
  accentColor: string;
}) {
  if (effect === "none") return null;

  if (effect === "sparkles") {
    return (
      <g className="pet-layer-custom-fx">
        <CompanionSparkle x={15} y={40} scale={0.9} fill="#F2BE4A" className="byte-sparkle" />
        <CompanionSparkle
          x={109}
          y={32}
          scale={0.85}
          fill={accentColor}
          className="byte-sparkle byte-sparkle-delay"
        />
        <CompanionSparkle x={20} y={96} scale={0.62} fill={accentColor} className="byte-sparkle" />
      </g>
    );
  }

  if (effect === "stars") {
    return (
      <g className="pet-layer-custom-fx">
        <g className="byte-sparkle">
          <CompanionStarCharm x={17} y={36} scale={0.72} />
        </g>
        <g className="byte-sparkle byte-sparkle-delay">
          <CompanionStarCharm x={111} y={40} scale={0.64} />
        </g>
      </g>
    );
  }

  if (effect === "hearts") {
    return (
      <g className="pet-layer-custom-fx">
        <CompanionHeart x={18} y={44} scale={0.76} className="byte-heart" />
        <CompanionHeart x={108} y={36} scale={0.62} className="byte-float-heart-fx" />
      </g>
    );
  }

  return null;
}

/** Soft aura ring rendered behind the companion when effect === "aura". */
export function AuraBackLayer({ effect, color }: { effect: EffectAccessoryId; color: string }) {
  if (effect !== "aura") return null;
  return <circle cx="62" cy="69" r="49" fill={color} opacity="0.16" className="pet-custom-aura" />;
}
