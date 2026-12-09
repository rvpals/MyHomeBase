"use client";

// The floating layer's state: which floating components are open, minimized or closed.
// Mount once, in the protected layout — not inside a page, or a floating window would
// vanish the moment you navigated (the same reason `MusicPlayerProvider` lives there).
//
// The state *rules* are not here. `minimizeState`, `restoreState`, `closeState` and
// `effectiveState` live in `src/lib/floating`, where they're unit-tested without a
// browser; this component is the adapter that holds the current value, mirrors it onto
// `<html>` for the CSS, and persists it.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  closeState,
  effectiveState,
  minimizeState,
  resolvePuckSlots,
  restoreState,
  type FloatingId,
  type FloatingState,
  type PuckCorner,
  type PuckPosition,
} from "@/lib/floating";

/**
 * Persists one component's state for the signed-in reader.
 *
 * **Injected, not imported** — a component under `src/components/` importing from
 * `src/app/` would invert the dependency the layering rests on. Exactly the seam
 * `MusicPlayerProvider` uses for its queue actions and `NavMenus` for `logoutAction`.
 * It also means the provider renders in a test with a fake and no database.
 */
export interface FloatingActions {
  /**
   * Signature matches the server action **exactly**, so the mount site can assign the
   * action itself rather than wrapping it.
   *
   * That is not a style preference. A `"use server"` function is passable to a client
   * component because React recognises *that* function; wrapping it in an arrow
   * (`(id, state) => action({ id, state })`) produces an ordinary closure, and
   * serializing it fails at runtime with "Functions cannot be passed directly to Client
   * Components". So a port here takes one object, as the action does — the same rule
   * every method on `MusicQueueActions` follows.
   */
  saveState: (input: {
    id: FloatingId;
    state: FloatingState;
  }) => Promise<{ ok: boolean; error?: string }>;
  /**
   * Persists one component's docked corner. Same exact-signature rule as `saveState`.
   *
   * Separate from `saveState` because they change for different reasons: a corner is a
   * standing preference set once on the Account screen, while a state changes every
   * time a window is minimized. One combined write would mean either could clobber
   * the other's field.
   */
  saveCorner: (input: {
    id: FloatingId;
    corner: PuckCorner;
  }) => Promise<{ ok: boolean; error?: string }>;
  /**
   * Persists where this reader dropped one puck. Same exact-signature rule as above.
   *
   * Separate from `saveCorner` for the reason the two placements are separate at all:
   * a corner is a standing choice that survives a reset, while a position is the
   * override on top of it. One combined write would make "reset my position" and
   * "dock me bottom-left" the same request, which they are not.
   *
   * Flat `x`/`y` rather than a nested point, matching how the action receives them —
   * a port here mirrors its action exactly so the mount site can assign the action
   * itself rather than wrapping it in an arrow that would fail to serialize.
   */
  savePosition: (input: {
    id: FloatingId;
    x: number;
    y: number;
  }) => Promise<{ ok: boolean; error?: string }>;
}

export interface FloatingLayerValue {
  /** Every enabled component's current state. A disabled one is absent entirely. */
  states: Partial<Record<FloatingId, FloatingState>>;
  /** Whether an admin has this component enabled for the household. */
  isEnabled: (id: FloatingId) => boolean;
  /** Where each minimized puck parks — index 0 is nearest its corner. */
  puckSlots: ReturnType<typeof resolvePuckSlots>;
  /** Each component's docked corner. */
  corners: Partial<Record<FloatingId, PuckCorner>>;
  /** Moves a component's puck to another corner, and remembers it. */
  setCorner: (id: FloatingId, corner: PuckCorner) => void;
  /**
   * Where each puck has been dragged. Sparse — a puck with no entry is still docked
   * in its corner, and that absence is what the renderer branches on.
   */
  positions: Partial<Record<FloatingId, PuckPosition>>;
  /** Remembers where a puck was dropped. */
  setPosition: (id: FloatingId, position: PuckPosition) => void;
  open: (id: FloatingId) => void;
  minimize: (id: FloatingId) => void;
  close: (id: FloatingId) => void;
  /**
   * What tapping a puck does. Distinct from `open` so a stale tap on a component that
   * has just been closed is a no-op rather than resurrecting it — `restoreState` only
   * moves `minimized`.
   */
  restore: (id: FloatingId) => void;
}

const FloatingLayerContext = createContext<FloatingLayerValue | undefined>(undefined);

/**
 * The layer's state, or `undefined` outside the provider.
 *
 * `undefined` rather than throwing, matching `useMusicPlayer()`: it lets a component
 * render in isolation (a test, a Storybook-style page) without a provider around it.
 */
