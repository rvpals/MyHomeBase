// Per-section reference for the Picture Gallery module. Each section shows only the
// part that applies to it; Home screen carries the module-wide overview. Pure content,
// no state, rendered inside a collapsed CollapsibleCard so it's there when wanted and
// out of the way when not. Mirrors games-instructions.tsx.

import type { GallerySection } from "./gallery-sections";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-base text-ink">{title}</h3>
      <div className="mt-1 flex flex-col gap-2 text-sm text-muted">{children}</div>
    </section>
  );
}

function HomeScreenInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        One photograph, drawn at random from the whole journal archive. The picture is the
        card — click it to open the viewer on the folder it came from, with the rest of that
        day&apos;s pictures beside it.
      </p>
      <Section title="How this module is laid out">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Home screen</strong> — the random photograph, redrawn
            whenever you ask.
          </li>
          <li>
            <strong className="text-ink">Favorite photos</strong> — every picture you&apos;ve
            kept, as a list you can select from.
          </li>
          <li>
            <strong className="text-ink">Albums</strong> — collections you put together
            yourself, from any folders, in any order.
          </li>
          <li>
            <strong className="text-ink">Magic List</strong> — a set conjured from a
            description: dates, file size, resolution, and how many you want.
          </li>
        </ul>
      </Section>
      <Section title="The card's buttons">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            The <strong className="text-ink">heart</strong> keeps this photograph, or stops
            keeping it. A filled heart means it&apos;s in your favorites.
          </li>
          <li>
            The <strong className="text-ink">folder</strong> opens the viewer on the folder
            this picture came from — the same thing clicking the picture does.
          </li>
          <li>
            The <strong className="text-ink">circular arrow</strong> draws another photograph
            without reloading the page. It stays busy until the new picture is actually on
            screen.
          </li>
          <li>
            The <strong className="text-ink">stack</strong> goes to Favorite photos, badged
            with how many you&apos;ve kept.
          </li>
        </ul>
      </Section>
      <Section title="Where the photographs come from">
        <p>
          The folder configured in the Journal module&apos;s configuration screen. Nothing is
          copied — this module reads that archive over the network share, so if the card says
          the folder can&apos;t be found or read, that&apos;s the path to check.
        </p>
      </Section>
    </>
  );
}

function FavoritesInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        Every photograph kept from the Home screen&apos;s heart button. Favorites are shared
        by the whole household rather than being per-person — a picture one person keeps is
        one everybody sees.
      </p>
      <Section title="What you can do here">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Slideshow</strong> plays the whole list, five seconds
            a picture.
          </li>
          <li>
            <strong className="text-ink">Tick a few rows</strong> to download them as a single
            zip, or to remove them in one go.
          </li>
          <li>
            <strong className="text-ink">Add a note</strong> to a favorite to record why you
            kept it.
          </li>
        </ul>
      </Section>
      <Section title="Removing a favorite">
        <p>
          Removing a photograph here only forgets it — the file itself stays in the archive
          untouched, and it can be drawn again on the Home screen.
        </p>
      </Section>
    </>
  );
}

function AlbumsInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        An album is a set of photographs you choose — from any folder, in any order. Like
        favorites, albums are shared by the whole household rather than being per-person.
      </p>
      <Section title="Making one">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">New album</strong> asks for a name and, if you
            want one, a description. Names have to be different from each other.
          </li>
          <li>
            To put a picture in it, open any photograph and press the{" "}
            <strong className="text-ink">+</strong> button in the top bar. That menu lists
            every album, and can make a new one on the spot without losing your place.
          </li>
          <li>
            A photograph can be in as many albums as you like, and putting it in one
            neither moves nor copies the file.
          </li>
        </ul>
      </Section>
      <Section title="What you can do with one">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Open</strong> it to see every picture in it; click
            any one to open the viewer and arrow through the album.
          </li>
          <li>
            <strong className="text-ink">Slideshow</strong> plays the album from the start,
            in the album&apos;s own order.
          </li>
          <li>
            <strong className="text-ink">Export</strong> downloads every picture as one zip
            file. Tick some of them first and the button exports just those.
          </li>
        </ul>
      </Section>
      <Section title="Deleting an album, and removing a photo from one">
        <p>
          Neither touches your photographs. Deleting an album removes the album only, and
          removing a picture from an album just unfiles it — in both cases every file stays
          in the archive exactly where it was.
        </p>
      </Section>
    </>
  );
}

function MagicListInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        A Magic List is a <strong className="text-ink">search</strong>, not a collection you
        build by hand. Describe the photographs you want — when they were taken, how big the
        files are, how many pixels — and a set is drawn at random from everything that
        matches.
      </p>
      <Section title="Scan the archive first">
        <p>
          A folder listing knows a photograph&apos;s name, but not its size or its
          dimensions. So the first search over a period needs a{" "}
          <strong className="text-ink">scan</strong>, which reads each picture once and
          remembers what it found.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Set the dates first, then press <strong className="text-ink">Scan the
            archive</strong> — it indexes just that period. With no dates it reads
            everything, which takes a while over the network.
          </li>
          <li>
            Scanning again is cheap. A file whose size and date haven&apos;t changed is
            skipped, so a second run over the same period takes seconds.
          </li>
          <li>
            Nothing is ever written into your photo folders. What the scan learns is kept
            in the app&apos;s own database.
          </li>
        </ul>
      </Section>
      <Section title="The criteria">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Any box left blank means no limit.</strong> Clearing
            the smallest-file box widens the search rather than emptying it.
          </li>
          <li>
            <strong className="text-ink">Dates</strong> match when the picture was taken —
            from the camera where it recorded one, otherwise from the file or folder name.
            Not the date the file was copied.
          </li>
          <li>
            <strong className="text-ink">Size in pixels</strong> is width and height, not a
            megapixel figure — &ldquo;at least 1920 × 1080&rdquo; is the thing worth asking
            for, and a wide, short panorama shouldn&apos;t satisfy it. A photograph whose
            dimensions can&apos;t be read is left out whenever you set one of these, and the
            summary line says how many that was.
          </li>
          <li>
            <strong className="text-ink">How many</strong> is a ceiling on the draw, not a
            filter. If more pictures match than you asked for, you get a random selection of
            them — press Create again for a different one.
          </li>
        </ul>
      </Section>
      <Section title="What you can do with the result">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Slide show (with options)</strong> plays the set
            from the start. The viewer&apos;s own panel sets the pace and the transition.
          </li>
          <li>
            <strong className="text-ink">Export to zip file</strong> downloads the pictures
            as one file. A zip holds up to 200 photographs, so a longer list has to be
            narrowed before it can be exported.
          </li>
          <li>
            <strong className="text-ink">Add an album</strong> keeps the set — either as a
            new album, or added into one you already have.
          </li>
        </ul>
      </Section>
      <Section title="Saving the criteria">
        <p>
          Give a search a name and it can be loaded again later. What gets saved is the{" "}
          <strong className="text-ink">criteria</strong> plus the set they last produced, so
          loading one shows you the same pictures back — press{" "}
          <strong className="text-ink">Re-roll</strong> for a fresh draw from the same
          description.
        </p>
      </Section>
    </>
  );
}

function PictureBrowserInstructions() {
  return (
    <>
      <Section title="Finding your way">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            The photo archive, one folder at a time. Double-click a folder to open it (tap on
            a phone); the path above the list and <strong className="text-ink">↑ Up</strong>{" "}
            take you back.
          </li>
          <li>
            It starts from the folder set in <strong className="text-ink">Configuration</strong>,
            or the Journal&apos;s photo archive when none is set, and cannot go above it.
          </li>
          <li>
            <strong className="text-ink">Rest the pointer on a picture</strong> for a moment
            and a thumbnail pops up beside it. On a phone,{" "}
            <strong className="text-ink">press and hold</strong> a picture; let go and it
            closes without opening the photo.
          </li>
          <li>
            Opening a picture shows it full size in a new tab.
          </li>
        </ul>
      </Section>
      <Section title="Filtering">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Type in the filter box to narrow the folder as you type: a name,{" "}
            <code>*.jpg</code>, <code>size:&gt;5mb</code>, <code>mod:&lt;30d</code>.
          </li>
          <li>
            The chips show only one kind of file. <strong className="text-ink">Include
            subfolders</strong> searches every folder below this one.
          </li>
        </ul>
      </Section>
      <Section title="Downloading and favorites">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Select items (Ctrl/Shift-click, or <strong className="text-ink">Select</strong>{" "}
            for tick boxes) and press <strong className="text-ink">Download</strong>. Several
            items, or a folder, arrive as one zip.
          </li>
          <li>
            Select folders and press <strong className="text-ink">☆ Favorite</strong> to keep
            them in the Favorite folders card, shared with everyone who uses Picture
            Gallery. These are separate from File Center&apos;s favorites.
          </li>
          <li>
            Nothing here changes your photo folders — there is no upload, move or delete.
          </li>
        </ul>
      </Section>
    </>
  );
}

function ExhibitionsInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        An exhibition is a set of rooms you name, joined by doorways. Hang photographs from
        anywhere in the archive in each room, then walk through it in 3D.
      </p>
      <Section title="Building one">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">New exhibition</strong> starts with one empty room.
            Add rooms, rename them, and move them up or down: the order is the order you walk
            through them.
          </li>
          <li>
            Fill a room <strong className="text-ink">from an album</strong> or{" "}
            <strong className="text-ink">from a folder</strong>. A room holds up to 60
            pictures and grows to fit them.
          </li>
          <li>
            Pictures hang around the walls automatically, in the room&apos;s order, starting
            on the left as you walk in. Use the arrows to change the order.
          </li>
          <li>
            <strong className="text-ink">Pin</strong> a picture to a wall and position to
            keep it there; the rest fill in around it. Pinning onto a pinned position swaps
            the two.
          </li>
          <li>
            Write a <strong className="text-ink">note</strong> for any picture. It hangs as a
            label under the picture (a long note is cut short there), and in full when you
            open the picture.
          </li>
          <li>
            Each picture gets a <strong className="text-ink">frame</strong> from an automatic
            mix of twelve. Pick one of its own with the <strong className="text-ink">Frame</strong>{" "}
            list on its row; <strong className="text-ink">Auto</strong> puts it back in the mix.
          </li>
        </ul>
      </Section>
      <Section title="Dressing the rooms">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Room settings…</strong> on a room sets its floor (wood,
            or a carpet in a pattern and colour), its size, its walls (a colour, or a texture
            tinted by a colour), and whether it has furniture and potted plants.
          </li>
          <li>
            A carpet or textured walls can instead use a <strong className="text-ink">picture from the
            texture library</strong>, chosen from the grid under the pattern. An admin uploads these
            under Administration → Configuration → App Texture, as Carpet or Wall pictures. They show
            exactly as uploaded; <strong className="text-ink">None</strong> keeps the drawn pattern.
          </li>
          <li>
            A size is a minimum: a room with more pictures than fit grows, and the room says
            so. Furniture is benches, plus armchairs and a sideboard in rooms 14 m and up;
            you walk around it.
          </li>
          <li>
            <strong className="text-ink">Settings…</strong> on the exhibition sets what new rooms
            start with. <strong className="text-ink">Save and apply to every room</strong> dresses
            the rooms you already have the same way.
          </li>
        </ul>
      </Section>
      <Section title="Walking through">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Press <strong className="text-ink">Walk through</strong>. Drag to look around.
            Click or tap the floor to walk there, through doorways too. On a keyboard, W A S
            D or the arrow keys move you. Each room&apos;s name is lettered above the doorway
            into it.
          </li>
          <li>
            Click or tap a picture to open it in the photo viewer, with its{" "}
            <strong className="text-ink">Note</strong> and <strong className="text-ink">EXIF</strong>{" "}
            buttons.
          </li>
        </ul>
      </Section>
      <Section title="Your files">
        <p>
          Exhibitions keep only the paths of your photographs. Deleting an exhibition, a
          room or a picture never touches a file.
        </p>
      </Section>
    </>
  );
}

function ConfigurationInstructions() {
  return (
    <>
      <Section title="Picture Browser starting folder">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            The folder on the NAS that <strong className="text-ink">Picture Browser</strong>{" "}
            opens on. Nobody can browse, search or download above it. It can be anywhere the
            server can read.
          </li>
          <li>
            Type the full path, then <strong className="text-ink">Check access</strong> to
            make sure the server can open it, then <strong className="text-ink">Save</strong>.
            Empty the box and save to go back to the Journal&apos;s photo archive.
          </li>
          <li>
            Only Picture Browser uses it. Home screen, Favorite photos, Albums, Magic List
            and Exhibitions always read the Journal&apos;s photo archive, because the
            pictures they keep are saved relative to it.
          </li>
          <li>
            Picture Browser&apos;s favorite folders are saved relative to the starting
            folder, so changing it can leave them pointing nowhere.
          </li>
          <li>Only an administrator can change it.</li>
        </ul>
      </Section>
    </>
  );
}

export function GalleryInstructions({ section }: { section: GallerySection }) {
  if (section === "configuration") return <ConfigurationInstructions />;
  if (section === "exhibitions") return <ExhibitionsInstructions />;
  if (section === "picture-browser") return <PictureBrowserInstructions />;
  if (section === "favorites") return <FavoritesInstructions />;
  if (section === "albums") return <AlbumsInstructions />;
  if (section === "magic-list") return <MagicListInstructions />;
  return <HomeScreenInstructions />;
}
