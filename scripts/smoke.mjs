// 起動中のサーバーに MCP クライアントで接続し、動作を確かめる。
//   MCP_AUTH_TOKEN=... npm run smoke -- http://localhost:8787/mcp [--download]
// --download を付けると、最初の写真のダウンロードを Unsplash に実際に記録する。
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const args = process.argv.slice(2);
const url = args.find((arg) => !arg.startsWith("--")) ?? "http://localhost:8787/mcp";
const token = process.env.MCP_AUTH_TOKEN;
if (!token) {
  console.error("環境変数 MCP_AUTH_TOKEN を設定してください。");
  process.exit(1);
}

const client = new Client({ name: "smoke-test", version: "1.0.0" });
await client.connect(
  new StreamableHTTPClientTransport(new URL(url), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  }),
);

async function call(name, input) {
  const result = await client.callTool({ name, arguments: input });
  const text = result.content[0].text;
  console.log(`\n[${name}] ${result.isError ? "エラー" : "成功"}\n${text}`);
  if (result.isError) process.exitCode = 1;
  return result.isError ? undefined : JSON.parse(text);
}

const { tools } = await client.listTools();
console.log("ツール:", tools.map((tool) => tool.name).join(", "));
const found = await call("search_photos", { query: "coffee", per_page: 1 });
const id = found?.results[0]?.id;
if (id && args.includes("--download")) await call("download_asset", { asset_id: id });
await client.close();
