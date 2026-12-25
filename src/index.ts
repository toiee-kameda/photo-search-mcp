import { createMcpHandler } from "agents/mcp/server";
import { authorize } from "./auth";
import { createServer } from "./server";

export interface Env {
  UNSPLASH_ACCESS_KEY?: string;
  MCP_AUTH_TOKEN?: string;
}

export default {
  async fetch(request, env, ctx) {
    // 認証は、パスの判定や MCP の処理より必ず先に行う。
    const rejected = await authorize(request, env.MCP_AUTH_TOKEN);
    if (rejected) return rejected;

    if (new URL(request.url).pathname !== "/mcp") {
      return Response.json(
        { error: "ページが見つかりません。MCP サーバーの URL は、末尾が /mcp です。" },
        { status: 404 },
      );
    }

    const handler = createMcpHandler(() => createServer(env.UNSPLASH_ACCESS_KEY), {
      route: "/mcp",
      corsOptions: false,
    });
    return handler(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
