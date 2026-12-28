// Per-section reference for the Expense module — how the pieces fit together and
// the behaviours that aren't obvious from the UI (sign convention, duplicate
// detection, how rules decide).
//
// Each section shows only the part that applies to it; Main carries the
// module-wide overview. Pure content, no state, rendered inside a collapsed
// CollapsibleCard so it's there when wanted and out of the way when not.

import type { ExpenseSection } from "./expense-sections";

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="font-display text-base text-ink">{title}</h3>
      <div className="mt-1 flex flex-col gap-2 text-sm text-muted">{children}</div>
    </section>
  );
}

function Code({ children }: { children: React.ReactNode }) {
  return <code className="font-mono text-xs text-brass-dark">{children}</code>;
}

function MainInstructions() {
  return (
    <>
      <p className="text-sm text-muted">
        This module tracks credit-card spending: you add cards, import statements (or type
        transactions by hand), and categorise them — with rules doing most of the categorising for
        you.
      </p>
      <Section title="How this module is laid out">
        <p>Use the tree on the left. Each section does one job:</p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Home screen</strong> — the headline numbers, plus
            &ldquo;Interesting stats&rdquo;: your biggest vendors and biggest categories. The
            counters link through to wherever the work is.
          </li>
          <li>
            <strong className="text-ink">Transactions</strong> — the full list, plus the form for
            adding or editing one by hand.
          </li>
          <li>
            <strong className="text-ink">Meta Data</strong> — the credit cards and categories that
            everything else refers to. Set a card up here first.
          </li>
          <li>
            <strong className="text-ink">Charts</strong> — spend by category, as a chart and a
            table.
          </li>
          <li>
            <strong className="text-ink">Analysis</strong> — spikes, steady rises, subscriptions and
            price increases, in plain English.
          </li>
          <li>
            <strong className="text-ink">Import Transaction</strong> — bring in a statement CSV, and
            manage the Post Import Processing rules and clean-up run that tidy it up.
          </li>
          <li>
            <strong className="text-ink">Settings</strong> — the folder to watch for automatic
            imports, and how often to check it.
          </li>
        </ul>
        <p>Each section is its own page, so you can bookmark or link to any of them.</p>
      </Section>

      <Section title="Getting started, in order">
        <ol className="flex list-decimal flex-col gap-1 pl-5">
          <li>
            Open <strong className="text-ink">Meta Data</strong> and add a credit-card
            account. Every transaction belongs to one, so nothing else works until a card exists.
          </li>
          <li>
            Optionally add a few <strong className="text-ink">categories</strong>. You don&apos;t have
            to — any new name you type on a transaction or a rule is created automatically.
          </li>
          <li>
            Under <strong className="text-ink">Post Import Processing</strong>, add rules for the
            vendors you see often — each rule can fill in several fields at once, so imported rows
            arrive with a tidy vendor name and a category already set.
          </li>
          <li>
            Use <strong className="text-ink">Import Transaction</strong> to bring in a CSV, or add
            one by hand under <strong className="text-ink">Transactions</strong>.
          </li>
          <li>
            Run <strong className="text-ink">Manually Run Import Clean up</strong> to put anything
            still waiting through the rules.
          </li>
        </ol>
      </Section>

      <Section title="The four counters at the top">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Total</strong> — the sum of every transaction shown
            (charges positive, refunds negative).
          </li>
          <li>
            <strong className="text-ink">To processed</strong> — rows the post-import rules
            haven&apos;t run over yet. It goes up after an import and drops to zero after a clean-up
            run, and is highlighted while there&apos;s anything outstanding.
          </li>
          <li>
            <strong className="text-ink">Uncategorised</strong> — rows with no category. A row can be
            processed and still uncategorised, if no rule matched it.
          </li>
          <li>
            <strong className="text-ink">To reconcile</strong> — rows still on status{" "}
            <Code>new</Code>.
          </li>
        </ul>
      </Section>

      <Section title="Interesting stats">
        <p>
          Two rollups of the same transactions, biggest spend first. Refunds count as negative, so a
          returned purchase pulls its vendor&apos;s total back down.
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">By vendor</strong> groups on the tidy{" "}
            <strong className="text-ink">Vendor</strong> name when a row has one. Rows that don&apos;t
            fall back to the leading brand word of the raw description, with store numbers, order
            references and processor prefixes stripped — so <Code>COSTCO WHSE #1017</Code> and{" "}
            <Code>COSTCO GAS #1017</Code> both count as <Code>COSTCO</Code>, and{" "}
            <Code>AMAZON.COM*2A34B5C6</Code> as <Code>AMAZON</Code>. That one word is a guess, so a
            few names read rough (<Code>THE HOME DEPOT</Code> becomes <Code>HOME</Code>). Add a{" "}
            <strong className="text-ink">Post Import Processing</strong> rule that sets{" "}
            <strong className="text-ink">Vendor</strong> and the real name takes over.
          </li>
          <li>
            <strong className="text-ink">By category</strong> is the same breakdown{" "}
            <strong className="text-ink">Charts</strong> shows in full, trimmed to the
            top ten. Rows with no category are pooled as <Code>uncategorised</Code>.
          </li>
        </ul>
      </Section>
    </>
  );
}

