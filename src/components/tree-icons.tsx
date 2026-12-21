"use client";

import type { ReactElement, SVGProps } from "react";
import type { TreeIconConcept } from "@/lib/icons";
import { useIconSet } from "./icon-set-context";
import type { ModuleIconSetId } from "./module-icon-sets.generated";
import { TREE_ICON_GLYPHS } from "./tree-icon-sets.generated";

type IconComponent = (props: SVGProps<SVGSVGElement>) => ReactElement;

const shared = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

// A lightning bolt, filled. The mark for "do this for me automatically" — it leads
// the generate-an-icon row action in the journal's Categories & Tags editor.
//
// Filled rather than outlined: at 16px an outlined bolt is two zig-zag strokes that
// read as noise, while the solid shape stays legible. That makes it the one row
// action that isn't line art, which is deliberate — it *acts* rather than opening
// something, like `trash` does.
const Flash: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M13 2L4.5 13.2h5.2L10 22l8.5-11.2h-5.2z" fill="currentColor" stroke="none" />
  </svg>
);

const Sliders: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <line x1="4" y1="6" x2="20" y2="6" />
    <circle cx="9" cy="6" r="2" fill="currentColor" stroke="none" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <circle cx="15" cy="12" r="2" fill="currentColor" stroke="none" />
    <line x1="4" y1="18" x2="20" y2="18" />
    <circle cx="11" cy="18" r="2" fill="currentColor" stroke="none" />
  </svg>
);

// A cog. The near-universal mark for settings, and the counterpart to `sliders`
// — reach for this when the section *is* configuration, and for `sliders` when it
// is a set of adjustable values.
//
// Eight teeth drawn as one path rather than eight rotated rects: at 16px the
// rects render as mush, and a single outline stays legible.
const Gear: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 3.5l1.6 1.1 1.9-.5.9 1.7 1.9.6-.1 2 1.4 1.4-1.1 1.6.5 1.9-1.7.9-.6 1.9-2-.1-1.4 1.4-1.6-1.1-1.9.5-.9-1.7-1.9-.6.1-2L5.4 12l1.1-1.6-.5-1.9 1.7-.9.6-1.9 2 .1z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// A classroom: a teaching board on a stand. Distinct from `users` (a roster of
// people) and `list` (a generic list) so "Classes" and "Rosters" don't read as
// the same idea in one nav.
const Classroom: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="4" width="18" height="12" rx="1.5" />
    <path d="M7 9.5h6" />
    <path d="M7 12.5h4" />
    <path d="M12 16v4" />
    <path d="M8.5 20h7" />
  </svg>
);

const Grid: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="4" y="4" width="7" height="7" rx="1" />
    <rect x="13" y="4" width="7" height="7" rx="1" />
    <rect x="4" y="13" width="7" height="7" rx="1" />
    <rect x="13" y="13" width="7" height="7" rx="1" />
  </svg>
);

const Window: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <line x1="3" y1="9" x2="21" y2="9" />
    <circle cx="6.5" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
    <circle cx="9" cy="6.5" r="0.6" fill="currentColor" stroke="none" />
  </svg>
);

const Palette: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 3a9 8 0 1 0 0 16c1 0 1.8-.8 1.8-1.8 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H16a5 5 0 0 0 5-5c0-3.9-4-6-9-6Z" />
    <circle cx="7.5" cy="10.5" r="1" fill="currentColor" stroke="none" />
    <circle cx="9.5" cy="7" r="1" fill="currentColor" stroke="none" />
    <circle cx="14" cy="6.7" r="1" fill="currentColor" stroke="none" />
    <circle cx="17" cy="9.5" r="1" fill="currentColor" stroke="none" />
  </svg>
);

const Info: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="9" />
    <line x1="12" y1="11" x2="12" y2="16" />
    <circle cx="12" cy="7.5" r="0.75" fill="currentColor" stroke="none" />
  </svg>
);

// A notification bell: the dome, the lip it sits on, and the clapper beneath.
// The message queue's button in the utility header.
//
// The lip is a separate straight line rather than part of the dome's path so
// the silhouette reads as a bell rather than a mushroom at 16px, and the
// clapper is a shallow arc — a filled dot there closes the gap and the whole
// glyph turns into a light bulb.
const Bell: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 3a6 6 0 0 0-6 6c0 4-1.5 5.5-1.5 5.5h15S18 13 18 9a6 6 0 0 0-6-6Z" />
    <path d="M10.3 18a1.9 1.9 0 0 0 3.4 0" />
  </svg>
);

// A warning triangle with a bang. The marker beside a ticker whose monitor has
// fired, and a state glyph rather than a place — so it is deliberately NOT in
// the icon-slot registry, and it sits in ALWAYS_CLASSIC below: a themed set's
// "alert" artwork is very often a coloured shape that reads as decoration, and
// this one has to read as a warning or it is doing nothing.
//
// The bar and the dot are separate so the gap survives at 16px; drawn as one
// exclamation path they merge into a single stroke.
const Warning: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 4.2 2.8 19.2h18.4L12 4.2Z" />
    <line x1="12" y1="10" x2="12" y2="14" />
    <circle cx="12" cy="16.6" r="0.75" fill="currentColor" stroke="none" />
  </svg>
);

const History: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3.5 2" />
  </svg>
);

const Users: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="9" cy="8" r="3" />
    <path d="M3.5 19c0-3 2.5-5 5.5-5s5.5 2 5.5 5" />
    <circle cx="17" cy="9" r="2.2" />
    <path d="M15.5 14.2c2.3.4 4 2.1 4 4.8" />
  </svg>
);

const Database: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <ellipse cx="12" cy="6" rx="7" ry="3" />
    <path d="M5 6v12c0 1.66 3.13 3 7 3s7-1.34 7-3V6" />
    <path d="M5 12c0 1.66 3.13 3 7 3s7-1.34 7-3" />
  </svg>
);

// A document with a small table ruled into its lower half — Tools' CSV File Browser.
// The folded corner is `Note`'s, deliberately: both mean "a file", and sharing the
// silhouette makes them read as the same family rather than two unrelated pages.
//
// The grid is 2x2, not the 3x3 a spreadsheet icon usually draws. At 16px in the
// section panel a three-row grid closes up into a grey block, while four cells keep
// visible gaps and still say "rows and columns". The header rule is a touch heavier
// than the body lines for the same reason `Calendar` fills its binding bar: it gives
// the glyph one strong horizontal to hold its shape at nav size.
const CsvFile: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M5 4.5h9.5L19.5 9.5V19a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5Z" />
    <path d="M14.5 4.5v5h5" />
    <rect x="7" y="11.5" width="10" height="6" rx="0.5" />
    <path d="M7 13.75h10" fill="currentColor" stroke="currentColor" />
    <line x1="12" y1="11.5" x2="12" y2="17.5" />
  </svg>
);

