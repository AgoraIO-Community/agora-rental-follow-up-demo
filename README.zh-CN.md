# Agora 房地产跟进助手

[English](README.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

通过英语语音或点击比较旧金山湾区和纽约、新泽西在售示例房源，收藏房屋并模拟预约看房。结束通话或选择 Save for follow-up 后，选择 Follow-up 继续。试试三卧室、预算20万美元的搜索。如果没有结果，在下一次通话中将预算提高到150万美元。结束跟进后自动更新记录。Reset 可清除记录。

使用 Node.js 24 和 pnpm 9.15.9，登录 Agora CLI。要复用指定项目，在首条命令后加 `--project <project-id>`。没有已有项目时，CLI 可能自动创建项目。

```bash
agora init my-app --recipe agora-rental-follow-up-demo
cd my-app
pnpm install --frozen-lockfile
pnpm run doctor
pnpm run dev
```

保留 CLI 生成的 `.env.local`。若使用源码或 npm 创建器，在应用目录从安装依赖开始。仅当 `.env.local` 不存在时才复制 `env.local.example`。`doctor` 检查 Node 24、pnpm、示例文件和环境变量或 `.env.local` 中的两项语音配置，不验证凭证或回调可达性。仅点击体验时，安装后可直接运行 `pnpm run dev`，打开 http://localhost:3000。内置 18 套虚构在售房源（湾区 12 套、纽约市 3 套、新泽西 3 套），无语音凭证时也可操作卡片和模拟预约。

语音需要启用 Agora RTC、信令（RTM）和 Conversational AI，并设置 NEXT_PUBLIC_AGORA_APP_ID 和 NEXT_AGORA_APP_CERTIFICATE。将 AGENT_TOOL_SERVER_URL 设置为同一服务器的公开 HTTPS 来源（例如运行 `ngrok http 3000`），然后重启。如果未设置该地址，语音只提供一般建议。可选 REPLIERS_API_KEY 支持样例搜索，覆盖范围可能变化。证书和密钥仅限服务端使用。

每次通话最长10分钟。浏览器保存已签名、可读取的示例记录，最长7天。未配置固定证书时，服务重启会使记录失效。不会实际预约、拨号或写入 CRM。用 `pnpm verify` 验证，运行 `pnpm build` 和 `pnpm start` 部署。

本地单进程可使用内存。Vercel 和多实例部署需在服务端配置 `REDIS_URL`，各实例使用相同的 Agora 证书。Production 的 `AGENT_TOOL_SERVER_URL` 填生产环境 HTTPS 来源，Preview 默认使用自身部署地址，需允许 Agora 回调。

删除最后一条收藏或取消最后一次预约后，点击 Save for follow-up 更新已保存的记录。七天有效期内，剩余时间至少为 11 分钟时可以开始新通话。

[开发指南和外呼示例](RECIPE.md) · [架构](ARCHITECTURE.md) · [MIT](LICENSE) · [第三方声明](THIRD_PARTY_NOTICES.md)
