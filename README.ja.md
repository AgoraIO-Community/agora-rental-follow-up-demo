# Agora 不動産フォローアップデモ

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

> このデモは Agora Conversational AI v3（`agora-agents` 3.x、Platform API `https://agents.api.agora.io`）を使用します。v2 版は [`v2` ブランチ](https://github.com/AgoraIO-Community/agora-rental-follow-up-demo/tree/v2)にあります。

英語の音声またはクリックでサンフランシスコ湾岸とニューヨーク・ニュージャージーの販売物件を比較し、お気に入りや模擬内見を登録します。通話終了または Save for follow-up の後に Follow-up を選びます。3寝室、20万ドル以下で該当なしの場合は予算を150万ドルに変更して再検索してください。次の通話終了時に保存内容が更新されます。Reset で消去できます。

Node 24、pnpm 9.15.9 で `pnpm install --frozen-lockfile` を実行し、未作成なら env.local.example を .env.local にコピーして `pnpm dev` を実行します。http://localhost:3000 で架空の18物件、生成画像と模擬カレンダーを利用できます。音声以外はキー不要です。

音声には Agora の Conversational AI と RTM、NEXT_PUBLIC_AGORA_APP_ID、NEXT_AGORA_APP_CERTIFICATE が必要です。AGENT_TOOL_SERVER_URL に同じサーバーの公開 HTTPS オリジン（例 `ngrok http 3000`）を指定して再起動します。未設定時は一般的な案内のみです。任意の REPLIERS_API_KEY でサンプル検索を利用できます。対象地域は変動します。証明書とキーはサーバー専用です。

通話は最大10分です。署名済みで閲覧可能なデータをブラウザーで最大7日間保存します。固定証明書がなければ再起動で無効になります。実際の予約、発信、CRM 更新は行いません。`pnpm verify` で検証し、`pnpm build` と `pnpm start` で配備します。

ローカルの単一プロセスではメモリを使用できます。Vercel や複数インスタンスではサーバー側の `REDIS_URL` と共通の Agora 証明書を設定します。Production では `AGENT_TOOL_SERVER_URL` に本番の HTTPS オリジンを指定します。Preview は各デプロイの URL を使用するため、Agora からのアクセスを許可してください。

最後のお気に入りを削除したり、最後の内見をキャンセルしたりした後は、Save for follow-up で保存内容を更新してください。新しい通話を開始するには、7日間の有効期限までに11分以上の余裕が必要です。

[レシピと発信例](RECIPE.md) · [構成](ARCHITECTURE.md) · [MIT](LICENSE) · [第三者表記](THIRD_PARTY_NOTICES.md)