// Three nodes joined by two edges — Journal's Topics section, which draws
// literally this. Hand-drawn because no Iconify set in TREE_ICON_GLYPHS covers
// the concept, the same reason `calendar` is hand-drawn.
//
// Each edge stops short of the circles it joins rather than running under a
// filled node: every other glyph in this table is pure line art on `fill:
// none`, and a node filled to mask the line would need a literal background
// colour — which design.md forbids, and which would be wrong on half the
// themes anyway.
//
// Asymmetric on purpose — two nodes high and one low reads as a relationship,
// where an equilateral triangle at 16px is easily mistaken for `shapes`.
const Network: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <line x1="9.3" y1="7" x2="14.7" y2="7" />
    <line x1="7.8" y1="9.3" x2="10.7" y2="14.6" />
    <line x1="16.2" y1="9.3" x2="13.3" y2="14.6" />
    <circle cx="6.5" cy="7" r="2.6" />
    <circle cx="17.5" cy="7" r="2.6" />
    <circle cx="12" cy="17" r="2.6" />
  </svg>
);

const Shapes: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M8.5 3.5l4.5 7H4Z" />
    <circle cx="16.5" cy="7" r="3.2" />
    <rect x="4" y="14" width="7" height="6.5" rx="1" />
    <rect x="13.5" y="14" width="6.5" height="6.5" rx="1" />
  </svg>
);

// A magician's top hat with a baton laid across it, plus two sparks. The mark for
// "conjure me a playlist" -- the criteria form takes a few constraints and pulls a
// result out of the hat.
//
// The hat is a brim line plus a tapered crown rather than an outlined silhouette:
// at 16px a closed hat shape fills in and reads as a solid blob, whereas the open
// crown-over-brim keeps two distinct strokes. The baton is one diagonal with a
// contrasting tip, and the sparks are 4-point stars -- at nav-row size a 6-point
// star loses its points, so 4 is the honest maximum.
const MagicHat: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M8 12.5V6.2c0-1 .8-1.7 1.8-1.7h2.4c1 0 1.8.7 1.8 1.7v6.3" />
    <path d="M5.2 12.6h11.6" />
    <path d="M14.6 16.8l5.6-6.2" />
    <path d="M19.4 11.5l1.6 1.4" />
    <path d="M4.6 17.6l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5Z" />
    <path d="M18.7 3.2l.4 1.1 1.1.4-1.1.4-.4 1.1-.4-1.1-1.1-.4 1.1-.4Z" />
  </svg>
);

// A turntable: platter, spindle, record groove and tonearm. The player section is
// "the current track with artwork", and a record player is the one object that says
// that without a music glyph in the set.
//
// The tonearm crosses onto the platter rather than stopping at its edge -- an arm
// that stops short reads as a stray tick at 16px. The pivot dot is filled so the
// arm has an anchor when the strokes thin out.
const RecordPlayer: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="2.5" y="4.5" width="19" height="15" rx="2" />
    <circle cx="10.5" cy="12" r="5" />
    <circle cx="10.5" cy="12" r="1.1" fill="currentColor" stroke="none" />
    <path d="M18.4 7.6v4.2c0 1.4-1.1 2.6-2.5 3.4l-1.6.9" />
    <circle cx="18.4" cy="7.2" r="1" fill="currentColor" stroke="none" />
  </svg>
);

// An open book with a quill laid across it. At 16px the book is a plain
// silhouette and the quill a single stroke — a feathered nib turns to mush at
// nav-row size, so the diagonal plus the split tip is what reads as "quill".
const Quote: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M3.5 6.2c2.6-1 5.2-1 7.8.6v11c-2.6-1.6-5.2-1.6-7.8-.6Z" />
    <path d="M11.3 6.8c1.2-.7 2.4-1.1 3.6-1.2" />
    <path d="M11.3 17.8v-11" />
    <path d="M20.5 3.5c-1.2 3.4-3.4 6.2-6.4 8.4l-1.7 1.2 1-1.9c1.8-3.4 4.2-6 7.1-7.7Z" />
    <path d="M14.7 10.3l1.4 1.5" />
  </svg>
);

// A new journal entry: a quill pen, nib down, drawn on the diagonal.
//
// Was a notebook-with-a-plus until it was swapped for the pen — writing is the
// act this section is for, and the plus said "add" without saying what. Still
// deliberately not `quote` (a book *with* a quill, which reads as "a quotation"
// and is what Journal's Report section wears): this one is the pen alone, so
// the two don't collide at nav size.
//
// The shaft is one stroke and the feather one closed outline with two barbs cut
// into it. A fully feathered plume turns to mush at 16px — the diagonal, the
// split nib and a couple of barbs are what still read as "quill" that small.
const NewJournal: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The plume: a leaf-shaped vane sweeping down from the top right. */}
    <path d="M20 4c0 5.5-2.2 9.4-5.4 11.6-1.7 1.2-3.6 1.8-5.3 2L8 18c.4-1.8 1.1-3.8 2.4-5.5C12.7 9.2 16 6.1 20 4Z" />
    {/* Two barbs, suggesting the feather's edge without drawing every one. */}
    <path d="M15.6 6.8c-1 1.9-2.3 3.6-3.8 5" />
    <path d="M17.8 9.4c-1.2 1.6-2.7 3-4.4 4.1" />
    {/* The shaft running on to the nib, and the split tip that writes. */}
    <path d="M8 18 4 22" />
    <path d="M6.6 19.4 5 18.6" />
  </svg>
);

// A stock quote: the price board with an up-tick running across it. Distinct from
// `quote` (a quotation — book and quill) on purpose; they used to share that key
// and read as the wrong sense of the word in this module.
const StockQuote: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="4.5" width="18" height="15" rx="2" />
    <path d="M6.5 14.5l3.5-3.5 2.5 2.5 4.5-4.5" />
    <path d="M14 9h3v3" />
  </svg>
);

const ListRows: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <line x1="4" y1="7" x2="20" y2="7" />
    <line x1="4" y1="12" x2="20" y2="12" />
    <line x1="4" y1="17" x2="14" y2="17" />
  </svg>
);

const Chart: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M4 20V4" />
    <path d="M4 20h16" />
    <rect x="8" y="12" width="3" height="5" />
    <rect x="14" y="8" width="3" height="9" />
  </svg>
);

const Upload: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 16V5" />
    <path d="M8 9l4-4 4 4" />
    <path d="M5 19h14" />
  </svg>
);