function TransactionsInstructions() {
  return (
    <>
      <Section title="Transactions">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Create Rule</strong> in the Actions column opens{" "}
            <strong className="text-ink">Transaction Rules</strong> with a new rule started for you
            — the name seeded from the first few characters, the description from the whole line.
            Both are yours to edit, and nothing is saved until you save it there.
          </li>
          <li>
            <strong className="text-ink">Transaction date</strong> is when the purchase happened, and
            it&apos;s the date this module works from: sorting, the date filters, the charts and
            duplicate detection all use it.
          </li>
          <li>
            <strong className="text-ink">Posting date</strong> (the <em>Posted</em> column) is when
            the card posted the charge — usually a day or three later. It&apos;s optional, and{" "}
            <strong className="text-ink">kept for reference only</strong>: nothing is calculated from
            it, and rules can&apos;t set it. Blank shows as <Code>—</Code>, which is normal — plenty
            of statements don&apos;t include one.
          </li>
          <li>
            <strong className="text-ink">Description</strong> is the raw vendor text from the
            statement, e.g. <Code>AMAZON MKTPL*2X4Y9</Code>. It&apos;s kept exactly as the card
            company wrote it, because that&apos;s what the rules match against.
          </li>
          <li>
            <strong className="text-ink">Vendor</strong> is the tidy name — <Code>TGI Friday</Code>{" "}
            rather than <Code>SQ *TGI FRIDAYS #221</Code>. Usually filled in for you by a rule, but
            you can type it yourself.
          </li>
          <li>
            <strong className="text-ink">Amount</strong>: charges are positive, refunds and payments
            are negative. Enter <Code>20.33</Code> for a purchase and <Code>-45.00</Code> for a
            refund. Amounts are stored to the cent, never as rounded decimals.
          </li>
          <li>
            <strong className="text-ink">Category</strong>: exactly one per transaction. Leave it
            blank to deal with it later — blank shows as{" "}
            <span className="italic">uncategorised</span> and is what rules look for.
          </li>
          <li>
            <strong className="text-ink">Status</strong>: <Code>new</Code> (default, not yet
            checked), <Code>reconciled</Code> (matched against your statement), or{" "}
            <Code>irreconcilable</Code> (something doesn&apos;t line up and needs attention).
          </li>
          <li>
            <strong className="text-ink">Processed</strong> marks whether the post-import rules have
            been run over this row. Imported rows are marked processed as they arrive (the rules run
            during import); rows you type by hand start unprocessed and are picked up by the next
            clean-up.
          </li>
          <li>
            <strong className="text-ink">Note</strong> is yours to fill in afterwards — the importer
            never writes to it.
          </li>
        </ul>
      </Section>
      <Section title="The transactions grid">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Search across every column, or open <strong className="text-ink">Filters</strong> for
            per-column filtering. Click a header to sort.
          </li>
          <li>
            <strong className="text-ink">Columns</strong> lets you hide and reorder columns; your
            arrangement is remembered on this device. Alongside the usual fields there are{" "}
            <strong className="text-ink">Vendor</strong> and{" "}
            <strong className="text-ink">Processed</strong> columns — filter Processed to{" "}
            <Code>no</Code> to see exactly what the next clean-up will touch.
          </li>
          <li>
            <strong className="text-ink">Export CSV</strong> exports what you&apos;re currently
            looking at — filters and sort included, across all pages.
          </li>
        </ul>
      </Section>
    </>
  );
}

