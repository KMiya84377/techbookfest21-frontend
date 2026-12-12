import io
import unittest
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime
from unittest.mock import patch

from batch.tools import fetch_news

NOW = format_datetime(datetime.now(timezone.utc))
FEED = f"""<?xml version="1.0"?>
<rss><channel>
<item><guid>aaaaaaaaaaaaaaaa</guid><title>New</title><description>text</description>
<pubDate>{NOW}</pubDate></item>
<item><guid>bbbbbbbbbbbbbbbb</guid><title>No date</title><description>text</description></item>
<item><guid>cccccccccccccccc</guid><title>Broken date</title><description>text</description>
<pubDate>not a date</pubDate></item>
</channel></rss>""".encode()


class FetchNewsTests(unittest.TestCase):
    def test_skips_items_without_a_valid_pub_date(self):
        with patch("urllib.request.urlopen", return_value=io.BytesIO(FEED)):
            news = fetch_news(days=1)

        self.assertEqual([item["id"] for item in news], ["aaaaaaaaaaaa"])

    def test_keeps_details_past_the_first_700_characters(self):
        intro = ("Background information. " * 35).strip()
        detail = "Use a larger reader for queries that need more cache."
        feed = f"""<rss><channel><item>
<guid>aaaaaaaaaaaaaaaa</guid><title>Release</title>
<description><![CDATA[<p>{intro}</p><p>{detail}</p>]]></description>
<pubDate>{NOW}</pubDate>
</item></channel></rss>""".encode()

        with patch("urllib.request.urlopen", return_value=io.BytesIO(feed)):
            news = fetch_news(days=1)

        self.assertEqual(news[0]["text"], f"{intro} {detail}")

    def test_treats_rss_date_without_offset_as_utc(self):
        published = datetime.now(timezone.utc).replace(microsecond=0)
        no_offset = format_datetime(published.replace(tzinfo=None))
        feed = f"""<rss><channel>
<item><guid>naive</guid><pubDate>{no_offset}</pubDate></item>
<item><guid>aware</guid><pubDate>{format_datetime(published)}</pubDate></item>
</channel></rss>""".encode()

        with patch("urllib.request.urlopen", return_value=io.BytesIO(feed)):
            news = fetch_news()

        self.assertEqual([item["id"] for item in news], ["naive", "aware"])
        self.assertEqual(
            {item["published_at"] for item in news},
            {published.isoformat().replace("+00:00", "Z")},
        )

    def test_default_catches_up_after_a_missed_day(self):
        now = datetime.now(timezone.utc)
        recent = format_datetime(now - timedelta(days=2))
        old = format_datetime(now - timedelta(days=4))
        feed = f"""<rss><channel>
<item><guid>missed</guid><pubDate>{recent}</pubDate></item>
<item><guid>old</guid><pubDate>{old}</pubDate></item>
</channel></rss>""".encode()

        with patch("urllib.request.urlopen", side_effect=[io.BytesIO(feed), io.BytesIO(feed)]):
            self.assertEqual([item["id"] for item in fetch_news()], ["missed"])
            self.assertEqual(fetch_news(days=1), [])


if __name__ == "__main__":
    unittest.main()