const Newspaper: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M4 5.5h12a1 1 0 0 1 1 1V19H5.5A1.5 1.5 0 0 1 4 17.5Z" />
    <path d="M17 8.5h2a1 1 0 0 1 1 1v8a1.5 1.5 0 0 1-3 0" />
    <line x1="7" y1="9" x2="14" y2="9" />
    <line x1="7" y1="12" x2="14" y2="12" />
    <line x1="7" y1="15" x2="11" y2="15" />
  </svg>
);

const Plus: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <line x1="12" y1="5" x2="12" y2="19" />
    <line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

// A sticky note with the corner turned up. The fold is the whole read at 16px —
// a plain rounded square is a card, a button, or anything else; the clipped
// corner plus the diagonal is what says "note stuck onto something".
const Note: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M5 4.5h9.5L19.5 9.5V19a.5.5 0 0 1-.5.5H5a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5Z" />
    <path d="M14.5 4.5v5h5" />
    <line x1="7.5" y1="13" x2="14" y2="13" />
    <line x1="7.5" y1="16" x2="12" y2="16" />
  </svg>
);

// A wall calendar: the page, the binding bar across the top, two rings above it,
// and a single marked day.
//
// The header bar is filled rather than outlined so the glyph still reads as a
// calendar at 16px, where an empty bar and the page below it merge into one
// rectangle. Only one day is marked, not a full 4x3 grid of dots -- at nav-row
// size a complete grid turns to grey mush, and one dot still says "a date".
const Calendar: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
    <path d="M3.5 9.5h17" fill="currentColor" stroke="currentColor" />
    <line x1="8" y1="3" x2="8" y2="6" />
    <line x1="16" y1="3" x2="16" y2="6" />
    <circle cx="8.5" cy="13.5" r="1.1" fill="currentColor" stroke="none" />
  </svg>
);

// A clipboard: the board, the clip at its top, and two ruled lines.
//
// The mark for the Log section -- a running record of things that happened,
// which is what a clipboard reads as. Distinct from `note` (a jotting you start
// from, used by Templates) and from `list` (Entries), the two glyphs it sits
// nearest in the section panel.
const Clipboard: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M9 4.5H7a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 7 20.5h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-2" />
    <rect x="9" y="2.5" width="6" height="4" rx="1.2" />
    <line x1="8.5" y1="11.5" x2="15.5" y2="11.5" />
    <line x1="8.5" y1="15" x2="13" y2="15" />
  </svg>
);

// A paper clip. Drawn as one open stroke rather than a closed loop: at nav-row
// size the inner gap of a true double-bend fills in and the glyph turns into a
// solid blob.
const Clip: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M16.5 8.2 9.3 15.4a2.4 2.4 0 0 0 3.4 3.4l7.1-7.2a4.3 4.3 0 0 0-6.1-6.1l-7.1 7.2a6.2 6.2 0 0 0 8.7 8.7" />
  </svg>
);

const Shield: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 3l7 3v5.5c0 4.2-2.9 8-7 9.5-4.1-1.5-7-5.3-7-9.5V6l7-3Z" />
    <path d="M9.5 12l1.8 1.8 3.2-3.6" />
  </svg>
);

// A closed padlock: shackle arc above a rounded body. The shackle is drawn as a
// separate path rather than one continuous outline so it stays legible at 12px,
// which is the size the journal's locked-entry marker renders at.
const Lock: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M8 10V7a4 4 0 0 1 8 0v3" />
    <rect x="5" y="10" width="14" height="10" rx="2" />
    <path d="M12 14v2" />
  </svg>
);

// A circular arrow. Drawn as a three-quarter arc with a gap at the top right
// and a chevron head closing it: a full circle plus an arrowhead reads as a
// clock at 16px, and the open gap is what makes the direction legible.
const Refresh: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M20 12a8 8 0 1 1-2.34-5.66" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
);

/* Row-action glyphs. Not nav keys — they live here so the app keeps one
   monochrome glyph registry rather than a pencil per view. */
const Pencil: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M4 20h4l10-10a2.5 2.5 0 0 0-3.5-3.5L4.5 16.5z" />
    <path d="M13.5 6.5l4 4" />
  </svg>
);

const Trash: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M4 7h16" />
    <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
    <path d="M6.5 7l.8 12a1.5 1.5 0 0 0 1.5 1.4h6.4a1.5 1.5 0 0 0 1.5-1.4l.8-12" />
    <path d="M10 11v6M14 11v6" />
  </svg>
);

const Search: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <line x1="15.2" y1="15.2" x2="20.5" y2="20.5" />
  </svg>
);

// Two four-point sparkles, one large and one small — the established mark for "ask a
// language model". It opens the Consult AI dialog in the ticker viewer.
//
// Drawn to be legibly NOT the favourite star it sits beside, which is the whole
// constraint on it: that star is a five-point *outline*, so this is four-point and
// *filled*, and it is two shapes rather than one. Concave four-point spikes keep their
// points at 16px where a five-point star's would close up, and the second spark is what
// stops a single sparkle reading as "a star someone drew badly".
const AiSpark: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path
      d="M10 3.2l1.7 4.6 4.6 1.7-4.6 1.7L10 15.8l-1.7-4.6L3.7 9.5l4.6-1.7z"
      fill="currentColor"
      stroke="none"
    />
    <path
      d="M17.6 14.2l.95 2.55 2.55.95-2.55.95-.95 2.55-.95-2.55-2.55-.95 2.55-.95z"
      fill="currentColor"
      stroke="none"
    />
  </svg>
);

const Star: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 3.6l2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 17l-5.25 2.75 1-5.85L3.5 9.75l5.9-.85z" />
  </svg>
);

/* The filled twin of `Star`, for the on state of a favorite toggle. Outline vs
   solid is what carries the state here, so the two must stay the same silhouette —
   a different shape would read as a different concept rather than a different
   state. */
const StarFilled: IconComponent = (props) => (
  <svg {...shared} {...props} fill="currentColor">
    <path d="M12 3.6l2.6 5.3 5.9.85-4.25 4.15 1 5.85L12 17l-5.25 2.75 1-5.85L3.5 9.75l5.9-.85z" />
  </svg>
);

/* A heart, for the favourite toggle on the home screen's random photo card.

   A second favourite mark alongside `star`, which is not a duplication to be tidied
   away: the star means "a symbol I want to reach quickly" in the stocks module, and
   this means "a picture I want to keep". Sharing one glyph would make the favourites
   list on one screen look like the jump list on the other. */
const Heart: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 20.3l-1.45-1.32C5.4 14.36 2 11.28 2 7.5A4.5 4.5 0 0 1 6.5 3c1.74 0 3.41.81 4.5 2.09A5.98 5.98 0 0 1 15.5 3 4.5 4.5 0 0 1 20 7.5c0 3.78-3.4 6.86-8.55 11.48z" />
  </svg>
);

