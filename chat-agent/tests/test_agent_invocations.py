"""エージェントを、本番と同じ入口(/invocations)から動かすテスト(AG-01〜AG-05)

- モデル(Bedrock)は、テストの中で起動する AIMock(LLMock)に向ける。応答は tests/fixtures/agent-llmock.json
- RSS の取得と DynamoDB は、patch で差し替える
- 記憶(AgentCore Memory)と Jev は使わない

webapp/ に @copilotkit/aimock が入っていない(npm install していない)ときは、飛ばす。
"""

import io
import json
import os
import shutil
import socket
import subprocess
import time
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from strands.models import BedrockModel

from chat import main

ROOT = Path(__file__).resolve().parents[2]
WEBAPP = ROOT / "webapp"
FIXTURE = Path(__file__).parent / "fixtures" / "agent-llmock.json"
AIMOCK_INSTALLED = (WEBAPP / "node_modules" / "@copilotkit" / "aimock").is_dir()

NOW = format_datetime(datetime.now(timezone.utc))
FEED = f"""<?xml version="1.0"?>
<rss><channel>
<item><guid>news-a-guid-0000</guid><title>New feature</title><description>text</description>
<link>https://aws.amazon.com/new/</link><pubDate>{NOW}</pubDate></item>
</channel></rss>""".encode()

UPDATE_QUEST_DETAIL = {
    "name": "update_quest_detail",
    "description": "ニュースの詳細画面に、セクションを追加する",
    "parameters": {
        "type": "object",
        "properties": {"questId": {"type": "string"}, "section": {"type": "object"}},
        "required": ["questId", "section"],
    },
}


