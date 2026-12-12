from batch.tools import NewsArticle, QuestInput


def make_quest(news_id: str) -> QuestInput:
    return QuestInput(
        id=news_id,
        title="テストクエスト",
        services=["Amazon EC2"],
        summary="ニュースの要約です。",
        importance="medium",
        minutes=5,
        published_at="2026-01-01T00:00:00Z",
        source_label="テスト",
        source_url="https://example.com/generated",
        changes=["新機能が追加された"],
        before="機能がなかった",
        after="機能が利用可能になった",
        impact_changes="新機能を使える",
        impact_unchanged="既存の操作は変わらない",
        impact_check="対応リージョン",
        checks=["利用可能か確認"],
    )


def make_article(news_id: str, body: str = "記事の本文") -> NewsArticle:
    return {
        "id": news_id,
        "title": "AWS news",
        "published_at": "2026-01-02T00:00:00Z",
        "services": ["amazon-ec2"],
        "link": f"https://example.com/source/{news_id}",
        "text": body,
    }
