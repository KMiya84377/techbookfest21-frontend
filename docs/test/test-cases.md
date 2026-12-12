# ローカル開発のテストケース

作成日：2026-11-29

ローカル開発で、テストしたい層を本物にして、その接続先をモックするテストケースの一覧です。まだ実装していないケースも含めています。層ごとのモックと、テストの動かし方は、[テスト戦略](README.md)にあります。

## 前提

- フロントエンドとバックエンドのテストは、`webapp/mock/aimock.json`のフィクスチャを使います（`npm run mock`と`npm run dev:mock`）。
- 表の「フィクスチャ」の番号は、`webapp/mock/aimock.json`の`agui.fixtures`の0から始まる順番です（2026-11-29時点）。

## 現状の凡例

| 現状 | 意味 |
| --- | --- |
| 手動 | フィクスチャはあり、画面を操作して確かめる。自動テストはない |
| 単体 | `tests/`の単体テストで確かめている |
| 新規 | フィクスチャもテストもない |
| 通し | エージェントを`/invocations`から動かすテストがある。AIMock（LLMock）はテストの中で起動し、普段のテストで動く |
| 結合 | AWS EmulatorとAIMockを起動して動かす結合テストがある。普段のテストでは飛ばす |

## 1. フロントエンド

画面からメッセージを送り、AIMock（AGUIMock）が返したイベントを、画面が正しく表示するかを確かめます。

| ID | 機能 | 送るメッセージ（操作） | runの流れ | フィクスチャ | 確認観点 | 現状 |
| --- | --- | --- | --- | --- | --- | --- |
| FE-01 | チャット | 「こんにちは」 | テキストだけ（1回） | 13 | 回答がチャットに表示される | 手動 |
| FE-02 | チャット | 「学習におすすめ」を含む | テキストだけ（1回） | 14 | 回答がチャットに表示される | 手動 |
| FE-03 | F-02 表示中のニュースを踏まえた回答 | 「ニュースの要点」を含む | テキストだけ（1回） | 15 | 回答がチャットに表示される | 手動 |
| FE-04 | チャット | 「クエスト」を含む | テキストだけ（1回） | 22 | 回答がチャットに表示される。ほかのキーワードより後ろで一致する | 手動 |
| FE-05 | 絞り込み | 「絞り込み」を含む | フロントエンドのツール（2回） | 10 → 7 | `update_quest_filter`でボードが絞り込まれ、2回目のrunの回答が出る | 手動 |
| FE-06 | 絞り込みの解除 | 「条件を解除」を含む | フロントエンドのツール（2回） | 11 → 8 | 絞り込みが解除される | 手動 |
| FE-07 | 絞り込み（該当なし） | 「一致しない」を含む | フロントエンドのツール（2回） | 12 → 9 | 該当するクエストがないときの表示になる | 手動 |
| FE-08 | F-01 詳細に比較を追加 | 詳細を開いて「比較表」を含む | フロントエンドのツール（2回） | 19 → 2 | `update_quest_detail`で詳細に比較表が追加される | 手動 |
| FE-09 | F-01 詳細の更新 | 詳細を開いて「比較表を更新」を含む | フロントエンドのツール（2回） | 18 → 3 | 同じIDのセクションが更新され、過去の追記が残る | 手動 |
| FE-10 | F-01 1回のrunで2回追記 | 詳細を開いて「影響を整理」を含む | フロントエンドのツールを2回呼ぶ（2回） | 20 → 1 | 2つのセクションが追加される | 手動 |
| FE-11 | F-01 開いていないクエスト | 「別のクエストの比較」を含む | フロントエンドのツール（2回） | 21 → 5 | 開いていないクエストには追記しない | 手動 |
| FE-12 | F-03 クイズ（Human-in-the-loop） | 「理解度チェック」を含む | フロントエンドのツール（2回） | 17 → 6 | `show_quiz`でクイズが表示され、回答すると2回目のrunの回答が出る | 手動 |
| FE-13 | F-05 週間レポート | 「レポート」を含む | A2UIのツール（1回） | 16 | `render_a2ui`でレポートのカードとグラフが表示される | 手動 |
| FE-14 | F-04 ニュースの図解 | 「ニュースを図解」を含む | Open Generative UIのツール（1回） | 23 | `generateSandboxedUi`で図解が表示される | 手動 |
| FE-15 | 候補の表示 | 最初の回答のあと | 候補のツール（1回） | 0 | 固定の候補が表示される | 単体（`tests/chat-suggestions.test.ts`がフィクスチャの中身を確認） |
| FE-16 | エラーの表示 | 「エラーの表示を確認」を含む | `RUN_ERROR`で終わる（1回） | 24 | エラーが表示され、次の送信ができる | 手動 |
| FE-17 | 保存後のボードの再読み込み | ニュースの取得と保存を頼む | `STATE_SNAPSHOT`（`questBoard.refreshRequested`）を含む（1回） | なし | ボードが一覧を読み直す | 新規（下の補足） |
| FE-18 | エージェント側のツールの表示 | 「最新ニュースを取得」を含む | `fetch_news`の`TOOL_CALL_*` → `TOOL_CALL_RESULT` → テキスト（1回） | 25 | ツールの実行中と結果、続く回答が表示される | 手動 |

