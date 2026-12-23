// The real `R18Network` for Code Tester → r18.dev check: Node's own DNS, TCP, TLS and
// fetch, each with its own timeout, so a hang is reported at the layer it happens in.
// Server-only. Nothing here retries: the check wants to see the first answer.

import { lookup } from "node:dns/promises";
import net from "node:net";
import tls from "node:tls";
import { METADATA_USER_AGENT } from "@/lib/video-metadata";
import type { R18HttpReply, R18Network } from "./r18-check";

/** How much of a body is kept: enough to tell a JSON reply from a block page. */
const BODY_KEEP = 4000;

const PROXY_VARIABLES = ["HTTPS_PROXY", "https_proxy", "HTTP_PROXY", "http_proxy", "ALL_PROXY", "all_proxy", "NO_PROXY", "no_proxy"];

function timeout(ms: number, what: string): { promise: Promise<never>; cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const promise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${what} timed out after ${ms / 1000} s`)), ms);
  });
  return { promise, cancel: () => clearTimeout(timer) };
}

export class NodeR18Network implements R18Network {
  async resolve(host: string, timeoutMs: number) {
    const limit = timeout(timeoutMs, `DNS lookup of ${host}`);
    try {
      const found = await Promise.race([lookup(host, { all: true, verbatim: true }), limit.promise]);
      return found.map((entry) => ({ address: entry.address, family: entry.family }));
    } finally {
      limit.cancel();
    }
  }

  connect(address: string, family: number, port: number, timeoutMs: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const socket = net.connect({ host: address, port, family });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`TCP connect to ${address}:${port} timed out after ${timeoutMs / 1000} s`));
      }, timeoutMs);
      socket.once("connect", () => {
        clearTimeout(timer);
        socket.end();
        resolve();
      });
      socket.once("error", (error) => {
        clearTimeout(timer);
        socket.destroy();
        reject(error);
      });
    });
  }

  tlsHandshake(host: string, timeoutMs: number) {
    return new Promise<{ protocol: string; issuer: string; validTo: string; remoteAddress: string }>((resolve, reject) => {
      const socket = tls.connect({ host, port: 443, servername: host });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error(`TLS handshake with ${host} timed out after ${timeoutMs / 1000} s`));
      }, timeoutMs);
      socket.once("secureConnect", () => {
        clearTimeout(timer);
        const certificate = socket.getPeerCertificate();
        const issuer = certificate.issuer as Record<string, string | string[]> | undefined;
        const issuerName = issuer?.O ?? issuer?.CN ?? "unknown";
        resolve({
          protocol: socket.getProtocol() ?? "unknown",
          issuer: Array.isArray(issuerName) ? issuerName.join(", ") : issuerName,
          validTo: certificate.valid_to ?? "unknown",
          remoteAddress: socket.remoteAddress ?? "unknown",
        });
        socket.end();
      });
      socket.once("error", (error) => {
        clearTimeout(timer);
        socket.destroy();
        reject(error);
      });
    });
  }

  async get(url: string, headers: Record<string, string>, timeoutMs: number): Promise<R18HttpReply> {
    const response = await fetch(url, {
      headers: { "User-Agent": METADATA_USER_AGENT, ...headers },
      signal: AbortSignal.timeout(timeoutMs),
      redirect: "follow",
    });
    const replyHeaders: Record<string, string> = {};
    response.headers.forEach((value, name) => {
      replyHeaders[name.toLowerCase()] = value;
    });
    const body = (await response.text()).slice(0, BODY_KEEP);
    return { status: response.status, headers: replyHeaders, body, finalUrl: response.url || url };
  }

  proxyEnv(): Record<string, string> {
    const set: Record<string, string> = {};
    for (const name of PROXY_VARIABLES) {
      const value = process.env[name];
      if (value !== undefined && value !== "") set[name] = value;
    }
    return set;
  }
}
