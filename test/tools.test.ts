import { afterEach, describe, expect, it, vi } from "vitest";
import { call, connect, ENV, KEY, mockUnsplash, TOKEN } from "./helpers";

const RAW = "https://images.unsplash.com/photo-1?ixid=M3wxMjM&ixlib=rb-4.1.0";
const LOCATION = "https://api.unsplash.com/photos/abc_-1/download?ixid=M3wxMjM";
const FILE = "https://images.unsplash.com/photo-1?ixid=M3wxMjM&fm=jpg";
const PHOTO = {
  id: "abc_-1",
  description: null,
  alt_description: "a cup of coffee",
  urls: { raw: RAW, full: "https://images.unsplash.com/full" },
  links: { html: "https://unsplash.com/photos/abc_-1", download_location: LOCATION },
  user: { name: "Jane Doe", username: "jane", email: "hidden" },
};

afterEach(() => vi.restoreAllMocks());

describe("ツール一覧", () => {
  it("2つのツールを、決められた入力名で公開する", async () => {
    const { tools } = await (await connect()).listTools();
    const inputs = Object.fromEntries(
      tools.map((tool) => [tool.name, Object.keys(tool.inputSchema.properties ?? {}).sort()]),
    );
    expect(inputs).toEqual({
      search_photos: ["orientation", "page", "per_page", "query"],
      download_asset: ["asset_id"],
    });
  });
});