FE-17のフィクスチャは、まだ作っていません。`STATE_SNAPSHOT`は共有状態を丸ごと置き換えます。本物のエージェントは、受け取った状態に`refreshRequested`を足して返します（`chat-agent/chat/main.py`の`request_quest_board_refresh`）。一方で、フィクスチャはリクエストの状態を返せないので、`questBoard.refreshRequested`だけを返すと、画面の共有状態から`quests`や`userSettings`が消えます。`STATE_DELTA`で`refreshRequested`だけを変えるか、コードからAIMockを起動して状態を組み立てる方法を検討します。

## 2. バックエンド

CopilotKit Runtimeが、エージェントへ何を送るか（リクエスト側）と、返ったイベントを中継するかを確かめます。

| ID | 確認すること | runの流れ | フィクスチャ | 確認観点 | 現状 |
| --- | --- | --- | --- | --- | --- |
| BE-01 | 認証できないリクエスト | なし | なし | 401を返し、エージェントへ送らない | 単体（`tests/copilotkit-route.test.ts`） |
| BE-02 | ユーザーIDの受け渡し | テキストだけ | コードで登録 | `forwardedProps.userId`に、認証したユーザーIDが入る。画面が送った値は上書きされる。画面が送ったCookieは取り除かれる | 単体（`tests/local-agent-mock.test.ts`。エージェントへの接続部分だけ） |
| BE-03 | スレッドID | テキストだけ | 任意 | 同じ会話では同じ`threadId`が送られる | 新規 |
| BE-04 | 追加するツール | テキストだけ | 任意 | A2UIのツールなど、Runtimeが足すツールが`tools`に入る | 新規 |
| BE-05 | 中継 | テキストだけ、ツール | 13、10 | AIMockが返したイベントが、画面へ届く | 新規 |
| BE-06 | エラーの中継 | `RUN_ERROR`で終わる | なし | エラーのイベントが画面へ届く | 新規 |

リクエストの本文は、AIMockのリクエストの記録（`getRequests()`）には残りません（`@copilotkit/aimock` 1.48.1でも、AG-UIのリクエストを`body: null`で記録する）。そのため`tests/local-agent-mock.test.ts`は、コードからAIMockを起動し、`onPredicate`で受け取った入力を保存して確かめています。

このテストは、ローカルのエージェントへの接続（`createLocalAgent`）から先だけを見ています。`@ag-ui/client`の`HttpAgent`は代わりの処理に差し替えています。tsxから読み込むと、依存先の`fast-json-patch`の`index.ts`を読んで失敗するためです。CopilotKit Runtimeを通した確認（BE-03〜BE-06）は、まだありません。

## 3. AIエージェント：Amazon Bedrockをモックする

チャット用エージェントを本物で動かし、Bedrockの応答をAIMock（LLMock）で固定します。エージェントの`/invocations`へAG-UIのリクエストを送り、返るイベントを確かめます（`chat-agent/tests/test_agent_invocations.py`。応答は`chat-agent/tests/fixtures/agent-llmock.json`）。

