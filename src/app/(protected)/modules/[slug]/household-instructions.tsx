// Per-section reference for the Household module. Each section shows only the part
// that applies to it; the Home screen carries the module-wide overview. Pure content,
// no state, rendered inside a collapsed CollapsibleCard so it's there when wanted and
// out of the way when not. Mirrors tools-instructions.tsx.

import type { HouseholdSection } from "./household-sections";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-base text-ink">{title}</h3>
      <div className="mt-1 flex flex-col gap-2 text-sm text-muted">{children}</div>
    </section>
  );
}

function MainInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        Where the household&apos;s own paperwork lives — the things that belong to the
        house rather than to any one person.
      </p>
      <Section title="What is here">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Recipes</strong> — the recipe box. What to cook,
            what went into it, how you made it, and how many times you have.
          </li>
          <li>
            <strong className="text-ink">HSA Tracker</strong> — every HSA expense and its
            receipt, with what is still to reimburse.
          </li>
          <li>
            <strong className="text-ink">Home Products</strong> — what the household has
            bought: model and serial numbers, where from, for how much, and how it has held up.
          </li>
        </ul>
      </Section>
    </>
  );
}

function RecipesInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        The recipe box. Every recipe carries a name, a description, its ingredients and
        directions, free-text notes, a picture, a rating, where it came from, and a count
        of how many times you have made it.
      </p>
      <Section title="Working with one recipe">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Click a row</strong> to open the recipe, where the
            picture is added or replaced.
          </li>
          <li>
            <strong className="text-ink">Edit</strong> opens the whole record as a form.
            Ingredients and directions are one item per line.
          </li>
          <li>
            <strong className="text-ink">+1</strong> records that you made it again — one
            click, with no trip through the edit form, so it can&apos;t overwrite a note
            somebody else is mid-way through changing.
          </li>
        </ul>
      </Section>
      <Section title="Working with several at once">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Tick the checkboxes to select rows, then use{" "}
            <strong className="text-ink">Edit</strong> or{" "}
            <strong className="text-ink">Delete</strong> in the toolbar. Select-all covers
            everything matching the current filter, not just the visible page.
          </li>
          <li>
            A bulk edit changes <em>only the fields you tick</em>. Leaving a box unticked
            leaves that field alone on every selected recipe — a blank box can&apos;t wipe
            a column.
          </li>
          <li>
            Tags can be added to, removed from, or replaced across the selection. Name,
            ingredients and directions are deliberately not offered: setting many recipes
            to one name is never what a bulk edit means.
          </li>
          <li>
            Category can be set across the selection too — ticking it and leaving the box
            empty clears the category on all of them, which is the one case where an
            empty box does change something.
          </li>
        </ul>
      </Section>
      <Section title="Finding things">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            The search box looks at the name, the description <em>and</em> the ingredients,
            so &ldquo;what can I make with the buttermilk&rdquo; is the same box as
            &ldquo;where is the pancake recipe&rdquo;.
          </li>
          <li>
            Search, category and tag all live in the address bar, so a filtered list can
            be bookmarked or sent to someone. They combine — a category and a tag
            together narrow to the recipes matching both.
          </li>
          <li>
            Tags are free text, created as you type them on a recipe. Case and spacing
            don&apos;t matter — &ldquo;Weeknight&rdquo; and &ldquo;weeknight&rdquo; are one
            tag.
          </li>
        </ul>
      </Section>
      <Section title="Categories and tags">
        <p>
          A recipe has <strong className="text-ink">one category</strong> — what the dish
          is, like Dinner or Dessert — and <strong className="text-ink">any number of
          tags</strong>, which are cross-cutting labels like <em>freezer</em> or{" "}
          <em>quick</em>. If a word is true of a dish alongside other words, it is a tag.
        </p>
        <p>
          The Category box offers every category you have already used and also accepts a
          new one typed straight in, so the list grows as you cook rather than needing to
          be set up first. Category keeps the capitals you type — &ldquo;Dessert&rdquo;
          stays &ldquo;Dessert&rdquo; — but picking it out is case-insensitive, so you
          cannot accidentally end up with two of them. Leave it blank for uncategorised.
        </p>
      </Section>
      <Section title="Ratings">
        <p>
          A rating is 1 to 10, or blank. Blank means unrated and reads as
          &ldquo;&mdash;&rdquo; in the list — deliberately not 0, which would sort as
          though you had judged it the worst thing in the box.
        </p>
      </Section>
    </>
  );
}

function ImportInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        Brings recipes in from a spreadsheet. Drop a CSV, say which of its columns is
        which recipe field, and import. The mapping can be saved by name and reused for
        the next file from the same source.
      </p>
      <Section title="Mapping the columns">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Recognized headers (Name, Ingredients, Tags, Rating and so on) are mapped for
            you. Anything unrecognized starts as <strong className="text-ink">Ignore</strong>
            {" "}
            and is yours to set — or to leave out.
          </li>
          <li>
            <strong className="text-ink">Name</strong> is the only column you must map. It
            is also the match key, which is why a nameless row is skipped rather than
            imported as an untitled recipe.
          </li>
          <li>
            <strong className="text-ink">Ingredients</strong> and{" "}
            <strong className="text-ink">Directions</strong> are stored one item per line,
            so those columns get a &ldquo;split on&rdquo; choice. A cell that writes its
            line breaks as a literal <code>\n</code> is handled by the default.
          </li>
        </ul>
      </Section>
      <Section title="Importing twice">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            By default a row whose name you already have is{" "}
            <strong className="text-ink">skipped</strong>, so re-importing the same file
            changes nothing. Names match ignoring case.
          </li>
          <li>
            <strong className="text-ink">Overwrite database from file</strong> replaces the
            matching recipe instead. You are shown exactly which recipes change, and can
            cancel, before anything is written. The whole recipe is replaced, so a blank
            cell clears that field — but the picture is kept.
          </li>
        </ul>
      </Section>
      <Section title="What a CSV cannot carry">
        <p>
          Pictures. Add one to a recipe afterwards by opening it from the Recipes list.
          To remove recipes, select them in that list and use its Delete button.
        </p>
      </Section>
    </>
  );
}

function HsaInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        One row per HSA expense — a receipt you are holding on to, whether or not it has
        been reimbursed yet. Nothing here is totalled against a yearly limit; the amount
        is simply what that receipt was for.
      </p>
      <Section title="Adding an expense">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Date and Time</strong> start empty — most
            receipts are entered after the fact, so there is no sensible default. Press{" "}
            <strong className="text-ink">Use current date &amp; time</strong> when the
            expense is happening now, or just pick the date it really happened.
          </li>
          <li>
            <strong className="text-ink">Product or service</strong> offers what you have
            entered before and accepts a new one typed in.
          </li>
          <li>
            <strong className="text-ink">Paid with</strong> is a pick list of the cards you
            set up under HSA Tracker → Cards.
          </li>
          <li>
            <strong className="text-ink">Date of service</strong> is optional — use it when
            a bill arrives after the visit.
          </li>
          <li>
            <strong className="text-ink">Reimbursed</strong> starts as No.
          </li>
        </ul>
      </Section>
      <Section title="Receipts">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            On a phone, <strong className="text-ink">Take photo</strong> opens the camera
            straight away — photograph the receipt and it becomes the attachment.{" "}
            <strong className="text-ink">Attach receipt</strong> picks an existing photo or
            a PDF instead, and is the only button on a desktop.
          </li>
          <li>
            A large photo is shrunk to a readable size before it is saved; a PDF can be up
            to 2.5 MB. Click the file name in the list to open it.
          </li>
          <li>
            The file is saved in the receipt folder, under a folder for the year of the
            expense&apos;s date. An administrator sets that folder under{" "}
            <strong className="text-ink">Configuration</strong>; until one is set, receipts
            cannot be attached.
          </li>
          <li>
            Deleting an expense, or removing its receipt, also{" "}
            <strong className="text-ink">deletes the file</strong>. You are warned first.
          </li>
        </ul>
      </Section>
      <Section title="Several at once">
        <p>
          Tick rows to mark them reimbursed (or not) together, or to delete them. The grid
          footer totals whatever is currently filtered.
        </p>
      </Section>
    </>
  );
}

function ConfigurationInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        The Household module&apos;s settings. Only an administrator can open this screen.
      </p>
      <Section title="HSA receipt folder">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            A folder <strong className="text-ink">on the machine running MyHomeBase</strong>,
            not on your phone — which is why Browse lists the server&apos;s own folders.
          </li>
          <li>
            Inside it, one folder per year is created as it is needed, and each receipt is
            filed under the year of its expense&apos;s date. A receipt is named from the
            date, payee and amount, so correcting any of those renames the file — and
            changing the year moves it.
          </li>
          <li>
            <strong className="text-ink">Check access</strong> writes a probe file and
            deletes it, which is the only honest test of a network share. Saving runs the
            same check first and refuses a folder that fails it.
          </li>
          <li>
            Until a folder is set, receipts cannot be attached. Expenses can still be
            recorded.
          </li>
          <li>
            Changing the folder does not move receipts already filed. Each one is stored
            relative to the folder, so point it at a copy that still holds the year
            folders, or move them across yourself.
          </li>
        </ul>
      </Section>
      <Section title="Cards">
        <p>
          The cards offered in an expense&apos;s <strong className="text-ink">Paid with</strong>{" "}
          box. An expense remembers the card&apos;s name as it was when you entered it, so
          renaming or deleting a card never changes an expense already recorded. Hide a
          card to stop offering it without removing it from the list.
        </p>
      </Section>
    </>
  );
}

function ProductsInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        Everything the household has bought and wants to keep track of: what it is, its
        model and serial numbers, where it came from, what it cost, and what you think of it.
      </p>
      <Section title="Working with one product">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Click a row</strong> or{" "}
            <strong className="text-ink">Edit</strong> to open the product. The editor has
            four tabs: Main, Product information, Purchase Info and Personal. Only Product
            Name is required.
          </li>
          <li>
            <strong className="text-ink">Brand</strong> suggests brands you have entered
            before. <strong className="text-ink">Type</strong>,{" "}
            <strong className="text-ink">Purchased From</strong> and{" "}
            <strong className="text-ink">Tags</strong> pick from your lists, and a new
            name typed there is added to its list when you save.
          </li>
          <li>
            <strong className="text-ink">Status</strong> on the Main tab is In use or Not in
            use. New products start In use.
          </li>
          <li>
            Two pictures, <strong className="text-ink">Product Image</strong> and{" "}
            <strong className="text-ink">Product Image 2</strong>, are dropped or browsed on
            the Product information tab and shrunk to 800px when saved. On the cards and the
            CoverFlow, hovering a product swaps in Image 2.
          </li>
          <li>
            <strong className="text-ink">My Rating</strong> is 1 to 10 stars. Click the lit
            star again to clear it.
          </li>
        </ul>
      </Section>
      <Section title="Showing what's in use">
        <p>
          <strong className="text-ink">Show</strong> picks In use (the default), Not in use
          or All, for the List, the Cards and the CoverFlow alike. Your choice is remembered
          on this device. The Household Home tile counts in-use products.
        </p>
      </Section>
      <Section title="Working with several at once">
        <p>
          Tick the checkboxes, then use <strong className="text-ink">Mark in use</strong>,{" "}
          <strong className="text-ink">Mark not in use</strong> or{" "}
          <strong className="text-ink">Delete</strong> in the toolbar. The footer totals the
          Purchase Price of the rows shown.
        </p>
      </Section>
    </>
  );
}

function ProductsImportInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        Bring products in from a spreadsheet. Drop a CSV, map its columns onto the product
        fields, and import. A mapping can be saved and picked again next time.
      </p>
      <Section title="What counts as a product you already have">
        <p>
          A row with a serial number matches the product with that serial number. A row
          without one matches on brand, product name and model number together. Case is
          ignored. Matching rows are skipped, unless you choose to overwrite them, which
          asks first and shows what will change.
        </p>
      </Section>
      <Section title="Good to know">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>Set the purchase date&apos;s format (for example M/D/YYYY) to match the file.</li>
          <li>Tags are split on the delimiter you pick for that column.</li>
          <li>A Type, vendor or tag not yet in your lists is added to them.</li>
          <li>Pictures cannot come from a CSV. Add them in the editor afterwards.</li>
        </ul>
      </Section>
    </>
  );
}

function ProductsMetadataInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        The names a product&apos;s <strong className="text-ink">Type</strong>,{" "}
        <strong className="text-ink">Brand</strong>,{" "}
        <strong className="text-ink">Purchased From</strong> and{" "}
        <strong className="text-ink">Tags</strong> offer. Add names here, or type a new
        one in a product&apos;s editor.
      </p>
      <Section title="Brand logos">
        <p>
          Each brand can carry a logo: PNG, JPEG, WebP or GIF, up to 256 KB. It shows beside
          the brand&apos;s name as a badge in the product list, in the top-left corner of each
          card and on the CoverFlow cover. A brand with no logo shows its name alone.
        </p>
      </Section>
      <Section title="Deleting a name">
        <p>
          A product keeps the name it was given, so deleting a name here only stops it being
          offered. Products that already carry it are not changed.
        </p>
      </Section>
    </>
  );
}

export function HouseholdInstructions({ section }: { section: HouseholdSection }) {
  return (
    <div className="flex flex-col gap-4">
      {section === "main" && <MainInstructions />}
      {section === "recipes" && <RecipesInstructions />}
      {section === "recipes-import" && <ImportInstructions />}
      {section === "hsa" && <HsaInstructions />}
      {section === "products" && <ProductsInstructions />}
      {section === "products-import" && <ProductsImportInstructions />}
      {section === "products-metadata" && <ProductsMetadataInstructions />}
      {section === "configuration" && <ConfigurationInstructions />}
    </div>
  );
}