function MetaDataInstructions() {
  return (
      <Section title="Cards and categories">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            A card records a name, description and credit line. Deleting one is{" "}
            <strong className="text-ink">refused while transactions still reference it</strong>, so
            rows can never be orphaned from the statement they came from.
          </li>
          <li>
            <strong className="text-ink">Add image</strong> attaches a small picture — card art or
            the issuer&apos;s logo — shown beside the card everywhere it appears, including the
            Account column of the grid, so cards are easy to tell apart. PNG, JPEG, WebP or GIF, up
            to 512&nbsp;KB.
          </li>
          <li>
            <strong className="text-ink">Add icon</strong> on a category attaches a small image shown
            beside that category everywhere it appears — the category picker on the transaction form
            and the bulk edit, the Category column of the grid, the rules, and the spend rollups.
            PNG, JPEG, WebP or GIF, up to 128&nbsp;KB.
          </li>
          <li>
            Deleting a category <strong className="text-ink">keeps the transactions</strong> — they
            simply become uncategorised again.
          </li>
        </ul>
      </Section>
  );
}

function ImportInstructions() {
  return (
    <>
      <Section title="Where the rules live">
        <p>
          Imported rows are still tidied up automatically — the rules run during every import.
          To add, edit or re-run them, go to{" "}
          <strong className="text-ink">Transaction Rules</strong> in the section list.
        </p>
      </Section>
      <Section title="Importing a statement">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            Every card company formats its export differently, so you map the columns once and{" "}
            <strong className="text-ink">save the mapping under that company&apos;s name</strong>{" "}
            (&ldquo;Chase Sapphire&rdquo;). Next time, pick it from the dropdown — you can also
            update or delete a saved mapping.
          </li>
          <li>
            Map each column to a field, or leave it as <em>Ignore</em>. Date columns get a{" "}
            <strong className="text-ink">format box</strong> — enter the shape your statement uses,
            e.g. <Code>MM/DD/YYYY</Code> or <Code>YYYY-MM-DD</Code>. Each date column has its own
            box, so a statement that writes its two dates differently is fine.
          </li>
          <li>
            A format that doesn&apos;t match the data{" "}
            <strong className="text-ink">rejects the whole row</strong>, amount included — not just
            that one field. So if you&apos;re unsure about an optional column like posting date, leave
            it as <em>Ignore</em> rather than guessing. Any rejected rows are listed in the summary
            with the reason, and this is worth double-checking when a saved mapping is being used for
            automatic imports.
          </li>
          <li>
            If the statement has one amount column, map it to{" "}
            <strong className="text-ink">Amount</strong>. If it splits charges and credits into two
            columns, map them to <strong className="text-ink">debit</strong> and{" "}
            <strong className="text-ink">credit</strong> instead.
          </li>
          <li>
            Amounts like <Code>$20.33</Code>, <Code>1,234.56</Code>, <Code>(45.00)</Code> and{" "}
            <Code>45.00-</Code> are all understood; the last two count as negative.
          </li>
          <li>
            <strong className="text-ink">Flip the sign</strong> if your card writes purchases as
            negative — this module&apos;s convention is charges positive.
          </li>
          <li>
            <strong className="text-ink">Skip rows already imported</strong> compares card,{" "}
            <em>transaction</em> date, description and amount — the posting date isn&apos;t part of
            it — so re-importing an overlapping statement won&apos;t duplicate anything. The summary
            reports how many were skipped for that reason.
          </li>
          <li>
            Nothing is imported silently: the summary shows how many rows were imported, skipped
            (with the reason for each) and auto-categorised.
          </li>
        </ul>
      </Section>
    </>
  );
}

