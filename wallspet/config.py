"""Persistent JSON configuration and data path resolution for WallsPet."""

from __future__ import annotations

from dataclasses import asdict, dataclass, field
import json
import os
from pathlib import Path
from typing import Any, Optional


from wallspet.runtime import resource_root


REPO_ROOT = resource_root()
ASSETS_DIR = REPO_ROOT / "assets"


def resolve_data_dir() -> Path:
    """Return WallsPet runtime data directory (overridable via WALLSPET_DATA_DIR)."""
    override = os.environ.get("WALLSPET_DATA_DIR")
    if override:
        return Path(override)
    if os.name == "nt":
        base = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
        return base / "WallsPet"
    xdg = os.environ.get("XDG_DATA_HOME")
    return (Path(xdg) if xdg else (Path.home() / ".local" / "share")) / "wallspet"


def resolve_state_dir() -> Path:
    """Return local hook state directory (overridable via WALLSPET_STATE_DIR)."""
    override = os.environ.get("WALLSPET_STATE_DIR")
    if override:
        return Path(override)
    return resolve_data_dir() / "state"


@dataclass
class WindowSettings:
    style_mode: str = "chibi"  # "chibi" | "standard"
    scale: float = 1.0  # 0.5 .. 2.0
    text_scale: float = 1.0  # 0.8 .. 1.6
    opacity: float = 1.0  # 0.2 .. 1.0
    always_on_top: bool = True
    hide_on_fullscreen: bool = True
    show_aura: bool = True
    roaming_enabled: bool = True
    edge_dock_enabled: bool = True
    throw_enabled: bool = True
    drag_spring: bool = True
    gravity: float = 1560.0
    pet_name: str = "Gemini"
    last_x: Optional[float] = None
    last_y: Optional[float] = None
    docked_side: str = "none"


@dataclass
class QuotaSettings:
    gemini_enabled: bool = True
    gpt_enabled: bool = True
    show_merged_hud: bool = True
    bar_style: bool = True
    codex_bin_override: str = ""
    low_threshold_pct: int = 10


@dataclass
class MonitorSettings:
    antigravity_enabled: bool = True
    gemini_cli_enabled: bool = True
    codex_enabled: bool = True
    big_job_tools: int = 8
    sleep_after_sec: int = 600
    no_sleep: bool = False


@dataclass
class AISettings:
    active_provider: str = "gemini"  # "gemini" | "gpt"
    gemini_api_key: str = ""
    gemini_base_url: str = "https://generativelanguage.googleapis.com/v1beta"
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"
    openai_protocol: str = "responses"  # "responses" | "chat" | "codex-cli"
    user_name: str = "主人"
    persona_prompt: str = (
        "你是住在用户桌面上的星空猫娘桌宠 Gemini 娘，性格活泼好奇、偶尔带点「喵」和星星符号✦，"
        "回复自然简短、贴心实用，不要啰嗦，也不要跳出角色。"
    )
    max_history_rounds: int = 12
    screen_vision_enabled: bool = True
    bubble_speed: float = 1.0
    bubble_hold_sec: float = 0.0  # 0 = auto


@dataclass
class AppConfig:
    window: WindowSettings = field(default_factory=WindowSettings)
    quota: QuotaSettings = field(default_factory=QuotaSettings)
    monitor: MonitorSettings = field(default_factory=MonitorSettings)
    ai: AISettings = field(default_factory=AISettings)

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)

    @classmethod
    def from_dict(cls, raw: dict[str, Any]) -> "AppConfig":
        def _merge(dc_cls: type, data: Any) -> Any:
            if not isinstance(data, dict):
                return dc_cls()
            valid = {f.name for f in dc_cls.__dataclass_fields__.values()}
            return dc_cls(**{k: v for k, v in data.items() if k in valid})

        return cls(
            window=_merge(WindowSettings, raw.get("window")),
            quota=_merge(QuotaSettings, raw.get("quota")),
            monitor=_merge(MonitorSettings, raw.get("monitor")),
            ai=_merge(AISettings, raw.get("ai")),
        )


class ConfigStore:
    """Thread-safe atomic JSON config persistence."""

    def __init__(self, data_dir: Optional[Path] = None) -> None:
        self.data_dir = Path(data_dir) if data_dir is not None else resolve_data_dir()
        self.path = self.data_dir / "config.json"

    def load(self) -> AppConfig:
        if not self.path.exists():
            return AppConfig()
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(raw, dict):
                return AppConfig.from_dict(raw)
        except (OSError, ValueError, TypeError):
            pass
        return AppConfig()

    def save(self, config: AppConfig) -> Path:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".json.tmp")
        tmp.write_text(
            json.dumps(config.to_dict(), ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        tmp.replace(self.path)
        return self.path
