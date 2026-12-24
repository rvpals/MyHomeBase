// A scripted `MetadataHttp` for the source tests: URL (or `POST url`) -> reply. Anything
// not scripted is a 404. Records every request, in order.

import type { HttpReply, MetadataHttp } from "./ports";

export type FakeRoute = Partial<HttpReply> | Error | ((attempt: number) => Partial<HttpReply> | Error);

export function fakeMetadataHttp(routes: Record<string, FakeRoute>) {
  const asked: string[] = [];
  const counts = new Map<string, number>();

  const answer = (key: string, url: string): HttpReply => {
    asked.push(key);
    const attempt = (counts.get(key) ?? 0) + 1;
    counts.set(key, attempt);
    const route = routes[key];
    const reply = typeof route === "function" ? route(attempt) : route;
    if (reply instanceof Error) throw reply;
    if (reply === undefined) return { status: 404, contentType: "text/html", body: "", finalUrl: url };
    return { status: 200, contentType: "text/html", body: "", finalUrl: url, ...reply };
  };

  const http: MetadataHttp = {
    async getText(url) {
      return answer(url, url);
    },
    async getBytes(url) {
      const reply = answer(url, url);
      return { status: reply.status, contentType: reply.contentType, bytes: new TextEncoder().encode(reply.body) };
    },
    async postForm(url, fields) {
      return answer(`POST ${url} ${new URLSearchParams(fields).toString()}`, url);
    },
  };
  return { http, asked };
}
