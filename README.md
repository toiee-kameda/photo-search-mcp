# photo-search-mcp

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/toiee-kameda/photo-search-mcp)

Claude Code で Web サイトを作りながら、Unsplash の写真を検索できるようにする MCP サーバーです。上のボタンから、自分の Cloudflare アカウントに設置して使います。

> [!IMPORTANT]
> **非公式のツールです。** Unsplash とは提携しておらず、承認や支援も受けていません。
> Web サイトを制作する開発者が、自分の Unsplash 開発者アカウントと Access Key で使うことを前提にしています。

## できること

| ツール | 内容 |
|---|---|
| `search_photos` | キーワードで写真を検索する。向き（`orientation`）、件数（`per_page`、最大30）、ページ（`page`）を指定できる |
| `download_asset` | 写真を使ったことを Unsplash に記録する（規約で必須）。画像の保存や再配信はしない |

## 用意するもの

- [Unsplash](https://unsplash.com/join) のアカウント
- [Cloudflare](https://dash.cloudflare.com/sign-up) のアカウント
- [GitHub](https://github.com/signup) または GitLab のアカウント（ボタンを押すと、このリポジトリが自分のアカウントに複製されます）
- [Claude Code](https://code.claude.com/docs)

## 設置の手順

### 1. Unsplash の Access Key を取得する

1. [Unsplash のアプリ一覧](https://unsplash.com/oauth/applications)を開き、**New Application** を押す
2. 規約を読んで同意し、アプリ名と説明を入力する
   - アプリ名に「Unsplash」は使えません。自分のサイト名や屋号などにしてください
   - 説明には、実際の用途を書いてください（例: Web サイト制作中に、掲載する写真を探すため）
3. 作成したアプリの画面で **Access Key** を控える（Secret Key は使いません）

### 2. コネクタ用APIキーを作る

このサーバーを他人に使われないようにするための、自分専用のキーです。Claude のコネクタ設定画面で「APIキー」の欄に入力します。手順1の Access Key とは別のものです。

1. [コネクタ用APIキーをつくるページ](https://toiee-kameda.github.io/photo-search-mcp/)を開き、**キーをつくる** を押す
2. **コピーする** を押し、パスワード管理アプリなどに保存する

コネクタ用APIキーはブラウザの中だけで作られ、どこにも送信されません（[ページのソースコード](docs/index.html)）。

パスワード管理アプリで英数字32文字以上のパスワードを作るか、ターミナルで `openssl rand -hex 32` を実行しても構いません。32文字未満だとサーバーは動きません。

### 3. Cloudflare に設置する

1. このページの先頭にある **Deploy to Cloudflare** ボタンを押す
2. Cloudflare にログインし、GitHub（または GitLab）と連携する
3. 次の2つを入力する

   | 項目 | 入力する値 |
   |---|---|
   | `UNSPLASH_ACCESS_KEY` | 手順1の Access Key |
   | `MCP_AUTH_TOKEN` | 手順2のコネクタ用APIキー |

4. 設置が終わったら、`https://photo-search-mcp.（自分のサブドメイン）.workers.dev` という形の URL を控える

使うときの URL は、**末尾に `/mcp` を付けたもの**です。

## Claude（Web 版・デスクトップ版）に追加する

### 1. 接続の仕方

サイドバーのプラグインを開き、追加ボタンから「カスタムコネクタ」を選択します。サーバーURLに、以下のようなURLを入力し、続けます。`/mcp` を忘れずにつけてください。

```
例)
https://photo-search-mcp.（自分のサブドメイン）.workers.dev/mcp
```

続けると、カスタムコネクタの追加画面になるので、名前を「Unsplash 画像検索」など、わかりやすい名前を付けます。

サインイン方法が自動で判定されて、入力項目が２つでます。

- APIキー : 設置の手順2で作った「コネクタ用APIキー」（`MCP_AUTH_TOKEN` に登録したもの）を貼り付けます
- 送信方法 : 自動で「Authorization: Bearer」が設定されています（変更しない）

注意事項

- 追加した後で認証の設定は変えられません。コネクタ用APIキーを変えたときは、コネクタを削除して追加し直してください
- 無料プランで追加できるカスタムコネクタは1つです
- Team・Enterprise プランでは、原則として組織の Owner だけが追加できます。Access Key と利用上限は、組織の全員で共有することになります

詳しくは [Claude の公式ドキュメント](https://claude.com/docs/connectors/custom/remote-mcp)を見てください。

### 2. 動作を確認する

1. Claude のチャットを開く
2. 次のように頼む

   > photo-search を使って、カフェの内装の横長写真を5枚探して

3. 「1枚目を使います。ダウンロードを記録して」と頼み、エラーが出ないことを確かめる

## 利用上限

- Unsplash に登録した直後のアプリは、**1時間に50回**まで API を使えます
- `search_photos` は1回につき1回分、`download_asset` は**1回につき2回分**を使います
- 画像の表示そのものは回数に含まれません
- 上限を増やすには、Unsplash に本番利用（Production）を申請し、審査を受ける必要があります

## 写真を使うときの決まり

[Unsplash API ガイドライン](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)と [API 規約](https://unsplash.com/api-terms)を必ず読んでください。主な決まりは次のとおりです。

- **クレジットを載せる。** 撮影者と Unsplash の名前を、リンク付きで表示します

  ```html
  Photo by <a href="https://unsplash.com/@撮影者のユーザー名?utm_source=サイト名&utm_medium=referral">撮影者名</a>
  on <a href="https://unsplash.com/?utm_source=サイト名&utm_medium=referral">Unsplash</a>
  ```

- **使う写真ごとに `download_asset` を呼ぶ。** 候補を見ただけの写真では不要です
- **画像は Unsplash の URL のまま表示する。** 自分のサーバーに保存して配信しないでください。`urls.raw` に付いている `ixid` も消さないでください。`download_asset` が返す URL には `ixid` が付かないので、埋め込みには `search_photos` の `urls.raw` を使います
- **Access Key を他人に教えない。** 複数人で使う場合も、各自が自分の Access Key で設置してください
- **自分のアプリのプライバシーポリシーを公開する。** 規約で、開発者アプリごとに求められています

ガイドラインには「アプリの利用者に開発者登録を求めるべきではない」という項目もあります。このテンプレートは一般の利用者向けのアプリではなく、開発者が自分用に設置するものとして公開しています。Unsplash の確認を受けたものではないので、規約に合うかどうかは各自で判断してください。

## よくあるエラー

| 表示 | 原因と対処 |
|---|---|
| 認証に失敗しました（401） | コネクタ用APIキーが違います。Claude のコネクタを削除し、正しいコネクタ用APIキーで追加し直してください |
| MCP_AUTH_TOKEN が設定されていない／短すぎる（503） | 下の「秘密情報を変更する」の方法で、32文字以上のコネクタ用APIキーを設定してください |
| ページが見つかりません（404） | URL の末尾に `/mcp` を付けてください |
| Access Key が正しくありません | Secret Key を入れていないか確認し、Access Key を設定し直してください |
| 利用上限に達しました | 時間をおいてください。上限は1時間あたりの回数です |
| Unsplash 側で障害が起きているようです | [Unsplash の稼働状況](https://status.unsplash.com)を確認し、時間をおいてください |
| Claude に接続エラーとだけ表示される | コネクタ用APIキーと URL を確認してください。多くは 401 か 404 が原因です |

### 秘密情報を変更する

[Cloudflare の管理画面](https://dash.cloudflare.com)で、この Worker の **Settings** → **Variables and Secrets** を開き、対象の値を変更して反映（Deploy）します。コネクタ用APIキーを変えたら、Claude 側の設定も更新してください。

## 新しい版に更新する

設置すると、自分の GitHub（または GitLab）にこのリポジトリの複製が作られます。複製には、このリポジトリの更新は自動で反映されません。更新するときは、Claude Code で新しい版を取り込みます。

1. Claude Code を開き、次の文をそのまま貼り付けて頼む

   ```text
   自分の GitHub（または GitLab）にある photo-search-mcp の複製を、
   https://github.com/toiee-kameda/photo-search-mcp の最新版に更新してください。

   - 複製が手元になければ、クローンしてください。リポジトリ名が違うときは、私に確認してください
   - 複製は元のリポジトリと履歴がつながっていない場合があります。そのときは、ファイルの差分を比べて取り込んでください
   - wrangler.jsonc の name は、今の値のまま変えないでください
   - 私が自分で変えた箇所があれば、上書きする前に知らせてください
   - キーやトークンは、ファイルに書いたり表示したりしないでください
   - npm ci と npm run check が通ることを確かめ、変更内容を見せてください。私が確認してから push してください
   ```

2. 変更内容を確認し、問題がなければ push を頼む
3. [Cloudflare の管理画面](https://dash.cloudflare.com)でこの Worker の **Deployments** を開き、新しい版が反映されたことを確かめる
4. Claude で写真を検索し、動くことを確かめる

`UNSPLASH_ACCESS_KEY` と `MCP_AUTH_TOKEN` は Cloudflare に残るので、入力し直す必要はありません。URL も変わらないため、Claude のコネクタもそのまま使えます。

うまくいかないときは、先頭のボタンから別の名前で設置し直してください。URL が変わるので、Claude のコネクタも削除して追加し直します。新しい方が動いたら、古い Worker は Cloudflare の管理画面で削除してください。

## 扱うデータ

- 検索キーワードと写真の ID を、Unsplash の API に送ります。Unsplash での扱いは [Unsplash のプライバシーポリシー](https://unsplash.com/privacy)に従います
- このサーバーは、検索内容や写真を保存しません。このリポジトリの作者にも送りません
- Access Key とコネクタ用APIキーは、自分の Cloudflare アカウントにシークレットとして保存されます。このプログラムがログやエラー文に出すことはありません

## 開発者向け

```bash
npm install
```

```bash
cp .dev.vars.example .dev.vars
```

`.dev.vars` に2つの値を書いてから起動します。このファイルは Git の対象外です。

```bash
npm run dev
```

型チェック、テスト、ビルドの確認をまとめて行います。テストは Unsplash に接続しません。

```bash
npm run check
```

起動中のサーバーに、MCP クライアントから接続して確かめます。`--download` を付けると、Unsplash にダウンロードが実際に記録されます。

```bash
MCP_AUTH_TOKEN=ここにコネクタ用APIキー npm run smoke -- http://localhost:8787/mcp
```

独自ドメインで公開する場合は、`createMcpHandler` の `allowedHostnames` と `allowedOriginHostnames` も設定してください（[公式ドキュメント](https://developers.cloudflare.com/agents/model-context-protocol/apis/handler-api/)）。

## ライセンス

プログラムは [MIT License](LICENSE) です。Unsplash の写真には、Unsplash のライセンスと API 規約が適用されます。Unsplash の名称は、Unsplash の商標です。
