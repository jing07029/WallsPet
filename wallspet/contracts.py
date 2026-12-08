"""Shared data contracts for WallsPet.

All modules (physics, assets, monitor, quota, ai, bridge, qml) depend on these
canonical enums and dataclasses to guarantee zero drift across subsystems.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
from enum import Enum
from typing import Any, Optional


class PetStyleMode(str, Enum):
    CHIBI = "chibi"
    STANDARD = "standard"


class DockSide(str, Enum):
    NONE = "none"
    LEFT = "left"
    RIGHT = "right"


class PetState(str, Enum):
    IDLE = "idle"
    IDLE_2 = "idle-2"
    IDLE_3 = "idle-3"
    LISTENING = "listening"
    THINKING = "thinking"
    READING = "reading"
    WRITING = "writing"
    RUNNING = "running"
    SEARCHING = "searching"
    DELEGATING = "delegating"
    DRAWING = "drawing"
    COMPACT = "compact"
    ASKING = "asking"
    HAPPY = "happy"
    PROUD = "proud"
    OOPS = "oops"
    TIRED = "tired"
    SLEEPING = "sleeping"
    YAWN = "yawn"
    STRETCH = "stretch"
    HUM = "hum"
    PAT = "pat"
    SURPRISED = "surprised"
    ANNOYED = "annoyed"
    PUFFED = "puffed"
    REDHOT = "redhot"
    SULK = "sulk"
    COAXED = "coaxed"
    FORGIVEN = "forgiven"
    DIZZY = "dizzy"
    FLOAT = "float"
    BUSY_LEFT = "busy_left"
    BUSY_RIGHT = "busy_right"
    SWAMPED_LEFT = "swamped_left"
    SWAMPED_RIGHT = "swamped_right"
    BYE = "bye"
    UPDATE = "update"
    GREET_MORNING = "greet_morning"
    GREET_NOON = "greet_noon"
    GREET_AFTERNOON = "greet_afternoon"
    GREET_EVENING = "greet_evening"
    GREET_NIGHT = "greet_night"
    GREET_DAWN = "greet_dawn"


class AgentProvider(str, Enum):
    GEMINI = "gemini"
    GPT = "gpt"


class AgentSource(str, Enum):
    ANTIGRAVITY = "antigravity"
    GEMINI_CLI = "gemini-cli"
    CODEX = "codex"
    CHATGPT = "chatgpt"


@dataclass(frozen=True)
class ScreenWorkArea:
    index: int
    x: float
    y: float
    width: float
    height: float
    scale: float = 1.0

    @property
    def left(self) -> float:
        return self.x

    @property
    def top(self) -> float:
        return self.y

    @property
    def right(self) -> float:
        return self.x + self.width

    @property
    def bottom(self) -> float:
        return self.y + self.height

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class TransformSnapshot:
    facing_sign: float = 1.0  # +1.0 = facing right, -1.0 = facing left
    scale_x: float = 1.0
    scale_y: float = 1.0
    angle: float = 0.0
    trans_x: float = 0.0
    trans_y: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class SpriteMetrics:
    width: int
    height: int
    content_x: int
    content_y: int
    content_w: int
    content_h: int
    anchor_x_norm: float = 0.5
    feet_y_norm: float = 1.0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class AgentSessionCard:
    session_id: str
    provider: str  # "gemini" | "gpt"
    source: str  # "antigravity" | "gemini-cli" | "codex"
    state: str  # PetState value
    tool_name: str = ""
    detail: str = ""
    status: str = "active"  # "active" | "done" | "error" | "asking"
    tool_count: int = 0
    updated_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class MonitorSnapshot:
    active_provider: str = "gemini"
    active_state: str = PetState.IDLE.value
    bubble_text: str = ""
    sessions: list[AgentSessionCard] = field(default_factory=list)
    big_job: bool = False
    updated_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "active_provider": self.active_provider,
            "active_state": self.active_state,
            "bubble_text": self.bubble_text,
            "sessions": [s.to_dict() for s in self.sessions],
            "big_job": self.big_job,
            "updated_at": self.updated_at,
        }


@dataclass
class QuotaBar:
    provider: str  # "gemini" | "gpt"
    label: str
    left_pct: int  # 0..100
    left_ratio: float  # 0.0..1.0
    level: str  # "ok" (>30%) | "mid" (11..30%) | "low" (<=10%)
    reset_at: Optional[int] = None  # Unix timestamp seconds
    reset_text: str = ""
    group: str = ""

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class QuotaProviderSnapshot:
    provider: str  # "gemini" | "gpt"
    available: bool = False
    source: str = "unavailable"  # "live" | "stale" | "unavailable"
    text: str = ""
    bars: list[QuotaBar] = field(default_factory=list)
    low: bool = False
    updated_at: float = 0.0
    note: str = ""
    error: Optional[str] = None
    reset_celebration: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "provider": self.provider,
            "available": self.available,
            "source": self.source,
            "text": self.text,
            "bars": [b.to_dict() for b in self.bars],
            "low": self.low,
            "updated_at": self.updated_at,
            "note": self.note,
            "error": self.error,
            "reset_celebration": self.reset_celebration,
        }


@dataclass
class DualQuotaSnapshot:
    gemini: QuotaProviderSnapshot = field(default_factory=lambda: QuotaProviderSnapshot(provider="gemini"))
    gpt: QuotaProviderSnapshot = field(default_factory=lambda: QuotaProviderSnapshot(provider="gpt"))
    merged_bars: list[QuotaBar] = field(default_factory=list)
    any_low: bool = False
    updated_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "gemini": self.gemini.to_dict(),
            "gpt": self.gpt.to_dict(),
            "merged_bars": [b.to_dict() for b in self.merged_bars],
            "any_low": self.any_low,
            "updated_at": self.updated_at,
        }


@dataclass
class ChatMessage:
    role: str  # "user" | "assistant" | "system" | "tool"
    content: str
    timestamp: float = 0.0
    provider: str = "gemini"
    model: str = ""
    image_paths: list[str] = field(default_factory=list)
    tool_events: list[dict[str, Any]] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class ReminderItem:
    id: str
    message: str
    due_at: float
    daily: bool = False
    daily_hhmm: Optional[str] = None
    fired: bool = False
    created_at: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class UsageRecord:
    timestamp: float
    provider: str  # "gemini" | "gpt"
    model: str
    input_tokens: int = 0
    output_tokens: int = 0
    estimated_usd: float = 0.0
    purpose: str = "chat"

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class PetToolAction:
    kind: str  # "act" | "move" | "say"
    state: str = ""
    target: str = ""
    text: str = ""
    duration_sec: float = 3.5

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def quota_level(left_pct: int) -> str:
    """Three-tier quota severity level matching CrossPet."""
    if left_pct <= 10:
        return "low"
    if left_pct <= 30:
        return "mid"
    return "ok"
