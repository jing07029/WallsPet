"""Persistent local-time reminders; no background worker is required."""

from __future__ import annotations

from dataclasses import replace
from datetime import datetime, timedelta
import json
import math
import os
from pathlib import Path
import re
import tempfile
import threading
import time
import uuid

from wallspet.contracts import ReminderItem


def _atomic_write_json(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=path.name + ".", suffix=".tmp", dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as stream:
            json.dump(value, stream, ensure_ascii=False, indent=2, allow_nan=False)
            stream.write("\n")
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(name, path)
    finally:
        if os.path.exists(name):
            os.unlink(name)


class ReminderStore:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = Path(data_dir)
        self.path = self.data_dir / "reminders.json"
        self._lock = threading.RLock()
        self._items: list[ReminderItem] = []
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(raw, list):
                for entry in raw:
                    try:
                        item = ReminderItem(**entry)
                        if (isinstance(item.message, str) and isinstance(item.id, str)
                                and math.isfinite(item.due_at)
                                and (not item.daily or self._valid_hhmm(item.daily_hhmm))):
                            self._items.append(item)
                    except (TypeError, ValueError):
                        continue
        except (OSError, ValueError, TypeError):
            pass

    @staticmethod
    def _valid_hhmm(value: str | None) -> bool:
        return isinstance(value, str) and bool(re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value))

    def _save(self) -> None:
        _atomic_write_json(self.path, [item.to_dict() for item in self._items])

    def add_reminder(self, message: str, *, in_minutes: float | None = None,
                     at_time: str | None = None, daily: bool = False,
                     now_ts: float | None = None) -> ReminderItem:
        if not isinstance(message, str) or not message.strip():
            raise ValueError("提醒内容不能为空")
        if (in_minutes is None) == (at_time is None):
            raise ValueError("请指定分钟数或时间，两者只能选一个")
        timestamp = time.time() if now_ts is None else float(now_ts)
        if not math.isfinite(timestamp):
            raise ValueError("无效的当前时间")
        now = datetime.fromtimestamp(timestamp)
        if in_minutes is not None:
            minutes = float(in_minutes)
            if not math.isfinite(minutes) or minutes < 0.1:
                raise ValueError("提醒间隔至少为 0.1 分钟")
            due_at = timestamp + minutes * 60
            due = datetime.fromtimestamp(due_at)
        elif self._valid_hhmm(at_time):
            hour, minute = map(int, at_time.split(":"))
            due = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
            if due <= now:
                due += timedelta(days=1)
            due_at = due.timestamp()
        else:
            if not isinstance(at_time, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2} \d{2}:\d{2}", at_time):
                raise ValueError("时间格式应为 HH:MM 或 YYYY-MM-DD HH:MM")
            due = datetime.strptime(at_time, "%Y-%m-%d %H:%M")
            due_at = due.timestamp()
            if due_at <= timestamp:
                raise ValueError("提醒时间必须在未来")
        item = ReminderItem(id=uuid.uuid4().hex, message=message.strip(), due_at=due_at,
                            daily=bool(daily), daily_hhmm=due.strftime("%H:%M") if daily else None,
                            created_at=timestamp)
        with self._lock:
            self._items.append(item)
            self._save()
        return replace(item)

    def list_reminders(self, include_fired: bool = False) -> list[ReminderItem]:
        with self._lock:
            return [replace(item) for item in sorted(self._items, key=lambda item: item.due_at)
                    if include_fired or not item.fired]

    def cancel_reminder(self, reminder_id: str) -> bool:
        with self._lock:
            remaining = [item for item in self._items if item.id != reminder_id]
            if len(remaining) == len(self._items):
                return False
            self._items = remaining
            self._save()
            return True

    def poll_due(self, now_ts: float | None = None) -> list[ReminderItem]:
        timestamp = time.time() if now_ts is None else float(now_ts)
        if not math.isfinite(timestamp):
            raise ValueError("无效的当前时间")
        with self._lock:
            due_items = []
            for item in self._items:
                if item.fired or item.due_at > timestamp:
                    continue
                due_items.append(replace(item))
                if item.daily:
                    hour, minute = map(int, item.daily_hhmm.split(":"))
                    now = datetime.fromtimestamp(timestamp)
                    next_due = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
                    if next_due.timestamp() <= timestamp:
                        next_due += timedelta(days=1)
                    item.due_at = next_due.timestamp()
                else:
                    item.fired = True
            if due_items:
                self._save()
            return due_items
