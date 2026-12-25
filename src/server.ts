import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";
import { searchPhotos, trackDownload, UnsplashError } from "./unsplash";

async function respond(run: () => Promise<unknown>) {
  try {
    const text = JSON.stringify(await run(), null, 2);
    return { content: [{ type: "text" as const, text }] };
  } catch (error) {
    const text =
      error instanceof UnsplashError
        ? error.message
        : "予期しないエラーが起きました。時間をおいて試し、続く場合はこのツールの配布元に報告してください。";
    return { content: [{ type: "text" as const, text }], isError: true };
  }
}

export function createServer(accessKey: string | undefined): McpServer {
  const server = new McpServer({ name: "photo-search-mcp", version: "1.0.0" });

  server.registerTool(
    "search_photos",
    {
      title: "写真を検索",
      description:
        "Unsplash の写真を検索する。画像を使うときは urls.raw に &w=1200&q=80&fm=webp などを付け足す（ixid は消さない）。" +
        "写真を採用したら、必ずその id で download_asset を呼ぶ。" +
        "写真を表示する場所には、撮影者（https://unsplash.com/@{user.username}）と Unsplash へのリンク付きクレジットを載せる。",
      inputSchema: z.object({
        query: z
          .string()
          .trim()
          .min(1)
          .describe("検索キーワード。短い英語のキーワード1つが最も結果がよい（例: cafe interior）"),
        orientation: z
          .enum(["landscape", "portrait", "squarish"])
          .optional()
          .describe("写真の向き。横長は landscape、縦長は portrait、正方形に近いものは squarish"),
        per_page: z.number().int().min(1).max(30).default(10).describe("1ページの件数（1〜30）"),
        page: z.number().int().min(1).default(1).describe("ページ番号"),
      }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    (params) => respond(() => searchPhotos(params, accessKey)),
  );

  server.registerTool(
    "download_asset",
    {
      title: "写真の使用を記録",
      description:
        "写真を採用したことを Unsplash に記録し、画像 URL を返す。ページに埋め込むなど、写真を実際に使うときに1枚につき1回呼ぶ（Unsplash の規約で必須）。" +
        "候補を見せるだけの段階では呼ばない。画像ファイルの保存はしない。" +
        "返る URL には ixid が付かないので埋め込みには使わず、search_photos の urls.raw を使う。",
      inputSchema: z.object({
        asset_id: z
          .string()
          .trim()
          .regex(/^[A-Za-z0-9_-]{1,64}$/, "写真の ID を指定してください（URL ではありません）")
          .describe("search_photos が返した写真の id"),
      }),
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    ({ asset_id }) => respond(() => trackDownload(asset_id, accessKey)),
  );

  return server;
}