/* The filled twin of `Heart`, for the on state. Outline vs solid is what carries the
   state here, so the two must stay the same silhouette — a different shape would read
   as a different concept rather than a different state. Same rule as `star`. */
const HeartFilled: IconComponent = (props) => (
  <svg {...shared} {...props} fill="currentColor">
    <path d="M12 20.3l-1.45-1.32C5.4 14.36 2 11.28 2 7.5A4.5 4.5 0 0 1 6.5 3c1.74 0 3.41.81 4.5 2.09A5.98 5.98 0 0 1 15.5 3 4.5 4.5 0 0 1 20 7.5c0 3.78-3.4 6.86-8.55 11.48z" />
  </svg>
);

/* A stack of photographs with a heart on the top one: the mark for "the pictures I
   have kept", on the Random Photo card's button that opens the My Favorite Photos
   screen.

   Its own glyph rather than reusing `heart`, and that distinction is the whole point.
   The heart immediately to its left is a TOGGLE whose outline-vs-solid state says
   whether THIS photograph is kept; this button is a DESTINATION. Drawn with the same
   glyph, the card's header read as two hearts doing different things, which is how it
   shipped and why it needed fixing.

   Not `photo` either: that is the card's own title mark, and a header whose title icon
   and last button are identical is no clearer than two hearts.

   The stack is what carries "several, collected" — two offset rectangles behind the
   front one. At 16px the back edges read as a thickness rather than as three countable
   frames, which is the intent: the heart is the detail that has to survive, so it sits
   in the front frame's open middle with nothing crossing it. */
const PhotoStack: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The two frames behind, drawn as open edges rather than whole rectangles — a
        full outline at this size closes into a grey block. */}
    <path d="M7.5 5.5h9a1.5 1.5 0 0 1 1.5 1.5" />
    <path d="M5.5 8h11.5" opacity="0.55" />
    {/* The front frame, and the kept photograph's heart inside it.

        The heart is FILLED while everything around it is stroked, which is not an
        inconsistency: at 16px it is about 5px across, and an outline heart that small
        loses its inner counter — the two strokes meet and it reads as a blob. Solid, it
        stays a heart. `HeartFilled` and `star-filled` are drawn the same way. */}
    <rect x="3.5" y="10" width="14" height="9.5" rx="1.6" />
    <path
      d="M10.5 17.2c-1.9-1.55-2.9-2.5-2.9-3.5a1.45 1.45 0 0 1 2.9-.5 1.45 1.45 0 0 1 2.9.5c0 1-1 1.95-2.9 3.5z"
      fill="currentColor"
      stroke="none"
    />
  </svg>
);

/* A folder with a photograph's horizon inside it: the mark for "open the folder this
   picture came from", on the Random Photo card's header.

   Deliberately NOT a plain folder. This button sits two controls from `photo-stack`
   (favourites) and one from a heart, so a bare folder would read as "files" in a row
   that is otherwise entirely about pictures. The tab and the hill together say
   "a folder OF photos", which is what is on the other side of the click.

   Drawn to survive 16px, the size it renders at in that header: the tab is one short
   stroke, and the picture inside is a single hill and a sun rather than a scene — at
   this size any more detail closes into a grey block, the same reason `PhotoStack`
   draws its back frames as open edges. */
const PhotoFolder: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The folder: tab, then the body as one rounded rect. */}
    <path d="M3.5 7.5V6.4A1.4 1.4 0 0 1 4.9 5h3.4l1.6 2.5" />
    <rect x="3.5" y="7.5" width="17" height="11.5" rx="1.6" />
    {/* The photograph inside — a sun and a hill, the same two marks `Photo` uses, so
        the pair read as the same subject at a glance. */}
    <circle cx="8.4" cy="11.6" r="1.15" />
    <path d="M4.6 17.2l3.6-3.1 2.5 2.1 2.6-2.9 5.9 5" />
  </svg>
);

/* A plain folder: the mark for "files on disk" — Tools → File Center's section, and its
   folder rows. Added because the only folder here, `photo-folder`, deliberately means
   "a folder OF photos" and would mislabel a general file manager.

   The same tab and body as `PhotoFolder`, empty, so the two read as one family and the
   picture inside is the only difference. */
const Folder: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M3.5 7.5V6.4A1.4 1.4 0 0 1 4.9 5h3.4l1.6 2.5" />
    <rect x="3.5" y="7.5" width="17" height="11.5" rx="1.6" />
  </svg>
);

/* A framed photograph: a rounded rect, a sun, and a hill. The mark for "show me the
   pictures", used on the journal calendar's per-day and per-month photo buttons.

   Drawn to survive 14px, which is the size it renders at inside a calendar cell: one
   frame, one circle and one ridge, with nothing else competing. A stack-of-photos
   glyph was tried first and turned to mush at that size — the offset second frame
   reads as a smudge rather than as depth. */
const Photo: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
    <circle cx="8.75" cy="9.75" r="1.6" />
    <path d="M3.5 16.5l4.75-4.25 4 3.5 3.25-2.75 4.5 4" />
  </svg>
);

/* A photo album: a bound book, with a picture on its cover.

   The mark for the Picture Gallery's Albums section — "a collection someone assembled
   and named", as against the three photo glyphs already here, which all mean "pictures"
   in some arrangement. That distinction is the reason it is drawn rather than reusing
   one of them:

     `photo`         one framed picture. The module's own mark, and the Home screen
                     section — a header whose title icon and nav row match says nothing.
     `photo-folder`  a folder of pictures, i.e. WHERE ON DISK they are. An album is the
                     opposite idea: photographs from any number of folders, gathered by
                     hand. Reusing it would say the section browses the archive.
     `photo-stack`   several pictures with a heart, already spoken for by Favorites.

   The BINDING is what carries "album" and it is the only part that must survive 16px:
   the spine band down the left, drawn as a second vertical rule inset from the cover
   edge. A book without it is a rounded rectangle, which is `window` — and the Albums
   row sits in the same panel as Home screen and Favorite photos, so the three have to
   be told apart at a glance in a 20px column.

   The picture on the cover is a sun and a hill, the same two marks `photo` and
   `photo-folder` use, so all four read as one subject.

   It is printed DIRECTLY ON THE COVER with no frame around it, which is the one thing
   here that was got wrong first and fixed by rendering it. A mounted photograph — the
   obvious drawing, a little rect with the scene inside — leaves the scene about 7px
   wide once the cover and spine have taken their share, and at 16px the frame, the sun
   and the ridge close into a single dark blob. Dropping the frame buys those pixels
   back for the two marks that carry the meaning, and the cover's own outline already
   does the framing. */
