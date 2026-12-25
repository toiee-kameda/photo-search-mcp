import { afterEach, describe, expect, it, vi } from "vitest";
import { ENDPOINT, ENV, initialize, KEY, mockUnsplash, send, TOKEN } from "./helpers";

afterEach(() => vi.restoreAllMocks());

describe("認証", () => {
  it.each([
    ["ヘッダーなし", undefined],
    ["誤ったトークン", "Bearer wrong-token-0123456789-0123456789-abc"],
    ["先頭だけ一致", `Bearer ${TOKEN.slice(0, -1)}`],
    ["余分な文字つき", `Bearer ${TOKEN}x`],
    ["Bearer なし", TOKEN],
    ["Basic 認証", `Basic ${TOKEN}`],
    ["空の Bearer", "Bearer "],
  ])("%s は 401 で拒否する", async (_name, authorization) => {
    const upstream = mockUnsplash(() => new Response());
    const response = await send(initialize(authorization));
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe("Bearer");
    const body = await response.text();
    expect(body).toContain("認証に失敗しました");
    expect(body).not.toContain(TOKEN);
    expect(body).not.toContain(KEY);
    expect(upstream).not.toHaveBeenCalled();
  });

  it.each([
    ["未設定", undefined, "設定されていない"],
    ["空文字", "", "設定されていない"],
    ["空白だけ", "  \n", "設定されていない"],
    ["短すぎる", "short", "短すぎる"],
  ])("MCP_AUTH_TOKEN が%sなら全リクエストを拒否する", async (_name, token, message) => {
    const env = { ...ENV, MCP_AUTH_TOKEN: token };
    for (const authorization of [undefined, "Bearer ", "Bearer undefined", `Bearer ${token}`]) {
      const response = await send(initialize(authorization), env);
      expect(response.status).toBe(503);
      expect(await response.text()).toContain(message);
    }
    expect((await send(new Request(new URL("/", ENDPOINT)), env)).status).toBe(503);
  });

  it("正しいトークンなら通す（大文字小文字の違う bearer と、設定値の前後の空白も許す）", async () => {
    expect((await send(initialize(`Bearer ${TOKEN}`))).status).toBe(200);
    expect((await send(initialize(`bearer ${TOKEN}`))).status).toBe(200);
    const env = { ...ENV, MCP_AUTH_TOKEN: ` ${TOKEN}\n` };
    expect((await send(initialize(`Bearer ${TOKEN}`), env)).status).toBe(200);
  });

  it("/mcp 以外も認証が必要で、認証後は 404 を返す", async () => {
    const other = new URL("/other", ENDPOINT).href;
    expect((await send(initialize(undefined, other))).status).toBe(401);
    expect((await send(initialize(`Bearer ${TOKEN}`, other))).status).toBe(404);
  });
});
