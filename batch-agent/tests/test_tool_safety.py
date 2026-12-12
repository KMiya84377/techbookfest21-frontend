import io
import json
import unittest
from contextlib import redirect_stdout
from unittest.mock import call, patch

from botocore.exceptions import ClientError

from batch.tools import SaveResult, find_saved_ids, save_quests
from fixtures import make_quest


class ToolSafetyTests(unittest.TestCase):
    def test_checks_exact_news_ids_in_the_base_table(self):
        with patch("batch.tools._news_table") as table:
            table.return_value.get_item.side_effect = [{"Item": {"newsId": "saved"}}, {}]
            self.assertEqual(find_saved_ids(["saved", "new"]), {"saved"})

        self.assertEqual(
            table.return_value.get_item.call_args_list,
            [
                call(Key={"newsId": news_id}, ConsistentRead=True, ProjectionExpression="newsId")
                for news_id in ("saved", "new")
            ],
        )

    def test_empty_feed_does_not_hit_dynamodb(self):
        with patch("batch.tools._news_table") as table:
            self.assertEqual(find_saved_ids([]), set())
        table.assert_not_called()

    def test_save_skips_concurrent_insert_and_continues_after_an_error(self):
        out = io.StringIO()
        duplicate = ClientError({"Error": {"Code": "ConditionalCheckFailedException"}}, "PutItem")
        error = ClientError({"Error": {"Code": "AccessDenied", "Message": "table secret-name"}}, "PutItem")
        with patch("batch.tools._news_table") as table, redirect_stdout(out):
            table.return_value.put_item.side_effect = [duplicate, error, {}]
            result = save_quests([make_quest(news_id) for news_id in ("duplicate", "failed", "new")])

        self.assertEqual(result, SaveResult(saved=["new"], skipped_existing=["duplicate"], failed=["failed"]))
        writes = [request.kwargs for request in table.return_value.put_item.call_args_list]
        self.assertEqual([write["Item"]["newsId"] for write in writes], ["duplicate", "failed", "new"])
        self.assertTrue(all(write["ConditionExpression"] == "attribute_not_exists(newsId)" for write in writes))
        self.assertIn("table secret-name", json.loads(out.getvalue())["err"])
        self.assertNotIn("secret-name", repr(result))


if __name__ == "__main__":
    unittest.main()