function TransactionRulesInstructions() {
  return (
    <>
      <Section title="Post Import Processing">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            A rule is <strong className="text-ink">one condition and any number of fields to
            set</strong>. For example <Code>%TGI%</Code> &rarr; Vendor = <Code>TGI Friday</Code>,
            Category = <Code>Restaurant</Code>. Use <strong className="text-ink">+ Add another
            field</strong> to set as many as you need — the fields available are Category, Vendor,
            Status and Note.
          </li>
          <li>
            <Code>%</Code> means &ldquo;anything&rdquo;. <Code>AMAZON%</Code> matches descriptions
            starting with AMAZON; <Code>%UBER%</Code> matches UBER anywhere. A pattern with no{" "}
            <Code>%</Code> matches anywhere by default, so <Code>COSTCO</Code> behaves like{" "}
            <Code>%COSTCO%</Code>.
          </li>
          <li>
            Matching ignores case, and every other character is literal — the <Code>*</Code>,{" "}
            <Code>#</Code> and brackets that litter card descriptions are treated as plain text.
            That is why the wildcard is <Code>%</Code> and not <Code>*</Code>: your statement prints
            asterisks all the time, so <Code>WALMART #2841</Code> means that exact store, and{" "}
            <Code>SQ *COFFEE</Code> means exactly those characters. To reach across an asterisk the
            card printed, put a <Code>%</Code> where it falls —{" "}
            <Code>%COSTCO%ANNUAL RENEWAL%</Code> finds{" "}
            <Code>COSTCO *ANNUAL RENEWAL*</Code> however the card spaces or punctuates it.
          </li>
          <li>
            <strong className="text-ink">Priority</strong> decides who wins when several rules match:
            lowest number first. Put specific patterns above general ones, e.g.{" "}
            <Code>AMAZON PRIME%</Code> (priority 0) before <Code>AMAZON%</Code> (priority 10). Only
            the first matching rule is applied.
          </li>
          <li>
            A rule only fills a field that is <strong className="text-ink">still blank</strong> — or,
            for status, still <Code>new</Code>. It never overwrites something you set yourself, which
            is what makes re-running safe.
          </li>
          <li>
            <strong className="text-ink">Test this pattern</strong> tells you how many existing
            transactions a pattern would catch, before you save it.
          </li>
          <li>
            <strong className="text-ink">Enabled</strong> lets you switch a rule off without deleting
            it.
          </li>
        </ul>
      </Section>

      <Section title="Running the clean-up">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Manually Run Import Clean up</strong> takes every
            transaction where <em>Processed</em> is no, runs the rules over it, and marks it
            processed. A progress bar and a log show each row as it goes:
            <span className="mt-1 block font-mono text-[11px] leading-5">
              Processing 41 of 216 — #883 SQ *TGI FRIDAYS #221 — rule &ldquo;%TGI%&rdquo; used,
              vendor set to &ldquo;TGI Friday&rdquo;, category set to &ldquo;Restaurant&rdquo;
            </span>
          </li>
          <li>
            It works in batches, so the progress is real rather than a guess, and the run is
            resumable — if you navigate away half way through, the rows already done stay done and
            the rest are picked up next time.
          </li>
          <li>
            Rows that <strong className="text-ink">no rule matched are still marked processed</strong>
            . They&apos;ve been through the rules, so they don&apos;t need looking at again; they
            simply stay uncategorised.
          </li>
          <li>
            <strong className="text-ink">Re-queue all</strong> clears every processed flag so the
            rules run over the whole history again. That&apos;s what to use after adding a rule that
            should reach older transactions. Values you already set are still never overwritten.
          </li>
        </ul>
      </Section>
    </>
  );
}

function SettingsInstructions() {
  return (
      <Section title="Automatic import (optional)">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            <strong className="text-ink">Automatic importing csv from folder</strong> is the master
            switch for the background service. With it off the server never imports on its own, no
            matter what the folder and interval say. Saving takes effect within a minute — the
            service re-reads this every tick, so nothing needs restarting.
          </li>
          <li>
            Set a <strong className="text-ink">folder</strong> and an{" "}
            <strong className="text-ink">interval in minutes</strong>, and the server imports
            statements on that timer. Clearing the folder or setting the interval to 0 also stops
            it, switch or no switch.
          </li>
          <li>
            Inside the folder, create <strong className="text-ink">one sub-folder per card, named
            after it</strong> — <Code>/csv_import/Visa Gold/</Code> imports into the{" "}
            <Code>Visa Gold</Code> account, using the saved mapping of the same name. Files inside
            can be named anything.
          </li>
          <li>
            Processed files are renamed to <Code>&lt;name&gt;_&lt;timestamp&gt;.backup</Code> in
            place; failures become <Code>.failed</Code> with the reason reported. Rename a{" "}
            <Code>.failed</Code> file back to <Code>.csv</Code> to retry it.
          </li>
          <li>
            Each run applies the rules and skips already-imported rows, and imports are attributed
            to the first administrator account.
          </li>
          <li>
            <strong className="text-ink">Run import now</strong> does the same pass immediately, and
            works even with the switch off — it&apos;s an explicit request, not a background job.
            That makes it the quickest way to check your folder layout before switching the service
            on.
          </li>
        </ul>
      </Section>
  );
}

