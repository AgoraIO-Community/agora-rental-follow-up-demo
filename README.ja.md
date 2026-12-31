# Agora 不動産フォローアップデモ

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

英語の音声またはクリックでサンフランシスコ湾岸とニューヨーク・ニュージャージーの販売物件を比較し、お気に入りや模擬内見を登録します。通話終了または Save for follow-up の後に Follow-up を選びます。3寝室、20万ドル以下で該当なしの場合は予算を150万ドルに変更して再検索してください。次の通話終了時に保存内容が更新されます。Reset で消去できます。

Node.js 24 と pnpm 9.15.9 を用意し、Agora CLI にログインします。既存のプロジェクトを指定するには最初のコマンドに `--project <project-id>` を追加します。既存のプロジェクトがない場合、CLI が新規作成することがあります。

```bash
agora init my-app --recipe agora-rental-follow-up-demo
cd my-app
pnpm install --frozen-lockfile
pnpm run doctor
pnpm run dev
```

CLI が生成した `.env.local` を保持します。ソースや npm から作成した場合はアプリのディレクトリで依存関係のインストールから始め、`.env.local` がない場合だけ `env.local.example` をコピーします。`doctor` は Node 24、pnpm、サンプルファイル、環境変数または `.env.local` の音声設定 2 項目を確認します。認証情報の有効性やコールバックの到達性は確認しません。クリック操作だけなら、インストール後に `pnpm run dev` で http://localhost:3000 を開きます。内蔵の架空の販売物件 18 件（ベイエリア 12 件、ニューヨーク市 3 件、ニュージャージー州 3 件）と模擬内見は音声の設定なしで利用できます。

音声には Agora の RTC、Signaling（RTM）、Conversational AI、NEXT_PUBLIC_AGORA_APP_ID、NEXT_AGORA_APP_CERTIFICATE が必要です。AGENT_TOOL_SERVER_URL に同じサーバーの公開 HTTPS オリジン（例 `ngrok http 3000`）を指定して再起動します。未設定時は一般的な案内のみです。任意の REPLIERS_API_KEY でサンプル検索を利用できます。対象地域は変動します。証明書とキーはサーバー専用です。

通話は最大10分です。署名済みで閲覧可能なデータをブラウザーで最大7日間保存します。固定証明書がなければ再起動で無効になります。実際の予約、発信、CRM 更新は行いません。`pnpm verify` で検証し、`pnpm build` と `pnpm start` で配備します。

ローカルの単一プロセスではメモリを使用できます。Vercel や複数インスタンスではサーバー側の `REDIS_URL` と共通の Agora 証明書を設定します。Production では `AGENT_TOOL_SERVER_URL` に本番の HTTPS オリジンを指定します。Preview は各デプロイの URL を使用するため、Agora からのアクセスを許可してください。

最後のお気に入りを削除したり、最後の内見をキャンセルしたりした後は、Save for follow-up で保存内容を更新してください。新しい通話を開始するには、7日間の有効期限までに11分以上の余裕が必要です。

[レシピと発信例](RECIPE.md) · [構成](ARCHITECTURE.md) · [MIT](LICENSE) · [第三者表記](THIRD_PARTY_NOTICES.md)
