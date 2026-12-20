import { useState } from "react";
import { useCompanionPreferences } from "@/lib/pet/companion-context";
import {
  COMPANION_LIST,
  type CompanionDefinition,
  type CompanionId,
} from "@/lib/pet/companion-registry";
import { CompanionCard } from "./CompanionCard";
import { CompanionPreview } from "./CompanionPreview";

interface CompanionSelectorProps {
  selectedId: CompanionId;
  disabled?: boolean;
  reducedMotion?: boolean;
  onSelect: (companion: CompanionDefinition) => void;
}

export function CompanionSelector({
  selectedId,
  disabled = false,
  reducedMotion = false,
  onSelect,
}: CompanionSelectorProps) {
  const [previewing, setPreviewing] = useState<CompanionDefinition | null>(null);
  const { getCompanionCustomization, getCompanionDisplayName } = useCompanionPreferences();

  return (
    <>
      <div
        role="group"
        aria-label="Choose your coding companion"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
      >
        {COMPANION_LIST.map((item) => (
          <CompanionCard
            key={item.id}
            companion={item}
            customization={getCompanionCustomization(item.id)}
            displayName={getCompanionDisplayName(item.id)}
            selected={item.id === selectedId}
            disabled={disabled}
            reducedMotion={reducedMotion}
            onSelect={onSelect}
            onPreview={setPreviewing}
          />
        ))}
      </div>

      <CompanionPreview
        companion={previewing}
        customization={previewing ? getCompanionCustomization(previewing.id) : undefined}
        displayName={previewing ? getCompanionDisplayName(previewing.id) : undefined}
        isCurrent={previewing?.id === selectedId}
        reducedMotion={reducedMotion}
        onClose={() => setPreviewing(null)}
        onConfirm={onSelect}
      />
    </>
  );
}