| ID | 確認すること | LLMockに返させる応答 | 確認観点 | 現状 |
| --- | --- | --- | --- | --- |
| AG-01 | テキストの回答 | テキスト | `TEXT_MESSAGE_*`のイベントで回答が返り、`RUN_FINISHED`で終わる | 通し |
| AG-02 | ニュースの取得と保存 | `fetch_news`を呼ぶ → `save_quests`を呼ぶ → テキスト | ツールが順に実行され、保存のあとの`STATE_SNAPSHOT`で`questBoard.refreshRequested`を知らせる。元の状態は残る | 通し |
| AG-03 | フロントエンドのツール | `update_quest_detail`を呼ぶ | `TOOL_CALL_*`を返し、`TOOL_CALL_RESULT`なしでrunが終わる（エージェントでは実行しない） | 通し |
| AG-04 | 週間レポート | `get_weekly_stats`を呼ぶ → テキスト | ツールが記録から数えた値が`TOOL_CALL_RESULT`で返る。読む記録は、`forwardedProps.userId`のユーザーのもの | 通し（A2UIのツールを呼ぶところは未確認。下の補足） |
| AG-05 | モデルのエラー | エラー（400） | `RUN_ERROR`で終わる | 通し |

- モデルは、Converse（`streaming=False`）で呼びます。本番のConverseStreamの経路は、確かめられていません。AIMock（LLMock）1.48.1のConverseStreamが、テキストの応答をbotocoreが受け付けない形で返すためです。
- RSSの取得（`urllib.request.urlopen`）と、DynamoDBのテーブルは、`patch`で差し替えます。
- 記憶（`MEMORY_ID`）とJevは使いません。JevのAPIキーが環境変数にあるときは、テストを飛ばします。
- 2回目以降のモデルの呼び出しは、`toolCallId`（最後のメッセージが、そのIDのツールの結果）で照合します。

AG-04で、集計のあとにA2UIのツールを呼ぶところは、テストに入れていません。A2UIのツールは、エージェントの外からリクエストの`tools`で渡るツールです（BE-04）。このテストでは、まだ渡していません。

## 4. AIエージェント：AgentCore Memoryをモックする

チャット用エージェントの`MEMORY_ID`を、AWS Emulator上に作ったMemoryにします。モデルはAIMock（LLMock）に向けます。実行の手順は`chat-agent/README.md`の「AWS Emulatorでの結合テスト」に、AWS Emulatorの起動の手順は[aws-emulator.md](aws-emulator.md)にあります。

| ID | 確認すること | 確認観点 | 現状 |
| --- | --- | --- | --- |
| AM-01 | 会話の保存 | 1回目の会話のあと、`ListEvents`でユーザーの発言とモデルの回答が読める | 結合（`chat-agent/tests/test_memory_emulator.py`） |
| AM-02 | 会話の続き | 同じスレッドで作り直したエージェントに、前の会話が読み込まれる | 結合（同上） |
| AM-03 | ユーザーごとの分離 | 別のユーザーには、同じスレッドIDでも会話が混ざらない | 結合（同上） |
| AM-04 | ユーザーIDがない場合 | 記憶を使わない | 単体（`chat-agent/tests/test_session_manager.py`） |

## 範囲外

- RSSの取得（AWS What's Newへの通信）
- Jev（表示先の推奨）
- DynamoDBへの保存（ローカルではBlocksのローカル保存を使う）
- 結合と実環境での確認

## 要確認

- FE-13とFE-14：`render_a2ui`と`generateSandboxedUi`のあとに、CopilotKitが2回目のrunを送るか。送る場合、最後のユーザーのメッセージが同じなので、1回目のフィクスチャがまた一致する。
- `events`で書いたフィクスチャの`threadId`と`runId`は、書いた値（`mock-thread`など）がそのまま返り、リクエストの値とは一致しない。CopilotKitがこの不一致を気にするか。
- フィクスチャは手で書いたもの。`ag-ui-strands` 1.0.4が実際に出す流れと一致しているか。

## フィクスチャの検査

`tests/aimock-fixtures.test.ts`で、次のことを確かめています。

- `message`で一致させるフィクスチャが、前のフィクスチャに隠れず、自分のキーワードで選ばれる（AIMockの`findAGUIFixture`を使う）
- `toolCallId`で一致させるフィクスチャが、同じメッセージが残る2回目のrunで選ばれる
- フロントエンドのツール（`update_quest_filter`、`update_quest_detail`、`show_quiz`）を呼ぶrunには、2回目のrun用のフィクスチャがある
- `toolCallId`のフィクスチャは`events`で書く（`text`との組み合わせは、AIMockが読み込み時に警告する）
- `events`のrunは`RUN_STARTED`で始まり、`RUN_FINISHED`か`RUN_ERROR`で終わる
