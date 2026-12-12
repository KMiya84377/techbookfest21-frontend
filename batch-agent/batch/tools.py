import html
import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Literal, TypedDict

import boto3
from botocore.exceptions import ClientError
from pydantic import BaseModel, Field

from batch.log import log_event

# AWS の最新情報(What's New)の RSS
FEED_URL = "https://aws.amazon.com/about-aws/whats-new/recent/feed/"
NEWS_FEED = "aws-whats-new"
DEFAULT_LOOKBACK_DAYS = 3
MAX_DAYS = 30


class NewsArticle(TypedDict):
    id: str
    title: str
    published_at: str
    services: list[str]
    link: str
    text: str


def _plain_text(markup: str) -> str:
    """HTML のタグを取り除いて、空白を整える"""
    text = re.sub(r"<[^>]+>", " ", markup or "")
    return re.sub(r"\s+", " ", html.unescape(text)).strip()


def _services_of(categories: list[str]) -> list[str]:
    """category(例: general:products/amazon-ec2,marketing:marchitecture/compute)から、サービス名(amazon-ec2)を取り出す

    1 つの category に、カンマ区切りで、複数の値が入っている
    """
    services: list[str] = []
    for category in categories:
        for value in category.split(","):
            if "products/" in value:
                services.append(value.split("products/", 1)[1].strip())
    return services


def fetch_news(days: int = DEFAULT_LOOKBACK_DAYS) -> list[NewsArticle]:
    """AWS の最新情報(What's New の RSS)を取得する。

    Args:
        days: 何日前までのニュースを対象にするか(1〜30。RSS には、直近 1 週間ほどしかない)

    Returns:
        ニュースの一覧。text は HTML タグを除いた RSS の description 全文。
        id は、save_quests の id に、そのまま使う。
    """
    days = min(max(days, 1), MAX_DAYS)
    request = urllib.request.Request(FEED_URL, headers={"User-Agent": "quest-agent/0.1"})
    with urllib.request.urlopen(request, timeout=20) as response:
        root = ET.fromstring(response.read())

    since = datetime.now(timezone.utc) - timedelta(days=days)
    news: list[NewsArticle] = []
    for item in root.iter("item"):
        news_id = item.findtext("guid", default="").strip()[:12]
        try:
            published = parsedate_to_datetime(item.findtext("pubDate", default=""))
        except (TypeError, ValueError):
            # 公開日時のない・壊れた項目は、期間で絞れないので飛ばす(1 件のために、取得全体を失敗させない)
            log_event("WARNING", "RSS記事の公開日時を読み取れません", newsId=news_id)
            continue
        # RSSの -0000 など、オフセットを持たない日時はUTCとして扱う。
        if published.tzinfo is None:
            published = published.replace(tzinfo=timezone.utc)
        if published < since:
            continue
        if not news_id:
            log_event("WARNING", "識別子のないRSS記事をスキップしました")
            continue
        categories = [category.text or "" for category in item.findall("category")]
        title = _plain_text(item.findtext("title", default=""))
        text = _plain_text(item.findtext("description", default=""))
        services = _services_of(categories)
        news.append(
            {
                "id": news_id,
                "title": title,
                "published_at": published.astimezone(timezone.utc).isoformat().replace("+00:00", "Z"),
                "services": services,
                "link": item.findtext("link", default=""),
                "text": text,
            }
        )
    news.sort(key=lambda entry: entry["published_at"], reverse=True)
    return news


class QuestInput(BaseModel):
    """保存する 1 件のクエスト(1 件のニュースに対応する)"""

    id: str = Field(description="ニュースの id(fetch_news の id をそのまま使う)")
    title: str = Field(description="クエストのタイトル(日本語。ニュースの内容がわかる短い題)")
    services: list[str] = Field(description="対象の AWS サービス名(例: Amazon EC2)")
    summary: str = Field(description="要約(日本語で 2 文まで。ニュースに書かれていることだけ)")
    importance: Literal["high", "medium", "low"] = Field(
        description="重要度。多くの利用者の構成、料金、仕様に影響するなら high、一部の利用者なら medium、限られた場合なら low"
    )
    minutes: int = Field(description="想定学習時間(分。3〜10)")
    published_at: str = Field(description="ニュースの公開日時(fetch_news の published_at をそのまま使う)")
    source_label: str = Field(description="元情報の名前(例: AWS What's New)")
    source_url: str = Field(description="元情報の URL(fetch_news の link をそのまま使う)")
    changes: list[str] = Field(description="何が変わったか(2〜3 個。ニュースの事実だけ)")
    before: str = Field(description="従来との違い: これまで(ニュースから読み取れる範囲で)")
    after: str = Field(description="従来との違い: 更新後")
    impact_changes: str = Field(description="ユーザーへの影響: 変わること")
    impact_unchanged: str = Field(description="ユーザーへの影響: 変わらないこと")
    impact_check: str = Field(description="ユーザーへの影響: 要検証のこと")
    checks: list[str] = Field(description="確認すべき事項(1〜3 個)")


def _dynamodb():
    return boto3.resource(
        "dynamodb", region_name=os.environ.get("AWS_REGION", "ap-northeast-1")
    )


def _news_table():
    return _dynamodb().Table(os.environ["NEWS_TABLE"])


def _news_item(raw) -> dict:
    quest = raw if isinstance(raw, QuestInput) else QuestInput.model_validate(raw)
    return {
        "newsId": quest.id,
        "feed": NEWS_FEED,
        "title": quest.title,
        "services": quest.services,
        "summary": quest.summary,
        "importance": quest.importance,
        "minutes": quest.minutes,
        "status": "todo",
        "publishedAt": quest.published_at,
        "source": {"label": quest.source_label, "url": quest.source_url},
        "changes": quest.changes,
        "before": quest.before,
        "after": quest.after,
        "impact": {
            "changes": quest.impact_changes,
            "unchanged": quest.impact_unchanged,
            "check": quest.impact_check,
        },
        "checks": quest.checks,
    }


def find_saved_ids(news_ids: list[str]) -> set[str]:
    """今回取得したIDだけを、ベーステーブルから強い整合性で確認する。"""
    if not news_ids:
        return set()

    table = _news_table()
    saved_ids = set()
    for news_id in news_ids:
        found = table.get_item(
            Key={"newsId": news_id}, ConsistentRead=True, ProjectionExpression="newsId"
        )
        if "Item" in found:
            saved_ids.add(news_id)
    return saved_ids


@dataclass
class SaveResult:
    saved: list[str] = field(default_factory=list)
    skipped_existing: list[str] = field(default_factory=list)
    failed: list[str] = field(default_factory=list)


def _record_save_error(result: SaveResult, news_id: str, error: Exception) -> None:
    log_event("ERROR", "ニュースを保存できませんでした", newsId=news_id, errorType=type(error).__name__, err=str(error))
    result.failed.append(news_id)


def save_quests(quests: list[QuestInput]) -> SaveResult:
    """保存結果を記事単位で記録する。既存ニュースとユーザー状態は変更しない。"""
    table = _news_table()
    result = SaveResult()
    for quest in quests:
        try:
            # 事前確認後に別の処理が同じ記事を保存した場合も、上書きしない。
            table.put_item(Item=_news_item(quest), ConditionExpression="attribute_not_exists(newsId)")
            result.saved.append(quest.id)
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                result.skipped_existing.append(quest.id)
            else:
                _record_save_error(result, quest.id, error)
        except Exception as error:
            _record_save_error(result, quest.id, error)
    return result
