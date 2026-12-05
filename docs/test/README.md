# ローカル開発のテスト戦略

このリポジトリを、AWSにデプロイせずに手元で確かめるときの方針です。

## 方針

テストしたい層だけを本物で動かし、その層が呼ぶ先をモックに置き換えます。モックの応答は固定なので、同じ操作をすれば同じ結果になり、何を確かめたかが分かります。

## 層ごとのモック

| テスト対象 | 接続元 | 本来の接続先 | 接続先（モック） |
| --- | --- | --- | --- |
| フロントエンド | Astroの画面（CopilotKit） | CopilotKit Runtimeと、チャット用エージェント | AIMock（AGUIMock）。画面はAstroのCopilotKit Runtimeを通してつなぐ |
| バックエンド | AstroのCopilotKit Runtime | チャット用エージェント | AIMock（AGUIMock） |
| AIエージェント | チャット用エージェント（Strands Agents） | Amazon Bedrock | AIMock（LLMock） |
| AIエージェント | チャット用エージェント（Strands Agents） | AgentCore Memory | AWS Emulator |

このアプリは、画面とCopilotKit Runtimeを、1つのAstroのサーバーで動かしています。そのため、フロントエンドのテストでも、本物のCopilotKit Runtimeを通し、その先のエージェントだけをモックにします。

## 使うモック

| モック | 役割 | 応答の書き方 |
| --- | --- | --- |
| AIMock（AGUIMock） | チャット用エージェントの代わりに、AG-UIのイベントを返す | [webapp/mock/aimock.json](../../webapp/mock/aimock.json)のフィクスチャ。1つのフィクスチャに、run1回分のイベントの流れを書く |
| AIMock（LLMock） | Amazon Bedrockの代わりに、モデルの応答を返す | [chat-agent/tests/fixtures/bedrock-llmock.json](../../chat-agent/tests/fixtures/bedrock-llmock.json) |
| AWS Emulator | AgentCore Memoryの代わりに、会話を保存して返す | 応答は書かない。テストの中でMemoryを作って使う |

フィクスチャは、登録した順に照合し、最初に一致した1つが使われます。

## テストの種類と動かし方

### 普段のテスト

手でモックを起動する必要はありません。

```bash
cd webapp
npm test
```

```bash
cd chat-agent
uv run --with pytest python -m pytest tests
```

- webappのテストでは、フィクスチャの検査（[tests/aimock-fixtures.test.ts](../../webapp/tests/aimock-fixtures.test.ts)）も行います。
- chat-agentのテストのうち、[tests/test_agent_invocations.py](../../chat-agent/tests/test_agent_invocations.py)は、エージェントを本番と同じ入口（`/invocations`）から動かします（AG-01〜AG-05）。テストの中でAIMock（LLMock）を起動するので、`webapp/`で`npm install`しておきます。入っていないときは飛ばします。

### 画面を操作して確かめる

AIMock（AGUIMock）とWebアプリを、別々のターミナルで起動します。

```bash
cd webapp
npm run mock
```

```bash
cd webapp
npm run dev:mock
```

画面から、[テストケース表](test-cases.md)の「送るメッセージ」を送ります。

### 結合テスト（AWS Emulator）

AWS EmulatorとAIMock（LLMock）を起動してから動かします。普段の`pytest`では飛ばし、環境変数`AWS_EMULATOR_MEMORY_TEST=1`のときだけ動きます。

- AWS Emulatorの準備：[aws-emulator.md](aws-emulator.md)
- テストの実行：[chat-agent/README.md](../../chat-agent/README.md)の「AWS Emulatorでの結合テスト」

## ここでは確かめられないこと

- AgentCore Runtimeを通したエージェントの呼び出し。AWS Emulatorは、コンテナのエージェントを呼び出せません。
- IAMの権限。AWS Emulatorは、IAMのポリシーをAWSと同じようには評価しません。
- AgentCore Memoryのサービスの中身（長期記憶の抽出や、検索の並び順）。
- RSSの取得、Jev、DynamoDBへの保存。

これらは、AWSにデプロイした環境で確かめます。

## 資料

| ファイル | 内容 |
| --- | --- |
| [test-cases.md](test-cases.md) | テストケースの一覧と、それぞれの現状 |
| [aws-emulator.md](aws-emulator.md) | AWS Emulatorのイメージの作り方、起動、SDKの接続先 |