const Album: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The cover, and the spine band inset from its left edge. */}
    <rect x="4" y="3.5" width="16" height="17" rx="1.8" />
    <path d="M7.5 3.5v17" />
    {/* The picture, printed straight onto the cover — no frame around it. */}
    <circle cx="11.7" cy="9.3" r="1.15" />
    <path d="M9.4 15.2l3-2.7 2 1.75 2.3-2.1" />
  </svg>
);

/* Vinyl record: the disc, one groove arc for the sheen, and the centre label with its
   spindle hole. Two rings and a dot is the minimum that still reads as a record at 16px. */
const Vinyl: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="9" />
    <path d="M6.8 12a5.2 5.2 0 0 1 5.2-5.2" />
    <circle cx="12" cy="12" r="2.8" />
    <circle cx="12" cy="12" r="0.5" />
  </svg>
);

/* Musician: a bust in an 18th-century powdered wig (think Mozart) -- the wig arch with a
   curl each side, the face, and a cravat over the shoulders. */
const Musician: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M8.8 10.5C8.3 6 10 3.5 12 3.5s3.7 2.5 3.2 7" />
    <circle cx="7.4" cy="11.6" r="1.5" />
    <circle cx="16.6" cy="11.6" r="1.5" />
    <path d="M9 10.8v1.2a3 3 0 0 0 6 0v-1.2" />
    <path d="M5 21c0-3 3-4.6 7-4.6s7 1.6 7 4.6" />
    <path d="M10.5 16.9L12 19l1.5-2.1" />
  </svg>
);

/* ---------------------------------------------------------------------------------
   The six Arcade games. One glyph each, so a game card is recognisable before its
   name is read.

   These are the only glyphs with no entry in `scripts/gen-icon-glyphs.mjs`, and that
   is deliberate rather than an omission: no icon set ships "a 2048 tile" or "a sudoku
   box", and the near-misses (a generic grid, a gamepad) would make three of the six
   cards indistinguishable. `TreeIcon` falls back to the hand-drawn glyph for anything
   the active set doesn't cover, so these draw identically in every set.

   All six are drawn to survive 16px, which is the size they render at in a card
   header: few strokes, no interior detail that closes up.
--------------------------------------------------------------------------------- */

/* 2048: a rounded tile with a doubling arrow. Two nested tiles read as merging, which
   is the whole game — a bare square would be indistinguishable from `grid`. */
const Game2048: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="3" width="11" height="11" rx="2" />
    <rect x="10" y="10" width="11" height="11" rx="2" />
  </svg>
);

/* Arrow Clearing: one arrow, pointing up-right off the board. The game is a maze of
   directional arrows, so a single unambiguous arrowhead is the clearest mark. */
const GameArrows: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M6 18L18 6" />
    <path d="M11 6h7v7" />
  </svg>
);

/* Tetris: an S-tetromino, drawn as four cells. The most recognisable piece silhouette
   that still reads at 16px — an I-piece is just a bar, and an L is an arrow. */
const GameTetris: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M3 14.5h7v-5h11v5h-7v5H3z" />
    <path d="M10 9.5v5" />
  </svg>
);

/* Sudoku: a 3x3 box with one cell filled. The filled cell is what separates this from
   `grid`, and it says "put a number here" without drawing an illegible digit. */
const GameSudoku: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
    <rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none" />
  </svg>
);

/* Blackjack: two overlapping cards. The offset pair is the mark for a dealt hand;
   a single card would read as a document or a window. */
const GameBlackjack: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="8.5" y="4" width="11" height="15" rx="2" />
    <path d="M12.5 20.5H6a1.5 1.5 0 01-1.5-1.5V7" />
  </svg>
);

/* Minesweeper: a mine — a filled disc with spikes. Filled rather than outlined
   because at 16px an outlined disc behind spikes reads as a gear. */
const GameMinesweeper: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="5.5" fill="currentColor" stroke="none" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" />
  </svg>
);

/* Mahjong Match: a tile with a bamboo mark, drawn as a rounded upright rectangle with
   a stack line behind it. The offset back edge is what says "a thick block in a stack"
   rather than "a card" at 16px, which is the distinction that matters next to the
   Blackjack glyph in the same list. */
const GameMahjongMatch: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="8.5" y="4.5" width="12" height="15" rx="2" />
    <path d="M8.5 7.5h-3a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3" />
    <path d="M14.5 9v6M12.5 11h4" />
  </svg>
);

/* Pac-Man: the disc with a wedge bitten out of it, plus one pellet ahead of the mouth.
   Filled rather than outlined — an outlined wedge reads as a pie chart at 16px, and the
   filled silhouette is the single most recognisable shape in the arcade. The pellet is
   what fixes the reading as "eating" rather than "a slice missing", and it also gives
   the glyph the leftward motion the other game marks lack. */
const GamePacman: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path
      d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 7.8-4.5L12 12l7.8-4.5A9 9 0 0 0 12 3z"
      fill="currentColor"
      stroke="none"
    />
    <circle cx="20.5" cy="12" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

/* Pictionary: a pencil drawing a line that is already a recognisable shape.
   The pencil sits top-right on the diagonal every drawing tool here uses, and the mark
   it leaves is a small peaked outline — enough to read as "a drawing in progress"
   rather than as a note being written, which is what a pencil over a straight rule
   would say. Outlined rather than filled, unlike Pac-Man: this glyph is about the
   *line*, so a solid silhouette would lose the one thing it is drawing. */
const GamePictionary: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The pencil: body, then the tip, pointing down-left at the mark. */}
    <path d="M20.5 3.5a2.1 2.1 0 0 0-3 0l-5.4 5.4 3 3 5.4-5.4a2.1 2.1 0 0 0 0-3z" />
    <path d="M12.1 8.9 9.4 11.6l3 3 2.7-2.7" />
    {/* The line being drawn — a peak, the shape a child draws for a mountain or a roof. */}
    <path d="M3.5 20.5h13" />
    <path d="M5.5 20.5 9 14l2.6 4.2" />
  </svg>
);

/* Word Wizard: three square letter tiles, the middle one raised, with a short stroke on
   each for a letter. Square tiles rather than a book or a speech bubble, because "tiles
   that spell" is the game; the step keeps three squares from reading as a progress bar. */
const GameWordWizard: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <rect x="2.5" y="10" width="6" height="6" rx="1" />
    <rect x="9" y="7" width="6" height="6" rx="1" />
    <rect x="15.5" y="10" width="6" height="6" rx="1" />
    <path d="M4.5 13.5h2M11 10.5h2M17.5 13.5h2" />
    <path d="M3 19.5h18" />
  </svg>
);

/* Battleship: a hull sitting on the waterline with a superstructure and funnel, and a
   wave underneath. Side-on rather than a crosshair or a grid, because a grid would read
   as Sudoku or Minesweeper beside it in the same list — the ship is the game. */
