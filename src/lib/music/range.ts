// HTTP Range parsing moved to `lib/shared/range.ts` once Video streaming needed it
// too. Re-exported here so the music module's own imports (`./range`) and its barrel
// keep working unchanged.
export * from "@/lib/shared/range";