def _free_port() -> int:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _wait_for_port(port: int, timeout: float = 30.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        with socket.socket() as sock:
            if sock.connect_ex(("127.0.0.1", port)) == 0:
                return
        time.sleep(0.2)
    raise RuntimeError(f"AIMock(LLMock)が、ポート {port} で起動しませんでした")


@unittest.skipUnless(AIMOCK_INSTALLED and shutil.which("npx"), "webapp/ に @copilotkit/aimock がない")
class AgentInvocationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        if main.jev_client is not None:
            raise unittest.SkipTest("Jev の API キーが設定されている(このテストは Jev を使わない)")

        port = _free_port()
        cls.llmock = subprocess.Popen(
            ["npx", "llmock", "-p", str(port), "-f", str(FIXTURE)],
            cwd=WEBAPP,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        cls.addClassCleanup(cls._stop_llmock)
        _wait_for_port(port)

        # boto3 は、クライアントを作るときに環境変数を読む。AWS_PROFILE は空でもエラーになるので外す
        env = {
            "AWS_ENDPOINT_URL_BEDROCK_RUNTIME": f"http://127.0.0.1:{port}",
            "AWS_ACCESS_KEY_ID": "test",
            "AWS_SECRET_ACCESS_KEY": "test",
            "AWS_EC2_METADATA_DISABLED": "true",
        }
        env_patch = patch.dict(os.environ, env)
        env_patch.start()
        cls.addClassCleanup(env_patch.stop)
        os.environ.pop("AWS_PROFILE", None)
        os.environ.pop("BLOCKS_WEB_URL", None)

        # AIMock(LLMock)1.48.1 の ConverseStream は、テキストの応答を botocore が受け付けない形で返す。
        # そのため、テストでは Converse(streaming=False)で呼ぶ。
        # ag-ui-strands は、スレッドごとのエージェントに、StrandsAgent が持つモデルを使う
        assert hasattr(main.agui_agent, "_model"), "ag-ui-strands のモデルの持ち方が変わった"
        model_patch = patch.object(
            main.agui_agent,
            "_model",
            BedrockModel(model_id="mock-model", region_name="us-east-1", streaming=False),
        )
        model_patch.start()
        cls.addClassCleanup(model_patch.stop)

        memory_patch = patch.object(main, "MEMORY_ID", None)
        memory_patch.start()
        cls.addClassCleanup(memory_patch.stop)

        cls.client = TestClient(main.app)

    @classmethod
    def _stop_llmock(cls):
        cls.llmock.terminate()
        try:
            cls.llmock.wait(timeout=10)
        except subprocess.TimeoutExpired:
            cls.llmock.kill()

    def run_agent(self, text: str, *, state=None, tools=None) -> list[dict]:
        """Web アプリと同じ形の AG-UI のリクエストを送り、返ったイベントを読む"""
        body = {
            "threadId": f"thread-{uuid.uuid4()}",
            "runId": f"run-{uuid.uuid4()}",
            "state": state or {},
            "messages": [{"id": f"msg-{uuid.uuid4()}", "role": "user", "content": text}],
            "tools": tools or [],
            "context": [],
            "forwardedProps": {"userId": "user-a"},
        }
        response = self.client.post(
            "/invocations", json=body, headers={"Accept": "text/event-stream"}
        )
        self.assertEqual(response.status_code, 200, response.text)
        return [
            json.loads(line[len("data:"):])
            for line in response.text.splitlines()
            if line.startswith("data:")
        ]

    @staticmethod
    def types(events: list[dict]) -> list[str]:
        return [event["type"] for event in events]

    @staticmethod
    def text_of(events: list[dict]) -> str:
        return "".join(e["delta"] for e in events if e["type"] == "TEXT_MESSAGE_CONTENT")

    @staticmethod
    def tool_names(events: list[dict]) -> list[str]:
        return [e["toolCallName"] for e in events if e["type"] == "TOOL_CALL_START"]

    def test_ag01_text_answer(self):
        events = self.run_agent("こんにちは")

        self.assertEqual(self.types(events)[0], "RUN_STARTED")
        self.assertEqual(self.types(events)[-1], "RUN_FINISHED")
        self.assertEqual(self.text_of(events), "こんにちは。モックのモデルの回答です。")
        self.assertEqual(self.tool_names(events), [])

    def test_ag02_fetch_and_save_news(self):
        with (
            patch("urllib.request.urlopen", return_value=io.BytesIO(FEED)),
            patch("chat.quest_storage._news_table") as news_table,
            patch("chat.quest_storage.user_quest_table") as user_table,
        ):
            events = self.run_agent(
                "ニュースを取得して保存して", state={"questBoard": {"quests": []}}
            )

        # ツールが、取得 → 保存の順に呼ばれ、実行される
        self.assertEqual(self.tool_names(events), ["fetch_news", "save_quests"])
        results = [e for e in events if e["type"] == "TOOL_CALL_RESULT"]
        self.assertEqual([r["toolCallId"] for r in results], ["call-fetch", "call-save"])
        self.assertIn("news-a-guid", results[0]["content"])

        # 保存は、差し替えたテーブルに書かれる
        news_item = news_table.return_value.put_item.call_args.kwargs["Item"]
        self.assertEqual(news_item["newsId"], "news-a")
        user_item = user_table.return_value.put_item.call_args.kwargs["Item"]
        self.assertEqual(user_item["userId"], "user-a")

        # 保存のあと、画面にボードの読み直しを知らせる(元の状態は残す)
        snapshots = [e["snapshot"] for e in events if e["type"] == "STATE_SNAPSHOT"]
        board = next(
            (s["questBoard"] for s in snapshots if s.get("questBoard", {}).get("refreshRequested")),
            None,
        )
        self.assertIsNotNone(board, f"refreshRequested がない: {snapshots}")
        self.assertEqual(board["quests"], [])

        self.assertEqual(self.text_of(events), "1件のクエストを保存しました。")
        self.assertEqual(self.types(events)[-1], "RUN_FINISHED")

    def test_ag03_frontend_tool_is_not_run_by_agent(self):
        events = self.run_agent("詳細に比較表を追加して", tools=[UPDATE_QUEST_DETAIL])

        self.assertEqual(self.tool_names(events), ["update_quest_detail"])
        args = "".join(e["delta"] for e in events if e["type"] == "TOOL_CALL_ARGS")
        self.assertEqual(json.loads(args)["questId"], "news-a")
        # フロントエンドのツールは、エージェントでは実行しない。結果を待たずに run が終わる
        self.assertNotIn("TOOL_CALL_RESULT", self.types(events))
        self.assertEqual(self.types(events)[-1], "RUN_FINISHED")

    def test_ag04_weekly_stats_are_counted_by_the_tool(self):
        answered_at = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
        records = [
            {
                "newsId": "news-a",
                "status": "cleared",
                "learnedAt": answered_at,
                "quizAnswers": [
                    {"answeredAt": answered_at, "correct": True},
                    {"answeredAt": answered_at, "correct": False},
                ],
            }
        ]
        with patch("chat.weekly_stats.user_quest_table") as table:
            table.return_value.query.return_value = {"Items": records}
            events = self.run_agent("今週の学習を振り返りたい")

        self.assertEqual(self.tool_names(events), ["get_weekly_stats"])
        result = next(e for e in events if e["type"] == "TOOL_CALL_RESULT")
        stats = json.loads(result["content"])
        self.assertEqual(stats["quiz_answers"], 2)
        # ユーザーは、Web アプリのサーバーが入れた forwardedProps.userId
        self.assertEqual(
            table.return_value.query.call_args.kwargs["KeyConditionExpression"].get_expression()["values"][1],
            "user-a",
        )
        self.assertEqual(self.text_of(events), "今週は2問に回答しました。")

    def test_ag05_model_error_ends_with_run_error(self):
        events = self.run_agent("モデルのエラーを確認")

        self.assertEqual(self.types(events)[0], "RUN_STARTED")
        self.assertEqual(self.types(events)[-1], "RUN_ERROR")
        self.assertNotIn("RUN_FINISHED", self.types(events))


if __name__ == "__main__":
    unittest.main()