const GameBattleship: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M2.5 13.5h19l-2.5 4h-14z" />
    <path d="M8 13.5v-3h7v3" />
    <path d="M11 10.5V7.5h2v3" />
    <path d="M2.5 20.5c1.5-1 3-1 4.5 0s3 1 4.5 0 3-1 4.5 0 3 1 4.5 0" />
  </svg>
);

/* Chess: a knight in profile, standing on its base.

   The knight rather than a board, and rather than a king, for two reasons. A board at
   16px is a grey square indistinguishable from Sudoku's and Minesweeper's, which sit a
   few cards away in the same list. And a king is a crowned cylinder that reads as a
   chess piece only if you already know — the knight's head is the one chess silhouette
   that survives being shrunk. */
const GameChess: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The head and neck: muzzle out to the left, mane sweeping down to the right. */}
    <path d="M9 4.5 7 7.5l-1.5 1a3.5 3.5 0 0 0-1.5 2.9V13l2.5-1.5L8 13l2-1.5v5h5.5v-5c0-3.5-2-6-4.5-7Z" />
    {/* The base it stands on. */}
    <path d="M7 16.5h11l1 4H6z" />
    {/* The eye — one dot, which at this size is all that will hold. */}
    <path d="M10.5 8.1h.01" />
  </svg>
);

/* The 24 Game: + − × ÷ in a 2x2. The four operations are the whole rule set; two
   overlapping cards would be Blackjack's mark, which sits a few cards away. */
const Game24: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M7.5 4v7M4 7.5h7" />
    <path d="M13 7.5h7" />
    <path d="M4.5 13.5l6 6M10.5 13.5l-6 6" />
    <path d="M13 16.5h7" />
    <path d="M16.5 13.5h.01M16.5 19.5h.01" />
  </svg>
);

/* A rocket launching: the nose-cone body on a diagonal, one porthole, two fins and a
   short exhaust plume off the tail. The "launch module" button on the home screen's
   cards.

   Drawn on the diagonal rather than upright, and with the plume, because at 16px an
   upright rocket is a rounded rectangle that reads as a pill or a thermometer — the tilt
   plus the trailing strokes are what say "taking off" at that size. Deliberately not
   `flash` (which already means "do this automatically") and not an arrow (which would
   read as a row-expand chevron beside the card's real one). */
const RocketLaunch: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The body: nose at top-right, tapering down to the tail at bottom-left. */}
    <path d="M14.5 3.5c2.5 1 5 3.5 6 6l-7.5 7.5-4.5-4.5L14.5 3.5Z" />
    {/* The porthole, up near the nose. */}
    <circle cx="15.5" cy="8.5" r="1.5" />
    {/* Two fins either side of the tail. */}
    <path d="M8.5 12.5 5 13l-1.5 3.5 3 1M11.5 15.5 11 19l3.5 1.5 1-3" />
    {/* The plume: two short strokes trailing off the tail. */}
    <path d="M7 17 4.5 19.5M9.5 19.5 8 21" />
  </svg>
);

// A map pin: the teardrop and its hole. The mark for one saved place, in
// Journal's Location Manager.
//
// The hole is a real circle rather than a filled dot -- at 16px a solid centre
// closes the teardrop into a balloon, and the ring is what keeps it reading as
// a pin. Deliberately distinct from `map` (several places), which sits beside it
// in the same section panel.
const MapPin: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M12 21.5s7-6.4 7-11.5a7 7 0 1 0-14 0c0 5.1 7 11.5 7 11.5Z" />
    <circle cx="12" cy="10" r="2.6" />
  </svg>
);

/* A thumbtack seen side-on: the flat head, the collar flaring down to the skirt, and
   the needle below it. Journal's pinned-entry toggle.

   Deliberately NOT `pin` (a map pin). That teardrop means a saved *place* and is drawn
   on this same entry form by the location picker, so reusing it would make one glyph
   mean two things on one screen.

   A CLOTHESPIN WAS DRAWN FIRST AND REJECTED, which is worth recording so it isn't
   retried: at 16px two parallel legs and a spring collapse into an "H" or an upside-down
   "T", and the filled twin becomes a solid block with no peg left in it. Six peg
   variants were rendered at 16/24/48 before this was abandoned — the metaphor is lovely
   and simply does not survive icon size. An angled peg on a washing line was the best of
   them and still failed below 24px.

   THE SKIRT IS DELIBERATELY WIDE. A narrower flare (the first tack drawn) thins to
   almost nothing at 16px and reads as a nail. The wide skirt is what keeps the tack
   legible, and it is what makes the filled twin differ unmistakably from the outline. */
const Pushpin: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The flat head, pressed by a thumb. */}
    <path d="M7 3.6h10" />
    {/* The collar down from the head, flaring out to the skirt. */}
    <path d="M9.6 3.6v4.9L6 13.2h12L14.4 8.5V3.6" />
    {/* The needle. */}
    <path d="M12 13.4v7.2" />
  </svg>
);

/* The filled twin of `Pushpin`, for the on state of the pinned toggle. Outline vs solid
   carries the state, so the silhouette must stay identical — a different shape would
   read as a different concept rather than the same one switched on. Only the body
   fills; the head bar and the needle stay strokes, so the tack keeps its outline at
   16px instead of becoming one lozenge. */
const PushpinFilled: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M7 3.6h10" />
    <path d="M9.6 3.6v4.9L6 13.2h12L14.4 8.5V3.6Z" fill="currentColor" />
    <path d="M12 13.4v7.2" />
  </svg>
);

/* Two offset sheets — the long-standing "duplicate" drawing. Journal's Clone button,
   which starts a new entry from an existing one.

   THE BACK SHEET IS DRAWN AS AN OPEN CORNER, not a full second rectangle. Two complete
   overlapping rectangles put a four-sided box inside another four-sided box, and at 16px
   the shared region fills with parallel strokes that read as a grid or a window rather
   than as two pages. Showing only the two sides of the back sheet that actually clear
   the front one says "there is a second sheet behind this" with half the ink, and it is
   what keeps the pair legible at nav size.

   The front sheet is the plain one and sits lower-right, so the glyph reads as the copy
   being pulled off the top of the original — the direction a clone actually goes. */
const Copy: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The front sheet: the new entry. */}
    <rect x="9" y="9" width="11.5" height="11.5" rx="2" />
    {/* The back sheet, as the corner that clears it: the entry being cloned. */}
    <path d="M6 15H5.5A2 2 0 0 1 3.5 13V5.5a2 2 0 0 1 2-2H13a2 2 0 0 1 2 2V6" />
  </svg>
);

