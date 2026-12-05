"""AgentCore Memoryを、AWS Emulatorで確かめる結合テスト(AM-01〜AM-03)

普段の pytest では飛ばす。AWS Emulator と AIMock(LLMock)を起動し、
環境変数を設定したときだけ動かす(手順は README の「AWS Emulatorでの結合テスト」)。

- Memory(AgentCore)は AWS Emulator、モデル(Bedrock)は AIMock(LLMock)に向ける
- エージェントの会話の記憶は、アプリの session_manager_provider が作るものを使う
"""

import asyncio
import json
import os
import time
import unittest
import uuid
from types import SimpleNamespace
from unittest.mock import patch

RUN = os.environ.get("AWS_EMULATOR_MEMORY_TEST") == "1"


def request(user_id: str, thread_id: str):
    """AG-UIのリクエストのうち、記憶の設定に使う項目だけを持つ入力"""
    return SimpleNamespace(forwarded_props={"userId": user_id}, thread_id=thread_id)


def ask(agent, text: str):
    # 記憶を非同期で保存する設定(async_mode=True)では、エージェントを非同期で呼ぶ(アプリも非同期で呼ぶ)
    return asyncio.run(agent.invoke_async(text))


def conversation_texts(events: list[dict]) -> list[str]:
    """会話のイベントから、メッセージの文を取り出す(文はJSONの文字列として保存される)"""
    texts = []
    for event in events:
        for payload in event["payload"]:
            conversational = payload.get("conversational")
            if not conversational:
                continue
            message = json.loads(conversational["content"]["text"])["message"]
            texts.extend(block["text"] for block in message["content"] if "text" in block)
    return texts


@unittest.skipUnless(RUN, "AWS_EMULATOR_MEMORY_TEST=1 のときだけ動かす")
class MemoryOnEmulatorTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        import boto3

        cls.session = boto3.Session()
        cls.region = cls.session.region_name
        control = cls.session.client("bedrock-agentcore-control")
        memory = control.create_memory(
            name=f"questboard_test_{uuid.uuid4().hex[:8]}", eventExpiryDuration=7
        )["memory"]
        cls.memory_id = memory["id"]
        for _ in range(30):
            if control.get_memory(memoryId=cls.memory_id)["memory"]["status"] == "ACTIVE":
                break
            time.sleep(1)
        else:
            raise AssertionError("Memory が ACTIVE にならない")
        cls.data = cls.session.client("bedrock-agentcore")

    def agent_for(self, user_id: str, thread_id: str):
        """アプリと同じ記憶の設定で、モデルをAIMock(LLMock)にしたエージェントを作る"""
        from strands import Agent
        from strands.models import BedrockModel

        from chat import main

        with patch.object(main, "MEMORY_ID", self.memory_id), patch.object(
            main, "REGION", self.region
        ):
            session_manager = main.session_manager_provider(request(user_id, thread_id))
        self.assertIsNotNone(session_manager)
        # AIMock(LLMock)のConverseStreamは、テキストの応答をbotocoreが受け付けない形で返すため、Converseで呼ぶ
        model = BedrockModel(model_id=main.MODEL_ID, region_name=self.region, streaming=False)
        return Agent(model=model, session_manager=session_manager, callback_handler=None)

    def events(self, user_id: str, thread_id: str) -> list[dict]:
        return self.data.list_events(
            memoryId=self.memory_id, actorId=user_id, sessionId=thread_id
        )["events"]

    def wait_for_events(self, user_id: str, thread_id: str, count: int) -> list[dict]:
        # 記憶は非同期で保存する設定(async_mode=True)なので、保存されるまで待つ
        for _ in range(30):
            found = self.events(user_id, thread_id)
            if len(found) >= count:
                return found
            time.sleep(0.5)
        return self.events(user_id, thread_id)

    def test_am01_saves_the_conversation(self):
        """AM-01: 会話のあと、ユーザーとスレッドの組で、会話のイベントが読める"""
        thread_id = f"thread-{uuid.uuid4().hex[:8]}"
        ask(self.agent_for("user-a", thread_id), "こんにちは")

        texts = conversation_texts(self.wait_for_events("user-a", thread_id, 2))
        self.assertIn("こんにちは", texts)
        self.assertIn("こんにちは。モックのモデルの回答です。", texts)

    def test_am02_restores_the_conversation_in_the_same_thread(self):
        """AM-02: 同じスレッドの2回目では、前の会話が読み込まれる"""
        thread_id = f"thread-{uuid.uuid4().hex[:8]}"
        ask(self.agent_for("user-a", thread_id), "こんにちは")
        self.wait_for_events("user-a", thread_id, 2)

        second = self.agent_for("user-a", thread_id)
        restored = str(second.messages)
        self.assertIn("こんにちは", restored)
        self.assertIn("モックのモデルの回答です", restored)

    def test_am03_keeps_users_apart(self):
        """AM-03: 別のユーザーには、同じスレッドIDでも会話が混ざらない"""
        thread_id = f"thread-{uuid.uuid4().hex[:8]}"
        ask(self.agent_for("user-a", thread_id), "こんにちは")
        self.wait_for_events("user-a", thread_id, 2)

        self.assertEqual(self.events("user-b", thread_id), [])
        other = self.agent_for("user-b", thread_id)
        self.assertNotIn("こんにちは", str(other.messages))


if __name__ == "__main__":
    unittest.main()
