import io
import json
import os
import unittest
from contextlib import redirect_stdout
from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException

from batch.main import BatchRequest, GeneratedQuests, generate_quests, group_news, invoke
from batch.tools import SaveResult
from fixtures import make_article, make_quest

with patch.dict(os.environ, {"RUNTIME_ARN": "arn:aws:bedrock-agentcore:ap-northeast-1:000000000000:runtime/test"}):
    from scheduler import handler as scheduler_handler


def model_result(*ids: str, stop_reason: str = "tool_use") -> SimpleNamespace:
    return SimpleNamespace(
        stop_reason=stop_reason,
        structured_output=GeneratedQuests(quests=[make_quest(news_id) for news_id in ids]),
    )


class BatchRunTests(unittest.IsolatedAsyncioTestCase):
    async def test_reads_structured_output_from_the_strands_event_loop(self):
        async def model_stream(_model, _messages, tool_specs, _system_prompt, **_kwargs):
            self.assertEqual(len(tool_specs), 1)
            yield {"messageStart": {"role": "assistant"}}
            yield {"contentBlockStart": {"contentBlockIndex": 0, "start": {
                "toolUse": {"toolUseId": "structured-output", "name": tool_specs[0]["name"]},
            }}}
            yield {"contentBlockDelta": {"contentBlockIndex": 0, "delta": {
                "toolUse": {"input": json.dumps({"quests": [make_quest("news").model_dump()]})},
            }}}
            yield {"contentBlockStop": {"contentBlockIndex": 0}}
            yield {"messageStop": {"stopReason": "tool_use"}}

        with patch("boto3.Session"), patch("batch.main.BedrockModel.stream", new=model_stream):
            quests = await generate_quests([make_article("news")])

        self.assertEqual([quest.id for quest in quests], ["news"])

    async def test_sends_only_new_articles_and_saves_trusted_metadata(self):
        article = make_article("new", "あ" * 1000 + "本文の末尾")
        fetched = [make_article("existing"), article, make_article("new", "重複")]
        with (
            patch("batch.main.fetch_news", return_value=fetched) as fetch,
            patch("batch.main.find_saved_ids", return_value={"existing"}) as lookup,
            patch("batch.main.create_agent") as agent,
            patch("batch.main.save_quests", return_value=SaveResult(saved=["new"])) as save,
        ):
            model = agent.return_value.invoke_async = AsyncMock(return_value=model_result("new"))
            result = await invoke(BatchRequest())

        fetch.assert_called_once_with(3)
        lookup.assert_called_once_with(["existing", "new"])
        self.assertEqual(json.loads(model.await_args.args[0]), [article])
        self.assertIs(model.await_args.kwargs["structured_output_model"], GeneratedQuests)
        saved = save.call_args.args[0][0]
        self.assertEqual(saved.source_url, article["link"])
        self.assertEqual(saved.published_at, article["published_at"])
        self.assertEqual(saved.source_label, "AWS What's New")
        self.assertEqual(result, {
            "ok": True, "fetched": 2, "saved": 1, "skipped_existing": 1, "failed": 0, "failed_ids": [],
        })

    async def test_does_not_invoke_model_when_all_articles_are_saved(self):
        with (
            patch("batch.main.fetch_news", return_value=[make_article("saved")]),
            patch("batch.main.find_saved_ids", return_value={"saved"}),
            patch("batch.main.create_agent") as agent,
            patch("batch.main.save_quests") as save,
        ):
            result = await invoke(BatchRequest(days=1))

        agent.assert_not_called()
        save.assert_not_called()
        self.assertEqual(result["skipped_existing"], 1)
        self.assertIs(result["ok"], True)

    async def test_token_limit_fails_the_group_and_does_not_stop_later_groups(self):
        with (
            patch("batch.main.MAX_ARTICLES_PER_REQUEST", 1),
            patch("batch.main.fetch_news", return_value=[make_article("limited"), make_article("good")]),
            patch("batch.main.find_saved_ids", return_value=set()),
            patch("batch.main.create_agent") as agent,
            patch("batch.main.save_quests", return_value=SaveResult(saved=["good"])) as save,
        ):
            agent.return_value.invoke_async = AsyncMock(side_effect=[
                model_result("limited", stop_reason="max_tokens"), model_result("good"),
            ])
            result = await invoke(BatchRequest())

        save.assert_called_once()
        self.assertEqual([quest.id for quest in save.call_args.args[0]], ["good"])
        self.assertEqual(result["failed_ids"], ["limited"])
        self.assertEqual(result["saved"], 1)
        self.assertIs(result["ok"], False)

    async def test_partial_save_is_reported_as_failure(self):
        with (
            patch("batch.main.fetch_news", return_value=[make_article("saved"), make_article("failed")]),
            patch("batch.main.find_saved_ids", return_value=set()),
            patch("batch.main.create_agent") as agent,
            patch("batch.main.save_quests", return_value=SaveResult(saved=["saved"], failed=["failed"])),
        ):
            agent.return_value.invoke_async = AsyncMock(return_value=model_result("saved", "failed"))
            result = await invoke(BatchRequest())

        self.assertEqual(result, {
            "ok": False, "fetched": 2, "saved": 1, "skipped_existing": 0, "failed": 1, "failed_ids": ["failed"],
        })

    async def test_rejects_missing_duplicate_and_unknown_generated_ids(self):
        for ids in (("a",), ("a", "a"), ("a", "unknown")):
            with self.subTest(ids=ids), patch("batch.main.create_agent") as agent:
                agent.return_value.invoke_async = AsyncMock(return_value=model_result(*ids))
                with self.assertRaisesRegex(ValueError, "入力にないID・重複・不足"):
                    await generate_quests([make_article("a"), make_article("b")])

    async def test_deduplication_failure_is_an_http_failure(self):
        with (
            patch("batch.main.fetch_news", return_value=[make_article("news")]),
            patch("batch.main.find_saved_ids", side_effect=RuntimeError("DB is unavailable")),
            patch("batch.main.create_agent") as agent,
        ):
            with self.assertRaises(HTTPException) as error:
                await invoke(BatchRequest())

        agent.assert_not_called()
        self.assertEqual(error.exception.status_code, 500)


