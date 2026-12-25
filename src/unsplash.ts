import { readSecret } from "./auth";

const API_ORIGIN = "https://api.unsplash.com";
const TIMEOUT_MS = 10_000;

/** 利用者にそのまま見せてよい、日本語の説明だけを持つエラー。 */
export class UnsplashError extends Error {}

export type Orientation = "landscape" | "portrait" | "squarish";

export interface SearchParams {
  query: string;
  orientation?: Orientation;
  per_page: number;
  page: number;
}

interface ApiPhoto {
  id: string;
  description: string | null;
  alt_description: string | null;
  urls: { raw: string };
  links: { html: string; download_location?: string };
  user: { name: string; username: string };
}

const MESSAGES = {
  noKey:
    "UNSPLASH_ACCESS_KEY が設定されていないか、使えない文字が含まれています。Cloudflare の管理画面で、この Worker のシークレットに Unsplash の Access Key を設定してください。",
  badKey:
    "Unsplash の Access Key が正しくありません。https://unsplash.com/oauth/applications で Access Key（Secret Key ではない方）を確認し、Cloudflare の管理画面で UNSPLASH_ACCESS_KEY を設定し直してください。",
  rateLimit:
    "Unsplash API の利用上限に達しました。上限は1時間あたりの回数で決まっています（登録直後のアプリは毎時50回）。しばらく待ってから、もう一度試してください。",
  forbidden:
    "Unsplash にアクセスを拒否されました。https://unsplash.com/oauth/applications で、アプリが停止されていないか確認してください。",
  notFound:
    "指定した写真が Unsplash に見つかりません。ID が違うか、写真が削除された可能性があります。search_photos で検索し直してください。",
  outage:
    "Unsplash 側で障害が起きているようです。https://status.unsplash.com で状況を確認し、時間をおいて試してください。",
  network:
    "Unsplash に接続できないか、時間内に応答がありませんでした。時間をおいて、もう一度試してください。",
  badResponse:
    "Unsplash から想定外の応答が返りました。時間をおいて試し、続く場合はこのツールの配布元に報告してください。",
} as const;

async function errorFor(response: Response): Promise<UnsplashError> {
  const { status } = response;
  if (status === 401) return new UnsplashError(MESSAGES.badKey);
  if (status === 429) return new UnsplashError(MESSAGES.rateLimit);
  if (status === 403) {
    // 上限超過時のステータスは公式資料に記載がないため、403 の中身も見て判断する。
    const body = await response.text().catch(() => "");
    const exhausted = response.headers.get("X-Ratelimit-Remaining")?.trim() === "0";
    return new UnsplashError(
      exhausted || /rate limit/i.test(body) ? MESSAGES.rateLimit : MESSAGES.forbidden,
    );
  }
  if (status === 404) return new UnsplashError(MESSAGES.notFound);
  if (status >= 500) return new UnsplashError(MESSAGES.outage);
  return new UnsplashError(`${MESSAGES.badResponse}（HTTP ${status}）`);
}

async function get<T>(url: URL, configuredKey: string | undefined): Promise<T> {
  const key = readSecret(configuredKey);
  if (!/^[\x21-\x7e]+$/.test(key)) throw new UnsplashError(MESSAGES.noKey);
  // キーを Unsplash の API 以外へ送らない。
  if (url.origin !== API_ORIGIN) throw new UnsplashError(MESSAGES.badResponse);

  let response: Response;
  try {
    response = await fetch(url.href, {
      headers: { Authorization: `Client-ID ${key}`, "Accept-Version": "v1" },
      redirect: "manual",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    // 元の例外にはリクエストの内容が含まれうるので、引き継がない。
    throw new UnsplashError(MESSAGES.network);
  }
  if (!response.ok) throw await errorFor(response);
  try {
    return (await response.json()) as T;
  } catch {
    throw new UnsplashError(MESSAGES.badResponse);
  }
}

export async function searchPhotos(params: SearchParams, key: string | undefined) {
  const url = new URL("/search/photos", API_ORIGIN);
  url.searchParams.set("query", params.query);
  url.searchParams.set("per_page", String(params.per_page));
  url.searchParams.set("page", String(params.page));
  if (params.orientation) url.searchParams.set("orientation", params.orientation);

  const data = await get<{ total: number; total_pages: number; results: ApiPhoto[] }>(url, key);
  if (!Array.isArray(data?.results)) throw new UnsplashError(MESSAGES.badResponse);

  return {
    total: data.total,
    total_pages: data.total_pages,
    results: data.results.map((photo) => ({
      id: photo.id,
      description: photo.description,
      alt_description: photo.alt_description,
      urls: { raw: photo.urls.raw },
      links: { html: photo.links.html },
      user: { name: photo.user.name, username: photo.user.username },
    })),
  };
}

/**
 * ダウンロードを記録する。ガイドラインの指定どおり、写真情報に含まれる
 * download_location を ixid などのパラメータごと、変更せずに呼ぶ。
 */
export async function trackDownload(assetId: string, key: string | undefined) {
  const photo = await get<ApiPhoto>(
    new URL(`/photos/${encodeURIComponent(assetId)}`, API_ORIGIN),
    key,
  );
  const location = photo?.links?.download_location;
  if (!location || !URL.canParse(location)) throw new UnsplashError(MESSAGES.badResponse);

  const { url } = (await get<{ url?: string } | null>(new URL(location), key)) ?? {};
  if (typeof url !== "string") throw new UnsplashError(MESSAGES.badResponse);
  return { url };
}
