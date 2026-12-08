"""SQLite usage accounting. Costs are estimates, never invoices."""

from __future__ import annotations

from contextlib import contextmanager
from pathlib import Path
import sqlite3
import time

from wallspet.contracts import UsageRecord


# USD / 1M tokens, standard uncached text rates. Last reviewed 2026-12-08:
# https://developers.openai.com/api/docs/pricing
# https://ai.google.dev/gemini-api/docs/pricing
# Unknown family variants use an explicitly approximate family rate. Discounts,
# long-context tiers, media, cached tokens and external tool charges are excluded.
PRICING = {
    "gemini-2.5-flash": (0.30, 2.50), "gemini-2.5-pro": (1.25, 10.0),
    "gemini-3": (2.0, 12.0), "gemini-4": (4.0, 20.0),
    "gpt-4o-mini": (0.15, 0.60), "gpt-4o": (2.50, 10.0),
    "gpt-5-nano": (0.05, 0.40), "gpt-5-mini": (0.25, 2.0),
    "gpt-5": (1.25, 10.0), "gpt-6": (4.0, 20.0),
    "o3": (2.0, 8.0), "o4-mini": (1.10, 4.40),
}
FALLBACK_PRICING = (5.0, 25.0)


def estimate_cost(model: str, input_tokens: int, output_tokens: int) -> float:
    normalized = model.lower().removeprefix("models/")
    rates = next((PRICING[key] for key in sorted(PRICING, key=len, reverse=True)
                  if normalized == key or normalized.startswith(key + "-") or
                  (key in {"gemini-3", "gemini-4", "gpt-5", "gpt-6"}
                   and normalized.startswith(key + "."))), FALLBACK_PRICING)
    return (input_tokens * rates[0] + output_tokens * rates[1]) / 1_000_000


class UsageLedger:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = Path(data_dir)
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.path = self.data_dir / "usage.sqlite3"
        with self._connect() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS usage (
                id INTEGER PRIMARY KEY AUTOINCREMENT, timestamp REAL NOT NULL,
                provider TEXT NOT NULL, model TEXT NOT NULL,
                input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL,
                estimated_usd REAL NOT NULL, purpose TEXT NOT NULL)""")
            db.execute("CREATE INDEX IF NOT EXISTS usage_timestamp ON usage(timestamp)")

    @contextmanager
    def _connect(self):
        db = sqlite3.connect(self.path, timeout=15)
        db.row_factory = sqlite3.Row
        try:
            with db:
                yield db
        finally:
            db.close()

    def record(self, provider: str, model: str, input_tokens: int,
               output_tokens: int, purpose: str = "chat") -> UsageRecord:
        incoming, outgoing = int(input_tokens), int(output_tokens)
        if incoming < 0 or outgoing < 0:
            raise ValueError("Token 数不能为负数")
        item = UsageRecord(timestamp=time.time(), provider=provider, model=model,
                           input_tokens=incoming, output_tokens=outgoing,
                           estimated_usd=estimate_cost(model, incoming, outgoing), purpose=purpose)
        with self._connect() as db:
            db.execute("""INSERT INTO usage
                (timestamp, provider, model, input_tokens, output_tokens, estimated_usd, purpose)
                VALUES (?, ?, ?, ?, ?, ?, ?)""", tuple(item.to_dict().values()))
        return item

    @staticmethod
    def _totals(rows) -> dict:
        incoming = sum(row["input_tokens"] for row in rows)
        outgoing = sum(row["output_tokens"] for row in rows)
        return {"requests": len(rows), "input_tokens": incoming, "output_tokens": outgoing,
                "total_tokens": incoming + outgoing,
                "estimated_usd": sum(row["estimated_usd"] for row in rows)}

    def summary(self, days: int = 30) -> dict:
        if days <= 0:
            raise ValueError("统计天数必须大于零")
        with self._connect() as db:
            rows = db.execute("SELECT * FROM usage WHERE timestamp >= ?",
                              (time.time() - days * 86400,)).fetchall()
        result = self._totals(rows)
        result.update(days=days, by_provider={}, by_model={})
        for field in ("provider", "model"):
            for key in sorted({row[field] for row in rows}):
                result[f"by_{field}"][key] = self._totals([row for row in rows if row[field] == key])
        return result

    def recent(self, limit: int = 50) -> list[UsageRecord]:
        if limit <= 0:
            return []
        with self._connect() as db:
            rows = db.execute("SELECT timestamp, provider, model, input_tokens, output_tokens, "
                              "estimated_usd, purpose FROM usage ORDER BY id DESC LIMIT ?",
                              (int(limit),)).fetchall()
        return [UsageRecord(**dict(row)) for row in rows]
