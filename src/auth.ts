export const MIN_TOKEN_LENGTH = 32;

/** 貼り付け時に混ざりやすい前後の空白と改行を取り除く。 */
export function readSecret(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

async function sha256(value: string): Promise<ArrayBuffer> {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
}

/** 長さも含めて、比較にかかる時間からトークンを推測されないようにする。 */
async function safeEqual(a: string, b: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256(a), sha256(b)]);
  return crypto.subtle.timingSafeEqual(hashA, hashB);
}

function reject(status: number, message: string, headers?: HeadersInit): Response {
  return Response.json({ error: message }, { status, headers });
}

/** 通してよいリクエストなら null、拒否するなら返すべきレスポンスを返す。 */
export async function authorize(
  request: Request,
  configuredToken: string | undefined,
): Promise<Response | null> {
  const expected = readSecret(configuredToken);

  if (expected.length < MIN_TOKEN_LENGTH) {
    return reject(
      503,
      expected === ""
        ? "MCP_AUTH_TOKEN が設定されていないため、すべてのリクエストを拒否しています。Cloudflare の管理画面で、この Worker のシークレットに MCP_AUTH_TOKEN を追加してください。"
        : `MCP_AUTH_TOKEN が短すぎるため、すべてのリクエストを拒否しています。${MIN_TOKEN_LENGTH}文字以上のランダムな文字列に変更してください。`,
    );
  }

  const header = request.headers.get("Authorization") ?? "";
  const provided = /^Bearer +(\S+)\s*$/i.exec(header)?.[1];
  if (provided === undefined || !(await safeEqual(provided, expected))) {
    return reject(
      401,
      "認証に失敗しました。Authorization ヘッダーに「Bearer 」と MCP_AUTH_TOKEN の値を指定してください。",
      { "WWW-Authenticate": "Bearer" },
    );
  }
  return null;
}
