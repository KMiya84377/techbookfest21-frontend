# AWS Emulatorの使い方

ローカル開発で、AWSのサービスを[AWS Emulator](https://docs.aws.amazon.com/emulator/latest/userguide/what-is-service.html)で模擬する手順です。AWSアカウントは不要で、追加料金もかかりません。

このリポジトリのテスト全体の方針は、[テスト戦略](README.md)にあります。ここでは、チャット用エージェントの記憶（AgentCore Memory）を確かめる結合テストで使います（[chat-agent/tests/test_memory_emulator.py](../../chat-agent/tests/test_memory_emulator.py)）。

## このリポジトリで使えるもの

| 機能 | 使っている場所 | AWS Emulator |
| --- | --- | --- |
| AgentCore Memory（会話の保存と読み込み、長期記憶の検索） | chat-agent | 使える。結合テストあり |
| AgentCore Memory（会話の履歴の一覧） | webapp（`src/pages/api/_server/agent/chatHistory.ts`） | 使えるはず（テストはない） |
| AgentCore Runtime（エージェントの呼び出し） | webapp、batch-agentのスケジューラー | 使えない。コンテナのエージェントは呼び出せない（`RuntimeClientError`） |
| Amazon Bedrock（モデルの呼び出し） | chat-agent、batch-agent | 使わない。応答が固定の通知文なので、AIMock（LLMock）を使う |

## イメージを作る（macOS）

macOS向けの公開済みのイメージはないので、公式の[Getting started with Docker](https://docs.aws.amazon.com/emulator/latest/userguide/getting-started-docker.html)の手順で作ります。空のフォルダに、次の`Dockerfile`を作ります。

```dockerfile
FROM public.ecr.aws/amazonlinux/amazonlinux:2023-minimal
ADD https://downloads.aws.com/aws-emulator/packages/aws-emulator/LTS/latest/aws-emulator-aarch64.rpm /tmp/aws-emulator.rpm
RUN rpm -i /tmp/aws-emulator.rpm && rm /tmp/aws-emulator.rpm \
    && mkdir -p /home/emulator && chown 1000 /home/emulator
USER 1000
ENV HOME=/home/emulator EMULATOR_BIND_ADDRESS=0.0.0.0
ENTRYPOINT ["aws-emulator"]
```

Apple silicon向けのパッケージ（`aarch64`）です。Intelのマシンでは`aws-emulator-x86_64.rpm`にします。

```bash
docker build -t aws-emulator .
```

ベースイメージ（約36MB）と、AWS Emulatorのパッケージ（約204MB）をダウンロードします。できたイメージは約2.1GBです（2026-11-29時点）。

## 起動する

```bash
mkdir -p ~/.aws/emulator
docker run --rm --memory=2g --memory-swap=2g -p 127.0.0.1:9297:9297 \
  -e HOME="$HOME" -v "$HOME/.aws/emulator:$HOME/.aws/emulator" \
  aws-emulator -p 9297
```

- ポートは`127.0.0.1`にだけ公開します。アドレスを省くと、ネットワーク全体に公開されます。
- 起動すると、アクセスキーと証明書を`~/.aws/emulator/9297/`に書き出します。共有した`~/.aws/emulator`から、手元のSDKがこれを読みます。
- 作ったリソースはメモリに保持されます。止めると消え、`~/.aws/emulator/9297/`のファイルも削除されます。
- 使用状況とエラーのテレメトリーを、既定で送ります。止めるときは、`docker run`に`-e EMULATOR_TELEMETRY=off`を足します。

止めるときは、起動したターミナルでCtrl+Cを押します。

## SDKの接続先を向ける

別のターミナルで、次の環境変数を設定します（[公式の手順](https://docs.aws.amazon.com/emulator/latest/userguide/point-sdk-to-emulator.html)）。

```bash
E=~/.aws/emulator/9297
export AWS_ENDPOINT_URL=https://127.0.0.1:9297
export AWS_SHARED_CREDENTIALS_FILE=$E/emulator_credentials
export AWS_CONFIG_FILE=$E/config
export AWS_CA_BUNDLE=$E/ca.pem
export AWS_EC2_METADATA_DISABLED=true
export AWS_DISABLE_HOST_PREFIX_INJECTION=true
```

- リージョンは、AWS Emulatorが書き出す`config`の値（`us-east-1`）になります。
- `AWS_PROFILE`は設定しないでください。空の値でも、プロファイルが見つからないエラーになります。
- `AWS_ENDPOINT_URL`は、AWSのすべてのサービスをAWS Emulatorへ向けます。Bedrockだけを別の場所（AIMock（LLMock））へ向けるときは、`AWS_ENDPOINT_URL_BEDROCK_RUNTIME`を足します。サービスごとの指定の方が優先されます。

## 動いているか確かめる

起動時の表示に、ヘルスチェックのURL（`https://127.0.0.1:9297/__admin/health`）が出ます。Memoryを作って、イベントを読み書きできれば準備は完了です。

```bash
cd chat-agent
uv run python - <<'EOF'
import boto3, time
from datetime import datetime, timezone

control = boto3.client("bedrock-agentcore-control")
memory_id = control.create_memory(name="questboard_check", eventExpiryDuration=7)["memory"]["id"]
while control.get_memory(memoryId=memory_id)["memory"]["status"] != "ACTIVE":
    time.sleep(1)

data = boto3.client("bedrock-agentcore")
data.create_event(
    memoryId=memory_id, actorId="user-a", sessionId="thread-1",
    eventTimestamp=datetime.now(timezone.utc),
    payload=[{"conversational": {"content": {"text": "こんにちは"}, "role": "USER"}}],
)
print(len(data.list_events(memoryId=memory_id, actorId="user-a", sessionId="thread-1")["events"]))
EOF
```

`1`と表示されれば、Memoryの作成と、イベントの書き込みと読み込みができています。

## 記憶の結合テストを動かす

チャット用エージェントの記憶の結合テストは、AWS EmulatorとAIMock（LLMock）の両方を使います。手順は[chat-agent/README.md](../../chat-agent/README.md)の「AWS Emulatorでの結合テスト」にあります。

## 注意

- IAMのポリシーは、AWSと同じようには評価されません。権限の確認には使えません（[公式：Limitations](https://docs.aws.amazon.com/emulator/latest/userguide/what-is-service.html)）。
- AWS Emulatorでテストが通っても、AWSで同じ結果になるとは限りません。AWSとどれだけ同じように動くか（忠実度）は、サービスごとのスコアとして、リリースごとに公開されています（[公式：Fidelity](https://docs.aws.amazon.com/emulator/latest/userguide/fidelity.html)）。v1.0.818では、AgentCoreのデータプレーンの通過率は32%でした。
- 長期記憶の抽出や、検索の並び順のような、Memoryのサービスの中身は、AWSと同じには動きません。確かめられるのは、アプリが記憶をどう設定し、どう使うかです。
