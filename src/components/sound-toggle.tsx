"use client";

// The games' "Sound on / Sound off" button, so the arcade presents one control.
//
// The sound state itself stays with each game (not persisted, as before): this is only
// the button. `ariaPressed` is the camelCase prop `Button` forwards — a hyphenated
// `aria-pressed` on `Button` is silently dropped, which is the bug (B1) this replaced.

import { Button } from "@/components/button";

export interface SoundToggleProps {
  soundOn: boolean;
  /** Raised on press; the game flips its own state. */
  onToggle: () => void;
  disabled?: boolean;
}

export function SoundToggle({ soundOn, onToggle, disabled = false }: SoundToggleProps) {
  return (
    <Button
      onClick={onToggle}
      variant="secondary"
      size="sm"
      disabled={disabled}
      ariaPressed={soundOn}
      title={soundOn ? "Mute sound effects" : "Unmute sound effects"}
    >
      {soundOn ? "Sound on" : "Sound off"}
    </Button>
  );
}
