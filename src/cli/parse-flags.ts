/**
 * Parses `--key value` pairs from argv into a flat flags object.
 *
 * A flag followed by another `--flag`, or by nothing, is a bare switch: it gets `""`
 * and does NOT consume the next argument. Before that rule, `--dry-run --verify` read
 * `--verify` as dry-run's value and lost the `--verify` flag altogether. A value that
 * itself begins with `--` therefore can't be passed this way; a single-dash value
 * (`-5`) still works.
 */
export function parseFlags(args: string[]): Record<string, string> {
  const flags: Record<string, string> = {};
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (!arg.startsWith("--")) continue;
    const key = arg.slice(2);
    const next = args[index + 1];
    if (next === undefined || next.startsWith("--")) {
      flags[key] = "";
      continue;
    }
    flags[key] = next;
    index += 1;
  }
  return flags;
}