export function useFloatingLayer(): FloatingLayerValue | undefined {
  return useContext(FloatingLayerContext);
}

/** One floating component's wiring: its state, and the props its puck and window take. */
export interface FloatingSlot {
  state: FloatingState;
  /** Spread onto `<FloatingPuck>` when `state` is `"minimized"`. */
  puckProps: {
    index: number;
    corner: PuckCorner;
    position: PuckPosition | undefined;
    onMove: (position: PuckPosition) => void;
    onRestore: () => void;
    onClose: () => void;
  };
  /** Spread onto `<FloatingWindow>` when `state` is `"open"`. */
  windowProps: { onClose: () => void; onMinimize: () => void };
}

/**
 * The layer's wiring for one floating component — what the clock, calculator and
 * scratchpad each built by hand. `undefined` outside the provider, per
 * `useFloatingLayer`'s contract: render nothing then rather than crash.
 */
export function useFloatingSlot(id: FloatingId): FloatingSlot | undefined {
  const layer = useFloatingLayer();
  if (!layer) return undefined;

  const puck = layer.puckSlots.find((candidate) => candidate.id === id);
  return {
    state: layer.states[id] ?? "closed",
    puckProps: {
      // `?? 0` is unreachable while `resolvePuckSlots` derives its list from the same
      // states, but a puck at index 0 is a better failure than one that doesn't render.
      index: puck?.index ?? 0,
      // The reader's docked corner, defaulting when the slot is somehow missing.
      corner: puck?.corner ?? "bottom-right",
      // Where this reader dragged it, if they have. Absent leaves it corner-docked.
      position: layer.positions[id],
      onMove: (position) => layer.setPosition(id, position),
      onRestore: () => layer.restore(id),
      onClose: () => layer.close(id),
    },
    windowProps: {
      onClose: () => layer.close(id),
      onMinimize: () => layer.minimize(id),
    },
  };
}

