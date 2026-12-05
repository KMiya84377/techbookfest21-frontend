# 定期実行用エージェント

毎朝6時(東京時間)に呼ばれ、AWSの最新情報(What's New)を取得して、共通のニュース(ニュースマスター)だけを保存する、Strands Agentsのエージェント(HTTP)です。ユーザーごとの状態は作りません。チャット用のエージェント([chat-agent](../chat-agent/README.md))とは、環境を完全に分けています。

このフォルダで、次のように起動・テストします(Python 3.14とuvが必要。chat-agentとそろえています)。

```bash
uv run python -m batch.main
uv run --with pytest python -m pytest tests
```

- `POST /invocations` に `{"days": 1}` を送ると、その日数分のニュースを取得します(1〜30日)。省略時は直近3日分を確認します。
- 保存済みの記事はDynamoDBで先に除外し、新着だけをモデルに渡します。生成や保存に失敗した記事が残る場合は `ok: false` と失敗した記事のIDを返します。
- AWS上では、EventBridge Scheduler から Lambda(`scheduler/handler.py`)経由で呼ばれます。失敗するとアラームが鳴ります。
- AWSの構成(Runtime・Scheduler・Lambda・アラーム)は、`infra/stack.ts` のCDKで定義しています。CDKのアプリは `webapp/` にあり、`webapp/cdk-blocks/index.cdk.ts` から呼ばれます(`npm run deploy:batch`)。
- RSSの取得とDynamoDBの読み書きは `batch/tools.py` が担当します。ニュースの保存形式を変えるときは、チャット用エージェント側にも合わせて反映してください。
- ログは、標準の `logging` にJSON整形を付けた `batch/log.py` で、ライブラリのログも含めて、標準出力に1行のJSONとして出します。

## 本との対応

| 本の章・節 | 内容 | ファイル |
| --- | --- | --- |
| 第4章4.4.3 | 定期取得は、BlocksのCronJobではなく、CDKで定義する(EventBridge Scheduler、Lambda、AgentCore Runtime) | [infra/stack.ts](infra/stack.ts)、[scheduler/handler.py](scheduler/handler.py) |
| 第4章4.4.4 | Webアプリやチャット用エージェントとは別のワークフローで、手動実行してデプロイする | [../.github/workflows/deploy-batch.yml](../.github/workflows/deploy-batch.yml) |

AgentCore Runtimeのプロトコルは、チャット用(AG-UI)と違い、HTTPです。画面とつながらず、1回の取得の結果をJSONで返すだけのためです。

ユーザーの関心に合うニュースを選ぶ処理は、このエージェントではなく、Webアプリの「[関心に合う新着の通知](../webapp/README.md#関心に合う新着の通知)」が、チャット用エージェントを呼んで行います。
