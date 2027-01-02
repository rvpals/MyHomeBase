"use client";

// How much a 3D walk-through spends on looks (2027-01-01), as form fields: a quality
// level for a screen, one for a VR headset, and how the headset turns. Shared by
// Picture Gallery → Exhibitions (Exhibition settings) and Video Library → Library View
// (Library settings), beside `RoomDressingFields`. What each level draws is
// `walkthroughFeatures` in `@/lib/walkthrough-quality`; this only edits the choice.
//
// Pure presentation: value in, onChange out. The host saves it.
//
// Narrow behaviour: the same fields; each row of choice buttons wraps.

import { Choices } from "@/components/room-dressing-fields";
import type { HeadsetTurn, WalkthroughQuality, WalkthroughQualityLevel } from "@/lib/walkthrough-quality/types";

const LEVELS: { value: WalkthroughQualityLevel; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "standard", label: "Standard" },
  { value: "high", label: "High" },
];

const TURNS: { value: HeadsetTurn; label: string }[] = [
  { value: "snap", label: "Snap (30° steps)" },
  { value: "smooth", label: "Smooth" },
];

export interface WalkthroughQualityFieldsProps {
  value: WalkthroughQuality;
  onChange: (next: WalkthroughQuality) => void;
  disabled?: boolean;
  className?: string;
}

export function WalkthroughQualityFields({ value, onChange, disabled = false, className = "" }: WalkthroughQualityFieldsProps) {
  const patch = (next: Partial<WalkthroughQuality>) => onChange({ ...value, ...next });
  return (
    <div className={`space-y-4 ${className}`}>
      <p className="text-xs text-muted">
        Low draws plain surfaces at normal sharpness. Standard adds soft reflections, warm ceiling lights and
        surface texture. High also sharpens the picture and lights the nearest pictures on the wall. Press F3 in a
        walk-through to see what a level costs.
      </p>
      <Choices
        label="On a screen"
        options={LEVELS}
        value={value.screen}
        onChange={(screen) => patch({ screen })}
        disabled={disabled}
      />
      <Choices
        label="In a VR headset"
        options={LEVELS}
        value={value.headset}
        onChange={(headset) => patch({ headset })}
        disabled={disabled}
      />
      <div>
        <Choices
          label="Turning in a headset"
          options={TURNS}
          value={value.headsetTurn}
          onChange={(headsetTurn) => patch({ headsetTurn })}
          disabled={disabled}
        />
        <p className="mt-1.5 text-xs text-muted">The right stick turns you. Snap turning is gentler on the stomach.</p>
      </div>
    </div>
  );
}