function ChartsInstructions() {
  return (
    <Section title="Charts">
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>
          Spend is grouped by <strong className="text-ink">category</strong>, so a transaction with
          no category is counted under <span className="italic">uncategorised</span> — clear those
          up and the picture sharpens.
        </li>
        <li>
          Only categories with a <strong className="text-ink">positive</strong> total are charted:
          a category that nets out as a refund can&apos;t be drawn meaningfully alongside spend.
          The table underneath lists everything, credits included.
        </li>
        <li>
          The <strong className="text-ink">Main</strong> tab covers{" "}
          <strong className="text-ink">every transaction</strong>, not a date range — narrow by
          date under Transactions if you need a different period.
        </li>
        <li>
          <strong className="text-ink">Monthly comparison</strong> is the time view: net spend per
          calendar month, and each category&apos;s movement from last month to this one, biggest
          mover first.
        </li>
        <li>
          Those months are <strong className="text-ink">calendar months</strong>, not billing
          cycles. A cycle belongs to one card, so two cards closing on different days have
          different &ldquo;Augusts&rdquo; and couldn&apos;t share an axis. Group by billing cycle
          under Transactions to reconcile a statement.
        </li>
        <li>
          The most recent month is usually <strong className="text-ink">still running</strong>, so
          it will look like a drop until it&apos;s over.
        </li>
      </ul>
    </Section>
  );
}

function AnalysisInstructions() {
  return (
    <Section title="Analysis">
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>
          Everything here is <strong className="text-ink">worked out from your own history</strong>{" "}
          with fixed rules — nothing is sent anywhere, and the same data always gives the same
          findings.
        </li>
        <li>
          It opens on the <strong className="text-ink">last complete month</strong>. The current
          month is usually still being imported, and comparing a part-month with whole ones would
          read as a fake drop.
        </li>
        <li>
          A multi-month view (<Code>3M</Code>, <Code>6M</Code>, <Code>12M</Code>,{" "}
          <Code>YTD</Code>) is compared <strong className="text-ink">per month</strong>: its monthly
          average against the averages of the 3 and 6 months before it.
        </li>
        <li>
          A <strong className="text-ink">spike</strong> is a month well above that category&apos;s
          own last 12 months (more than 1.5 standard deviations is moderate, more than 2 is high).
          A category needs 3 months of history first, and rises under $25 are never flagged.
        </li>
        <li>
          A <strong className="text-ink">steady rise</strong> is a category climbing by more than
          $15 a month over the last 6 months, with spend in at least 4 of them.
        </li>
        <li>
          A <strong className="text-ink">subscription</strong> is a charge from one merchant in 3 or
          more months, once a month, within 4 days of the same date. A price increase is reported
          only when the earlier charges were a steady price — a utility bill that varies is
          listed but never called a price hike.
        </li>
        <li>
          Categories excluded under <strong className="text-ink">Settings</strong> (card payments,
          transfers) are left out here, exactly as on the Home screen and Charts.
        </li>
      </ul>
    </Section>
  );
}

function CreditCardUsageInstructions() {
  return (
    <Section title="Credit Card Usage">
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>
          Once a month, record what each card&apos;s statement says you have to pay:{" "}
          <strong className="text-ink">Record a balance</strong>, pick the card, enter the amount.
        </li>
        <li>
          <strong className="text-ink">One entry per card per month.</strong> The month comes from the
          date you record. Saving another entry for the same card and month replaces the first.
        </li>
        <li>
          These balances are kept apart from your transactions and never added to them, so nothing
          is counted twice.
        </li>
        <li>
          <strong className="text-ink">Import CSV</strong> takes a file with a date, a card name and a
          balance on each row, for any number of cards and months. Save the mapping to reuse it. Card
          names must match the cards under Meta Data; a row naming an unknown card is skipped.
        </li>
        <li>
          The <strong className="text-ink">Trend</strong> switches between the monthly total and one
          line per card. A month with nothing recorded shows as a gap, not as zero.
        </li>
      </ul>
    </Section>
  );
}

/** The instruction content for one section. */
export function ExpenseInstructions({ section }: { section: ExpenseSection }) {
  return (
    <div className="flex flex-col gap-5">
      {section === "main" && <MainInstructions />}
      {section === "transactions" && <TransactionsInstructions />}
      {section === "meta-data" && <MetaDataInstructions />}
      {section === "charts" && <ChartsInstructions />}
      {section === "credit-card-usage" && <CreditCardUsageInstructions />}
      {section === "analysis" && <AnalysisInstructions />}
      {section === "import" && <ImportInstructions />}
      {section === "transaction-rules" && <TransactionRulesInstructions />}
      {section === "settings" && <SettingsInstructions />}
    </div>
  );
}
