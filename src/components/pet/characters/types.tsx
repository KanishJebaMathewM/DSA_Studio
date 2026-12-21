import type { CompanionCustomization } from "@/lib/pet/companion-customization";
import type { PetAccessoryId, PetMood } from "@/lib/pet/pet-engine";
import type { PetInteractionAction } from "@/lib/pet/pet-interactions";
import type { PetFacing, PetLookDirection, PetMotionAction } from "@/lib/pet/pet-movement";

export interface CompanionCharacterProps {
  mood: PetMood;
  accessory?: PetAccessoryId | null;
  customization?: CompanionCustomization;
  hasSparkleBurst?: boolean;
  isReacting?: boolean;
  interaction?: PetInteractionAction;
  isHovered?: boolean;
  isDragging?: boolean;
  reducedMotion?: boolean;
  motion?: PetMotionAction;
  facing?: PetFacing;
  lookDirection?: PetLookDirection;
  walkCycleMs?: number;
  size?: number;
  className?: string;
}

export function CompanionSparkle({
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

export function CompanionHeart({
  x,
  y,
  scale = 1,
  fill = "#E899A7",
  stroke = "#AF6576",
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

export function CompanionMoodFx({
  mood,
  isReacting,
  hasSparkleBurst,
  sparklePrimary = "#F2BE4A",
  sparkleSecondary = "#7FA9DB",
}: {
  mood: PetMood;
  isReacting: boolean;
  hasSparkleBurst: boolean;
  sparklePrimary?: string;
  sparkleSecondary?: string;
}) {
  return (
    <g className="byte-layer-fx">
      {(mood === "excited" || isReacting) && (
        <g>
          <CompanionSparkle
            x={16}
            y={38}
            scale={1.0}
            fill={sparklePrimary}
            className="byte-sparkle"
          />
          <CompanionSparkle
            x={110}
            y={32}
            scale={1.02}
            fill={sparkleSecondary}
            className="byte-sparkle byte-sparkle-delay"
          />
          {mood === "excited" && (
            <CompanionHeart x={18} y={70} scale={0.84} className="byte-float-heart-fx" />
          )}
          {mood === "excited" && hasSparkleBurst && (
            <CompanionSparkle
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

      {mood === "missing" && <CompanionHeart x={104} y={35} scale={0.96} className="byte-heart" />}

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
  );
}

export function CompanionGradCap({
  x = 62,
  y = 24.5,
  rotate = -6,
}: {
  x?: number;
  y?: number;
  rotate?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate})`}>
      <path
        d="M-12.5 0 L12.5 0 L10.5 6.8 Q0 9.6 -10.5 6.8 Z"
        fill="#334155"
        stroke="#1E293B"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <polygon
        points="-23,-2.5 0,-11.2 23,-2.5 0,4.8"
        fill="#475569"
        stroke="#1E293B"
        strokeWidth="1.35"
        strokeLinejoin="round"
      />
      <path
        d="M0,-2.5 L18.5,1.5 L18.5,10.5"
        fill="none"
        stroke="#E5B952"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <circle cx="0" cy="-2.5" r="2.2" fill="#F4CB59" stroke="#8F681C" strokeWidth="0.8" />
      <circle cx="18.5" cy="11.2" r="2.15" fill="#EBBF52" stroke="#8F681C" strokeWidth="0.7" />
    </g>
  );
}

export function CompanionStarCharm({
  x,
  y,
  scale = 0.92,
}: {
  x: number;
  y: number;
  scale?: number;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        d="M0 -6.4 L1.85 -2.0 L6.4 -1.65 L2.9 1.25 L3.95 5.6 L0 3.2 L-3.95 5.6 L-2.9 1.25 L-6.4 -1.65 L-1.85 -2.0 Z"
        fill="#F4CB59"
        stroke="#8F681C"
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      <circle cx="-1.1" cy="-1.5" r="1.05" fill="#FFFDF5" opacity="0.95" />
    </g>
  );
}