export function FloatingLayerProvider({
  children,
  enabled,
  initialStates,
  initialCorners,
  initialPositions,
  actions,
  musicPuckUp = false,
}: {
  children: ReactNode;
  /** The ids an admin has enabled, resolved on the server. */
  enabled: readonly FloatingId[];
  /** Each component's stored state for this reader, resolved on the server. */
  initialStates: Partial<Record<FloatingId, FloatingState>>;
  /** Each component's stored corner, resolved on the server. */
  initialCorners: Partial<Record<FloatingId, PuckCorner>>;
  /**
   * Each puck's dragged position, resolved on the server. Sparse: only the pucks this
   * reader has actually moved appear, and the rest stay with their corners.
   */
  initialPositions: Partial<Record<FloatingId, PuckPosition>>;
  actions: FloatingActions;
  /**
   * Whether the music player is itself minimized to its puck, so a floating puck
   * queues behind it instead of landing on top. Read from `useMusicPlayer()` by the
   * mount site rather than here — this provider has no business depending on the
   * player, and passing the boolean keeps the two independent.
   */
  musicPuckUp?: boolean;
}) {
  const enabledSet = useMemo(() => new Set(enabled), [enabled]);

  // Seeded from the server-resolved states, with `effectiveState` applied so a component
  // an admin disabled is closed from the first paint rather than flashing open.
  const [states, setStates] = useState<Partial<Record<FloatingId, FloatingState>>>(() => {
    const seeded: Partial<Record<FloatingId, FloatingState>> = {};
    for (const [id, state] of Object.entries(initialStates) as [FloatingId, FloatingState][]) {
      if (enabledSet.has(id)) seeded[id] = effectiveState(state, true);
    }
    return seeded;
  });

  /**
   * Applies a transition and persists the result.
   *
   * Optimistic: the state moves immediately and the write follows. A floating window
   * that waited for a round-trip before minimizing would feel broken on a NAS over
   * wifi, and the stakes are a window position — if the write fails the reader sees
   * the shape they asked for and the next reload shows the stored one.
   */
  const applyTransition = useCallback(
    (id: FloatingId, transition: (state: FloatingState) => FloatingState) => {
      if (!enabledSet.has(id)) return;
      setStates((current) => {
        const next = transition(current[id] ?? "closed");
        if (next === current[id]) return current;
        void actions.saveState({ id, state: next });
        return { ...current, [id]: next };
      });
    },
    [actions, enabledSet],
  );

  // `open` is not a transition of the other three: it is reached from `closed` (the
  // Account screen turning it on) and from `minimized` (tapping the puck), so it sets
  // rather than maps. `restoreState` still guards the puck path.
  const open = useCallback(
    (id: FloatingId) => {
      if (!enabledSet.has(id)) return;
      setStates((current) => {
        if (current[id] === "open") return current;
        void actions.saveState({ id, state: "open" });
        return { ...current, [id]: "open" };
      });
    },
    [actions, enabledSet],
  );

  const minimize = useCallback(
    (id: FloatingId) => applyTransition(id, minimizeState),
    [applyTransition],
  );
  const close = useCallback((id: FloatingId) => applyTransition(id, closeState), [applyTransition]);
  const restore = useCallback(
    (id: FloatingId) => applyTransition(id, restoreState),
    [applyTransition],
  );

  // The corners the reader has chosen. Local so a change is reflected at once, seeded
  // from the server-resolved values.
  const [corners, setCorners] = useState<Partial<Record<FloatingId, PuckCorner>>>(
    () => ({ ...initialCorners }),
  );

  const setCorner = useCallback(
    (id: FloatingId, corner: PuckCorner) => {
      setCorners((current) => {
        if (current[id] === corner) return current;
        void actions.saveCorner({ id, corner });
        return { ...current, [id]: corner };
      });
    },
    [actions],
  );

  // Where each puck has been dragged. Local so a drop is reflected at once, seeded
  // from the server-resolved values — the same shape `corners` above takes.
  const [positions, setPositions] = useState<Partial<Record<FloatingId, PuckPosition>>>(
    () => ({ ...initialPositions }),
  );

  const setPosition = useCallback(
    (id: FloatingId, position: PuckPosition) => {
      setPositions((current) => {
        const previous = current[id];
        if (previous && previous.x === position.x && previous.y === position.y) {
          return current;
        }
        void actions.savePosition({ id, x: position.x, y: position.y });
        return { ...current, [id]: position };
      });
    },
    [actions],
  );

  // A reset from the Account screen arrives as a new `initialPositions` after that
  // page's `router.refresh()`. Without this the provider would keep the dropped
  // position in local state for the rest of the session and "Reset position" would
  // appear to do nothing until a full reload.
  //
  // Seeding state from a prop and then syncing it is the pattern React warns about,
  // but the alternatives are worse here: lifting the position to the server would
  // make every drag a round trip before the puck moved, and keying the provider on
  // the positions would remount the whole floating layer — closing any open window —
  // every time a puck was dropped.
  //
  // Keyed on the serialized value, NOT on the object: the layout rebuilds
  // `initialPositions` on every render, so depending on the reference would clobber a
  // just-dropped position with the stale server one on any unrelated re-render —
  // which is exactly the snap-back this effect exists to avoid causing.
  const initialPositionsKey = JSON.stringify(initialPositions);
  // Adjusted during render rather than in an effect. `positions` is already
  // seeded from `initialPositions` by its own initializer, so the effect's
  // mount run was a no-op and this changes nothing about the first paint — it
  // only removes the extra render on a genuine change.
  const [syncedPositionsKey, setSyncedPositionsKey] = useState(initialPositionsKey);
  if (syncedPositionsKey !== initialPositionsKey) {
    setSyncedPositionsKey(initialPositionsKey);
    setPositions(JSON.parse(initialPositionsKey) as Partial<Record<FloatingId, PuckPosition>>);
  }

  const puckSlots = useMemo(
    () => resolvePuckSlots(states, corners, musicPuckUp, positions),
    [states, corners, musicPuckUp, positions],
  );

  // Mirror the layer's presence onto `<html>`, the same seam `SectionPanel` and the
  // music player use. `.app-main` belongs to a *server* layout that cannot see this
  // client state, so anything the page must react to travels as an attribute.
  //
  // Deliberately **no published height**: a puck floats over content rather than
  // pushing it up, exactly as `html[data-music-player="minimized"]` publishes `0px`.
  // The attribute is here so a future rule can target the layer without this file
  // having to grow one.
  useEffect(() => {
    const active = Object.values(states).some((state) => state !== "closed");
    if (active) {
      document.documentElement.setAttribute("data-floating", "active");
    } else {
      document.documentElement.removeAttribute("data-floating");
    }
    return () => document.documentElement.removeAttribute("data-floating");
  }, [states]);

  const value = useMemo<FloatingLayerValue>(
    () => ({
      states,
      isEnabled: (id: FloatingId) => enabledSet.has(id),
      puckSlots,
      corners,
      setCorner,
      positions,
      setPosition,
      open,
      minimize,
      close,
      restore,
    }),
    [
      states,
      enabledSet,
      puckSlots,
      corners,
      setCorner,
      positions,
      setPosition,
      open,
      minimize,
      close,
      restore,
    ],
  );

  return <FloatingLayerContext.Provider value={value}>{children}</FloatingLayerContext.Provider>;
}