// A folded paper map: three panels, the fold lines between them, and the
// zig-zag top and bottom edges the folds make. Journal's Location Map -- many
// places at once, which is the whole distinction from `pin`.
//
// The panels alternate up and down rather than sitting flat, because a flat
// three-column rectangle at nav-row size is a table, not a map.
const FoldedMap: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M3.5 6.5 9 4.5l6 2 5.5-2v13l-5.5 2-6-2-5.5 2v-13Z" />
    <line x1="9" y1="4.5" x2="9" y2="17.5" />
    <line x1="15" y1="6.5" x2="15" y2="19.5" />
  </svg>
);

/* A chef's hat: the pleated crown and the band it sits on. Household's recipe box.

   Drawn rather than borrowed because the three glyphs that might have stood in all
   say something else in a nav this one shares:

     `note`   a page of text. A recipe IS a page of text, which is the problem — the
              glyph would name the content, not the place, and `note` is already the
              Scratchpad's.
     `list`   rows of anything. Ingredients are a list, but so is every other section
              in the app that uses it.
     `book`   a module concept, not a tree one, and already Journal's territory.

   The CROWN'S SILHOUETTE is what has to survive 16px, so it is three arcs meeting a
   flat band and nothing else — no pleat lines down the crown. Those were drawn first
   and removed after rendering: at nav-row size four vertical strokes inside an already
   rounded shape turn the hat into a scribble, and the outline alone still reads as a
   chef's hat because nothing else in the set is that shape. */
const ChefHat: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* The crown: three lobes over a flat shoulder line. */}
    <path d="M6.5 13.5a3.6 3.6 0 1 1 1.3-6.6 4 4 0 0 1 7.4 0 3.6 3.6 0 1 1 1.3 6.6" />
    {/* The band, closed across the bottom so the hat sits on something. */}
    <path d="M6.5 13.5v5.2a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1v-5.2" />
    <line x1="6.5" y1="16.3" x2="17.5" y2="16.3" />
  </svg>
);

/* A till slip: a rectangle with a torn bottom edge and two lines of print.

   Household's paperwork — receipts and the HSA. The TORN EDGE is the whole glyph: a
   plain rectangle with lines in it is `note`, and the zig-zag is the one mark that
   says "this came out of a machine" rather than "someone wrote this".

   Two print lines, not three or four. A receipt's real content is a column of figures,
   but at 16px each extra rule closes the gap to its neighbour and the slip fills in
   solid — two lines of differing length reads as "itemised" and still has air in it. */
const Receipt: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* Square at the top, torn across the bottom. */}
    <path d="M5.5 20.5V4.5a1 1 0 0 1 1-1h11a1 1 0 0 1 1 1v16l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4Z" />
    {/* The print: short line, long line. */}
    <line x1="8.75" y1="8" x2="15.25" y2="8" />
    <line x1="8.75" y1="11.5" x2="13" y2="11.5" />
  </svg>
);

/* A coin seen face-on with a dollar sign struck into it.

   The "expenses around this date" buttons in the Journal — the entry viewer's header
   and the calendar's open-day panel.

   The CIRCLE is what makes it work at this size. A bare "$" is a glyph from the type
   stream, not a mark: beside the running-shoe button it reads as a stray character
   rather than a control, and it has no silhouette to recognise at a glance. Struck
   into a coin it becomes a disc like every other icon in the row.

   The S is drawn as one stroke, not a letterform, and the stem crosses it top and
   bottom with a little overhang either end — at 16px a stem that stops flush with the
   curve disappears into it and the coin reads as a plain circle. */
const Money: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    {/* The S, top curve then bottom curve, as one path. */}
    <path d="M14.4 9.1a2.4 2.4 0 0 0-2.4-1.3c-1.4 0-2.4.8-2.4 1.9s.9 1.6 2.4 1.9 2.4.8 2.4 1.9-1 1.9-2.4 1.9a2.4 2.4 0 0 1-2.4-1.3" />
    {/* The stem, overhanging the curve at both ends. */}
    <line x1="12" y1="6.1" x2="12" y2="17.9" />
  </svg>
);

/* A face seen head-on: a circle, two eyes, a smile. The Journal entry viewer's
   "Show interesting person info" button, beside the $ coin. Eyes are small filled
   dots rather than strokes so they survive at 16px. */
const Face: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="9.2" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="10" r="0.9" fill="currentColor" stroke="none" />
    <path d="M8.6 14a4 4 0 0 0 6.8 0" />
  </svg>
);

/* A cloud: a flat base and two rounded humps, the right one taller. The phone
   entry form's Weather chip. One closed outline, so it reads at 16px. */
const Cloud: IconComponent = (props) => (
  <svg {...shared} {...props}>
    <path d="M7 18.5h10.5a3.75 3.75 0 0 0 .4-7.48A5.75 5.75 0 0 0 6.9 10.6 3.95 3.95 0 0 0 7 18.5Z" />
  </svg>
);

/* A cardboard box, three-quarter on: the top face as a rhombus, two side faces below
   it, the front edge, and a strip of tape across the lid. Household's Home Products
   group heading.

   Three-quarter rather than a flat square with a lid line: at 16px a front-on box is a
   rectangle, which half the glyphs in the tree already are. The visible top face is
   what makes it read as a solid thing rather than a page. */
const Box: IconComponent = (props) => (
  <svg {...shared} {...props}>
    {/* Outline: the top rhombus and both side faces in one path. */}
    <path d="M12 3.5 19.5 7.25v9.5L12 20.5l-7.5-3.75v-9.5L12 3.5Z" />
    {/* The near edges meeting at the front corner. */}
    <path d="M4.5 7.25 12 11l7.5-3.75M12 11v9.5" />
    {/* The tape across the lid. */}
    <path d="m8.25 5.4 7.5 3.75" />
  </svg>
);