describe("search_photos", () => {
  it("必要なフィールドだけを返し、ixid を残す", async () => {
    const requests: Request[] = [];
    mockUnsplash((request) => {
      requests.push(request);
      return Response.json({ total: 21, total_pages: 5, results: [PHOTO] });
    });
    const result = await call("search_photos", {
      query: "coffee & tea",
      orientation: "landscape",
      per_page: 5,
      page: 2,
    });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toEqual({
      total: 21,
      total_pages: 5,
      results: [
        {
          id: "abc_-1",
          description: null,
          alt_description: "a cup of coffee",
          urls: { raw: RAW },
          links: { html: "https://unsplash.com/photos/abc_-1" },
          user: { name: "Jane Doe", username: "jane" },
        },
      ],
    });

    expect(requests).toHaveLength(1);
    const url = new URL(requests[0]!.url);
    expect(url.origin + url.pathname).toBe("https://api.unsplash.com/search/photos");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      query: "coffee & tea",
      orientation: "landscape",
      per_page: "5",
      page: "2",
    });
    expect(requests[0]!.headers.get("Authorization")).toBe(`Client-ID ${KEY}`);
    expect(requests[0]!.url).not.toContain(KEY);
  });

  it("省略時は10件・1ページ目、0件でもエラーにしない", async () => {
    let url = "";
    mockUnsplash((request) => {
      url = request.url;
      return Response.json({ total: 0, total_pages: 0, results: [] });
    });
    const result = await call("search_photos", { query: "zzz" });
    expect(result.isError).toBe(false);
    expect(new URL(url).search).toBe("?query=zzz&per_page=10&page=1");
  });

  it.each([
    [{ query: " " }],
    [{ query: "a", per_page: 31 }],
    [{ query: "a", page: 0 }],
    [{ query: "a", orientation: "wide" }],
    [{}],
  ])("不正な入力 %j は Unsplash を呼ばずに拒否する", async (args) => {
    const upstream = mockUnsplash(() => new Response());
    expect((await call("search_photos", args)).isError).toBe(true);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe("download_asset", () => {
  it("download_location を ixid ごと呼んで記録し、画像 URL を返す", async () => {
    const urls: string[] = [];
    mockUnsplash((request) => {
      urls.push(request.url);
      return Response.json(request.url === LOCATION ? { url: FILE } : PHOTO);
    });
    const result = await call("download_asset", { asset_id: "abc_-1" });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toEqual({ url: FILE });
    expect(urls).toEqual(["https://api.unsplash.com/photos/abc_-1", LOCATION]);
  });

  it("記録に失敗したら、成功として返さない", async () => {
    mockUnsplash((request) =>
      request.url === LOCATION ? new Response("", { status: 500 }) : Response.json(PHOTO),
    );
    const result = await call("download_asset", { asset_id: "abc_-1" });
    expect(result.isError).toBe(true);
    expect(result.text).toContain("障害");
  });

  it("記録先が Unsplash の API 以外なら、キーを送らない", async () => {
    const upstream = mockUnsplash(() =>
      Response.json({ ...PHOTO, links: { download_location: "https://evil.example/x" } }),
    );
    expect((await call("download_asset", { asset_id: "abc" })).isError).toBe(true);
    expect(upstream).toHaveBeenCalledTimes(1);
  });

  it("ID 以外の文字列は Unsplash を呼ばずに拒否する", async () => {
    const upstream = mockUnsplash(() => new Response());
    expect((await call("download_asset", { asset_id: "../me" })).isError).toBe(true);
    expect(upstream).not.toHaveBeenCalled();
  });
});

describe("Unsplash のエラー", () => {
  // 応答にキーやトークンが混ざっていても、外へ出さないことも確かめる。
  const leaky = `Invalid ${KEY} ${TOKEN}`;
  const cases: Array<[string, () => Response, string]> = [
    ["キー不正", () => new Response(leaky, { status: 401 }), "Access Key が正しくありません"],
    ["上限超過 429", () => new Response(leaky, { status: 429 }), "利用上限"],
    [
      "上限超過 403（残り0）",
      () => new Response(leaky, { status: 403, headers: { "X-Ratelimit-Remaining": "0" } }),
      "利用上限",
    ],
    [
      "上限超過 403（本文）",
      () => new Response(`Rate Limit Exceeded ${leaky}`, { status: 403 }),
      "利用上限",
    ],
    ["その他の 403", () => new Response(leaky, { status: 403 }), "アクセスを拒否"],
    ["写真なし", () => new Response(leaky, { status: 404 }), "見つかりません"],
    ["障害", () => new Response(leaky, { status: 503 }), "障害"],
    ["その他", () => new Response(leaky, { status: 422 }), "HTTP 422"],
    ["JSON でない応答", () => new Response(leaky), "想定外の応答"],
    ["形の違う JSON", () => Response.json({ errors: [leaky] }), "想定外の応答"],
    [
      "リダイレクト",
      () => new Response(null, { status: 302, headers: { Location: "https://evil.example" } }),
      "HTTP 302",
    ],
  ];

  it.each(cases)("%s を日本語で説明し、秘密情報を出さない", async (_name, reply, message) => {
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );
    mockUnsplash(reply);
    for (const [tool, args] of [
      ["search_photos", { query: "cat" }],
      ["download_asset", { asset_id: "abc" }],
    ] as const) {
      const result = await call(tool, args);
      expect(result.isError).toBe(true);
      expect(result.text).toContain(message);
      expect(result.text).not.toContain(KEY);
      expect(result.text).not.toContain(TOKEN);
    }
    const logged = JSON.stringify(logs.flatMap((spy) => spy.mock.calls));
    expect(logged).not.toContain(KEY);
    expect(logged).not.toContain(TOKEN);
  });

  it("通信の失敗では、例外の中身を出さない", async () => {
    mockUnsplash(() => {
      throw new Error(leaky);
    });
    const result = await call("search_photos", { query: "cat" });
    expect(result.isError).toBe(true);
    expect(result.text).toContain("接続できない");
    expect(result.text).not.toContain(KEY);
  });

  it.each([undefined, "", "日本語のキー"])(
    "Access Key が %j なら、Unsplash を呼ばずに設定方法を伝える",
    async (key) => {
      const upstream = mockUnsplash(() => new Response());
      const env = { ...ENV, UNSPLASH_ACCESS_KEY: key };
      const result = await call("search_photos", { query: "cat" }, env);
      expect(result.isError).toBe(true);
      expect(result.text).toContain("UNSPLASH_ACCESS_KEY");
      expect(upstream).not.toHaveBeenCalled();
    },
  );
});
