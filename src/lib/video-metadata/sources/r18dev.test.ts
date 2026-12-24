import { describe, expect, it } from "vitest";
import full from "../fixtures/ipx535_full_response.json";
import { parseContentIdPrefixes } from "../content-id-prefixes";
import type { HttpReply, MetadataHttp } from "../ports";
import { ScrapeError } from "../types";
import { R18DevSource, r18devCombinedUrl, r18devDvdIdUrl } from "./r18dev";

const table = parseContentIdPrefixes("ipx\t,1\nabp\t118");

/** A fake web: URL -> reply; anything else is a 404. Records every URL asked for. */
function fakeHttp(routes: Record<string, Partial<HttpReply>>) {
  const asked: string[] = [];
  const http: MetadataHttp = {
    async getText(url) {
      asked.push(url);
      const route = routes[url];
      return route
        ? { status: 200, contentType: "application/json", body: "", ...route }
        : { status: 404, contentType: "application/json", body: '{"error":"not found"}' };
    },
    async getBytes() {
      throw new Error("not used");
    },
    async postForm() {
      throw new Error("not used");
    },
  };
  return { http, asked };
}

const json = (value: unknown): Partial<HttpReply> => ({ body: JSON.stringify(value) });

describe("R18DevSource.lookup", () => {
  it("resolves through dvd_id when its reply names the same video", async () => {
    const { http, asked } = fakeHttp({
      [r18devDvdIdUrl("ipx535")]: json({ dvd_id: "IPX-535", content_id: "1ipx00535" }),
      [r18devCombinedUrl("1ipx00535")]: json(full),
    });
    const movie = await new R18DevSource(http, () => table).lookup("IPX-535");
    expect(movie.title).toBe("Ultimate Soapland Story Vol.95");
    expect(asked).toEqual([r18devDvdIdUrl("ipx535"), r18devCombinedUrl("1ipx00535")]);
  });

  it("falls back to the content-ID candidates when dvd_id has nothing", async () => {
    const reply = { ...full, dvd_id: "NSIS-449", content_id: "nsis00449", title_en: "A title" };
    const { http, asked } = fakeHttp({ [r18devCombinedUrl("nsis00449")]: json(reply) });
    const movie = await new R18DevSource(http, () => table).lookup("NSIS-0449");
    expect(movie.title).toBe("A title");
    expect(asked).toEqual([r18devDvdIdUrl("nsis0449"), r18devCombinedUrl("nsis00449")]);
  });

  it("skips a candidate that answers for a different video", async () => {
    const { http } = fakeHttp({
      [r18devCombinedUrl("ipx00535")]: json({ ...full, dvd_id: "IPX-536", content_id: "ipx00536" }),
      [r18devCombinedUrl("1ipx00535")]: json(full),
    });
    const movie = await new R18DevSource(http, () => table).lookup("IPX-535");
    expect(movie.contentId).toBe("1ipx00535");
  });

  it("uses a dvd_id reply with no dvd_id of its own as the last resort", async () => {
    const { http } = fakeHttp({
      [r18devDvdIdUrl("ipx535")]: json({ content_id: "9ipx00535" }),
      [r18devCombinedUrl("9ipx00535")]: json({ ...full, content_id: "9ipx00535" }),
    });
    const movie = await new R18DevSource(http, () => table).lookup("IPX-535");
    expect(movie.contentId).toBe("9ipx00535");
  });

  it("is not_found when nothing answers", async () => {
    const { http } = fakeHttp({});
    await expect(new R18DevSource(http, () => table).lookup("IPX-535")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("ignores an HTML page served with 200", async () => {
    const { http } = fakeHttp({ [r18devDvdIdUrl("ipx535")]: { contentType: "text/html", body: "<html></html>" } });
    await expect(new R18DevSource(http, () => table).lookup("IPX-535")).rejects.toMatchObject({ kind: "not_found" });
  });

  it("stops at once when the source refuses", async () => {
    const blocked = fakeHttp({ [r18devDvdIdUrl("ipx535")]: { status: 403 } });
    await expect(new R18DevSource(blocked.http, () => table).lookup("IPX-535")).rejects.toMatchObject({ kind: "blocked" });
    expect(blocked.asked).toHaveLength(1);

    const limited = fakeHttp({ [r18devDvdIdUrl("ipx535")]: { status: 429 } });
    await expect(new R18DevSource(limited.http, () => table).lookup("IPX-535")).rejects.toMatchObject({ kind: "rate_limited" });

    const down = fakeHttp({ [r18devDvdIdUrl("ipx535")]: { status: 502 } });
    await expect(new R18DevSource(down.http, () => table).lookup("IPX-535")).rejects.toMatchObject({ kind: "unavailable" });
  });

  it("refuses a blank ID without asking anyone", async () => {
    const { http, asked } = fakeHttp({});
    await expect(new R18DevSource(http, () => table).lookup("  ")).rejects.toBeInstanceOf(ScrapeError);
    expect(asked).toEqual([]);
  });
});
