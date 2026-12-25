import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";
import { createExecutionContext } from "cloudflare:test";
import { vi } from "vitest";
import worker, { type Env } from "../src/index";

export const TOKEN = "test-token-0123456789-0123456789-abcdef";
export const KEY = "fake-access-key-for-tests";
export const ENDPOINT = "https://photo-search-mcp.example.workers.dev/mcp";
export const ENV: Env = { UNSPLASH_ACCESS_KEY: KEY, MCP_AUTH_TOKEN: TOKEN };

export function send(request: Request, env: Env = ENV): Promise<Response> {
  // 実際の HTTP では必ず付くが、手で作った Request には無い。SDK の Host 検査に必要。
  request.headers.set("Host", new URL(request.url).host);
  return worker.fetch(request as Parameters<typeof worker.fetch>[0], env, createExecutionContext());
}

export function initialize(authorization?: string, url = ENDPOINT): Request {
  const headers = new Headers({
    "Content-Type": "application/json",
    Accept: "application/json, text/event-stream",
  });
  if (authorization !== undefined) headers.set("Authorization", authorization);
  return new Request(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "test", version: "1" },
      },
    }),
  });
}

/** api.unsplash.com への通信を差し替える。 */
export function mockUnsplash(reply: (request: Request) => Response | Promise<Response>) {
  return vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (input, init) => reply(new Request(input as RequestInfo, init)));
}

export async function connect(env: Env = ENV): Promise<Client> {
  const client = new Client({ name: "test", version: "1" });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(ENDPOINT), {
      requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } },
      fetch: (url, init) => send(new Request(url, init), env),
    }),
  );
  return client;
}

export async function call(name: string, args: Record<string, unknown>, env: Env = ENV) {
  const client = await connect(env);
  // 入力の検証エラーが例外で届いても、isError の結果と同じ形にそろえる。接続の失敗は対象外。
  const result = await client.callTool({ name, arguments: args }).catch((error: Error) => ({
    isError: true,
    content: [{ type: "text", text: error.message }],
  }));
  const first = (result.content as Array<{ type: string; text: string }>)[0];
  return { isError: result.isError === true, text: first?.text ?? "" };
}
