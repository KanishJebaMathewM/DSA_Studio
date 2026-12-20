import type { ComponentType } from "react";
import { DEFAULT_COMPANION_ID, type CompanionId } from "@/lib/pet/companion-registry";
import { EmberCharacter } from "./characters/EmberCharacter";
import { GizmoCharacter } from "./characters/GizmoCharacter";
import { MochiCharacter } from "./characters/MochiCharacter";
import { PippinCharacter } from "./characters/PippinCharacter";
import { PixelCharacter } from "./characters/PixelCharacter";
import { RexCharacter } from "./characters/RexCharacter";
import type { CompanionCharacterProps } from "./characters/types";
import { PetCharacter } from "./PetCharacter";

const COMPANION_COMPONENTS: Record<CompanionId, ComponentType<CompanionCharacterProps>> = {
  byte: PetCharacter,
  mochi: MochiCharacter,
  pixel: PixelCharacter,
  pippin: PippinCharacter,
  ember: EmberCharacter,
  rex: RexCharacter,
  gizmo: GizmoCharacter,
};

interface CompanionRendererProps extends CompanionCharacterProps {
  companionId?: CompanionId;
}

/**
 * Single registry-backed renderer for all coding companions.
 * Adding a new companion only requires registering it in `companion-registry.ts`
 * and adding one entry to `COMPANION_COMPONENTS`.
 */
export function CompanionRenderer({
  companionId = DEFAULT_COMPANION_ID,
  ...characterProps
}: CompanionRendererProps) {
  const Component = COMPANION_COMPONENTS[companionId] ?? COMPANION_COMPONENTS[DEFAULT_COMPANION_ID];
  return <Component {...characterProps} />;
}