class InputLimitTests(unittest.TestCase):
    def test_groups_by_article_count(self):
        articles = [make_article(str(index)) for index in range(11)]
        groups, oversized = group_news(articles)
        self.assertEqual([len(group) for group in groups], [5, 5, 1])
        self.assertEqual(oversized, [])

    def test_groups_by_utf8_json_size_and_reports_oversized_articles(self):
        first = make_article("a", "あ" * 40)
        second = make_article("b", "い" * 40)
        oversized_article = make_article("too-large", "う" * 200)
        limit = len(json.dumps([first], ensure_ascii=False).encode("utf-8"))

        with patch("batch.main.MAX_NEWS_INPUT_BYTES", limit):
            groups, oversized = group_news([first, oversized_article, second])

        self.assertEqual(groups, [[first], [second]])
        self.assertEqual(oversized, ["too-large"])


class SchedulerTests(unittest.TestCase):
    def test_default_and_manual_days(self):
        for payload, days in (({}, None), ({"days": 5}, 5)):
            with (
                self.subTest(payload=payload),
                patch.object(scheduler_handler, "run_agent", return_value={"ok": True}) as run,
                redirect_stdout(io.StringIO()),
            ):
                self.assertEqual(scheduler_handler.handler(payload, None), {"runs": 1})
                run.assert_called_once_with(days)

    def test_partial_save_marks_the_scheduled_run_as_failed(self):
        with (
            patch.object(scheduler_handler, "run_agent", return_value={"ok": False, "failed": 1}),
            redirect_stdout(io.StringIO()) as output,
        ):
            with self.assertRaisesRegex(RuntimeError, "共通ニュースの更新に失敗"):
                scheduler_handler.handler({}, None)

        self.assertEqual(json.loads(output.getvalue())["failed"], 1)