const TREE_ICONS = {
  flash: Flash,
  note: Note,
  calendar: Calendar,
  clipboard: Clipboard,
  clip: Clip,
  shield: Shield,
  refresh: Refresh,
  pencil: Pencil,
  trash: Trash,
  sliders: Sliders,
  gear: Gear,
  classroom: Classroom,
  list: ListRows,
  newspaper: Newspaper,
  plus: Plus,
  chart: Chart,
  upload: Upload,
  quote: Quote,
  "new-journal": NewJournal,
  "stock-quote": StockQuote,
  grid: Grid,
  window: Window,
  palette: Palette,
  info: Info,
  bell: Bell,
  warning: Warning,
  history: History,
  users: Users,
  database: Database,
  "csv-file": CsvFile,
  shapes: Shapes,
  network: Network,
  search: Search,
  magic: MagicHat,
  "ai-spark": AiSpark,
  player: RecordPlayer,
  star: Star,
  "star-filled": StarFilled,
  heart: Heart,
  "heart-filled": HeartFilled,
  "photo-stack": PhotoStack,
  photo: Photo,
  "photo-folder": PhotoFolder,
  folder: Folder,
  album: Album,
  vinyl: Vinyl,
  musician: Musician,
  "game-2048": Game2048,
  "game-arrows": GameArrows,
  "game-tetris": GameTetris,
  "game-sudoku": GameSudoku,
  "game-blackjack": GameBlackjack,
  "game-minesweeper": GameMinesweeper,
  "game-mahjong": GameMahjongMatch,
  "game-pacman": GamePacman,
  "game-pictionary": GamePictionary,
  "game-word-wizard": GameWordWizard,
  "game-battleship": GameBattleship,
  "game-chess": GameChess,
  "game-24": Game24,
  pin: MapPin,
  pushpin: Pushpin,
  "pushpin-filled": PushpinFilled,
  map: FoldedMap,
  recipe: ChefHat,
  receipt: Receipt,
  money: Money,
  rocket: RocketLaunch,
  lock: Lock,
  copy: Copy,
  face: Face,
  cloud: Cloud,
  box: Box,
} as const satisfies Record<TreeIconConcept, IconComponent>;

/**
 * One concept this table can draw.
 *
 * Derived from `TREE_ICON_NAMES` in `src/lib/icons` rather than from the table above,
 * and the table is checked against it with `satisfies`. That is what keeps the two in
 * step: a glyph added here without a name there fails typecheck, and vice versa. The
 * slot registry's test iterates the names to prove every `defaultConcept` resolves, and
 * it cannot import this file (it is under `src/lib/`, this imports React).
 */
export type TreeIconName = TreeIconConcept;

/**
 * Whether `TreeIcon` will actually draw something for this key.
 *
 * `TreeIcon` renders `null` for an unknown one, which is right inside a row — the
 * label still carries the meaning. Somewhere the icon is the *only* content (the
 * compact puck) that same `null` is a blank button, so the caller needs to be
 * able to check first and fall back.
 */
export function hasTreeIcon(name?: string): name is TreeIconName {
  return name !== undefined && name in TREE_ICONS;
}

/**
 * Row-action glyphs stay hand-drawn in every icon set. They are buttons, not
 * destinations: full-color artwork on an inline edit/delete control shouts, and on
 * `trash` specifically it weakens the destructive read that the monochrome glyph carries.
 */
const ALWAYS_CLASSIC = new Set<TreeIconName>([
  "pencil",
  "trash",
  "refresh",
  "search",
  "flash",
  // A locked journal entry is a *state* the reader toggles, sitting inline beside a
  // title at 12px. A themed set's own "security" artwork is usually a shield or a
  // badge, which is the read this glyph exists to avoid — see `lock` in
  // tree-icon-names.ts.
  "lock",
  // A favorite star is a *state*, carried by outline vs solid. A themed set
  // redrawing it would lose that distinction, so both stay hand-drawn.
  "star",
  "star-filled",
  // A favourited photo is a *state* too, carried by outline vs solid exactly as the
  // star is — and the heart is a toggle button on a card header, not a destination.
  "heart",
  "heart-filled",
  // The calendar's photo button is a 14px control inside a grid cell. Full-color
  // artwork at that size is a coloured blob, and it would fight the day number it
  // sits beside.
  "photo",
  // Sits beside the heart toggle in the Random Photo card's header. Its job is to be
  // legibly NOT that heart, which a themed set's own "favourites" artwork — very often
  // a heart — would undo.
  "photo-stack",
  // Sits in the same header as `photo-stack` and the heart, and has the same job: to be
  // legibly not either of them. A themed set's own folder artwork is usually a full-color
  // manila folder, which at 16px beside two monochrome controls reads as a stray icon.
  "photo-folder",
  // The Consult AI button in the ticker viewer's header, immediately beside the
  // favourite star. Same reasoning as `photo-stack`: its job is to be legibly not the
  // star, and a themed set's own "AI" artwork is very often a star or a sparkle, which
  // is exactly the confusion the glyph was drawn to avoid. It is a button, not a place.
  "ai-spark",
  // The "launch module" button on each home-screen card. An action, not a place: the
  // card's own title icon is what marks the place, and this sits right beside it — so a
  // themed set redrawing the rocket as full-color artwork would put two competing
  // illustrations on one title line at 16px.
  "rocket",
  // The monitor marker beside a ticker. A *state* glyph in the sense `star` and
  // `heart` are: its entire job is to read as "something is wrong here", at 16px,
  // next to a symbol. A themed set's "alert" artwork is usually a coloured shape
  // that reads as decoration, which would quietly turn a warning into a badge.
  // It is also a button, not a place, so no icon slot points at it.
  "warning",
  // The journal's pinned-entry toggle, on exactly the same rule as `star` and `lock`:
  // a *state* the reader flips by hand, carried by outline vs solid at 16px beside an
  // entry's title. A themed set redrawing one or both would lose that distinction — and
  // a themed "pin" is very often a map pin, which is the collision this pair was drawn
  // to avoid in the first place. A button, so no icon slot points at either.
  "pushpin",
  "pushpin-filled",
]);

/**
 * Whether the active set will draw this icon in its own colors rather than inheriting
 * `currentColor`. Callers use it to drop an accent tint that would otherwise fight the
 * artwork — the same rule `ICON_SETS.colorful` already drives for the module badge.
 *
 * False for a row action, and for any concept the set doesn't cover, since both of those
 * fall through to the hand-drawn glyph and *do* tint.
 */
export function useTreeIconIsColorful(name?: string): boolean {
  const { id, colorful } = useIconSet();
  if (!colorful || !hasTreeIcon(name)) return false;
  if (ALWAYS_CLASSIC.has(name)) return false;
  return Boolean(TREE_ICON_GLYPHS[id]?.[name]);
}

/**
 * A section icon in the reader's chosen icon set.
 *
 * Resolution order mirrors `ModuleIcon`: the active set's baked glyph, then the hand-drawn
 * one above. The fallback is load-bearing rather than defensive — no set covers all 23
 * concepts (flat-color has no paperclip), and a keyword-matched near-miss looks worse than
 * the drawing it would replace.
 */
export function TreeIcon({
  name,
  className,
}: {
  name?: string;
  className?: string;
}) {
  const { id } = useIconSet();
  if (!hasTreeIcon(name)) return null;

  const glyph = ALWAYS_CLASSIC.has(name) ? undefined : TREE_ICON_GLYPHS[id as ModuleIconSetId]?.[name];
  if (glyph) {
    return (
      <svg
        viewBox={`0 0 ${glyph.w} ${glyph.h}`}
        className={className}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: glyph.body }}
      />
    );
  }

  const Icon = TREE_ICONS[name];
  return <Icon className={className} aria-hidden="true" />;
}
