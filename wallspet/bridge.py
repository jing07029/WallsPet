"""PySide6 QObject bridge connecting WallsPet backend subsystems to QtQuick (QML)."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path
import random
import threading
import time
from typing import Any, Optional

from PySide6.QtCore import QObject, Property, QTimer, QThread, Signal, Slot, Qt
from PySide6.QtGui import QCursor

from wallspet.ai.engine import ChatEngine
from wallspet.ai.ledger import UsageLedger
from wallspet.ai.memory import GitMemoryStore
from wallspet.ai.reminders import ReminderStore
from wallspet.ai.screen import capture_screen_jpeg
from wallspet.screen_capture import capture_pet_monitor
from wallspet.assets import AssetCatalog, LINES, greeting_state_for_hour
from wallspet.config import AppConfig, ConfigStore, resolve_data_dir, resolve_state_dir
from wallspet.contracts import (
    DockSide,
    DualQuotaSnapshot,
    MonitorSnapshot,
    PetState,
    PetStyleMode,
    PetToolAction,
    ScreenWorkArea,
)
from wallspet.monitor.installer import HookInstaller
from wallspet.monitor.watcher import AgentMonitorWatcher
from wallspet.physics import PetPhysicsEngine, active_work_area
from wallspet.window_geometry import PetWindowGeometry
from wallspet.startup import StartupManager
from wallspet.quota.manager import DualQuotaManager
from wallspet.win32_utils import (
    get_cursor_screen_pos,
    is_ctrl_pressed,
    is_foreground_fullscreen,
    qt_screens_to_work_areas,
    set_window_topmost,
)


class PetBridge(QObject):
    """Central QtQuick controller exposing reactive state, physics, monitor, quota, AI, and memory."""

    # --- Reactive property change signals ---
    windowGeometryChanged = Signal()
    visualChanged = Signal()
    inputChanged = Signal()
    transformChanged = Signal()
    walkChanged = Signal()
    settingsChanged = Signal()
    startupChanged = Signal()
    monitorChanged = Signal()
    quotaChanged = Signal()
    quotaPopupChanged = Signal()
    bubbleChanged = Signal()
    chatChanged = Signal()
    memoryChanged = Signal()
    remindersChanged = Signal()
    hooksChanged = Signal()
    usageChanged = Signal()
    consoleRequested = Signal(int)
    trayNotifyRequested = Signal(str, str)
    quitRequested = Signal()

    # --- Internal thread-safe marshalling signals ---
    _sigChatDelta = Signal(str)
    _sigChatDone = Signal(dict)
    _sigChatError = Signal(str)
    _sigToolEvent = Signal(dict)
    _sigPetAction = Signal(dict)
    _sigQuotaReady = Signal(object)
    _sigScreenshotRequest = Signal(object)

    def __init__(
        self,
        data_dir: Optional[Path] = None,
        state_dir: Optional[Path] = None,
        assets_dir: Optional[Path] = None,
        enable_timers: bool = True,
        parent: Optional[QObject] = None,
    ) -> None:
        super().__init__(parent)
        self.data_dir = Path(data_dir) if data_dir is not None else resolve_data_dir()
        self.state_dir = Path(state_dir) if state_dir is not None else resolve_state_dir()
        self.data_dir.mkdir(parents=True, exist_ok=True)
        self.state_dir.mkdir(parents=True, exist_ok=True)

        # Core config & catalog
        self.config_store = ConfigStore(self.data_dir)
        self.config: AppConfig = self.config_store.load()
        self.catalog = AssetCatalog(assets_dir)
        self.startup_manager = StartupManager()
        self._startup_enabled = False
        self._startup_error = ""
        self.refreshStartupStatus()

        # Subsystems
        self.hook_installer = HookInstaller()
        self.monitor_watcher = AgentMonitorWatcher(
            state_dir=self.state_dir,
            big_job_tools=self.config.monitor.big_job_tools,
        )
        self.quota_manager = DualQuotaManager(
            settings=self.config.quota,
            data_dir=self.data_dir,
        )
        self.memory_store = GitMemoryStore(self.data_dir)
        self.reminder_store = ReminderStore(self.data_dir)
        self.usage_ledger = UsageLedger(self.data_dir)
        self.chat_engine = ChatEngine(
            config_store=self.config_store,
            memory_store=self.memory_store,
            reminder_store=self.reminder_store,
            usage_ledger=self.usage_ledger,
            on_pet_action=self._emit_pet_action_from_worker,
            screenshot_capture=self._capture_from_worker,
        )

        # Window metrics & layout constants (unscaled CSS/QML units)
        self._margin_top = 138.0
        self._margin_side = 110.0
        self._margin_bottom = 26.0
        self._base_chibi_h = 185.0
        self._base_std_h = 265.0

        # Initial screen placement
        self._work_areas: list[ScreenWorkArea] = qt_screens_to_work_areas()
        primary = self._work_areas[0]
        bw, bh = self._compute_body_box()
        init_x = (
            float(self.config.window.last_x)
            if self.config.window.last_x is not None
            else primary.right - bw - 48.0
        )
        init_y = (
            float(self.config.window.last_y)
            if self.config.window.last_y is not None
            else primary.bottom - bh
        )

        # Physics engine
        self.physics = PetPhysicsEngine(
            x=init_x,
            y=init_y,
            width=bw,
            height=bh,
            scale=self.config.window.scale,
        )
        self._apply_physics_settings()

        # Visual & interaction runtime state
        self._pet_hwnd: int = 0
        self._window_geometry = None
        self._visible: bool = True
        self._fullscreen_hidden: bool = False
        self._yield_active: bool = False
        self._hovered: bool = False
        self._interactive_hit: bool = False
        self._sleeping: bool = False
        self._floating: bool = False
        self._override_state: Optional[PetState] = None
        self._override_until: float = 0.0
        self._last_activity_ts: float = time.monotonic()
        self._last_tick_mono: float = time.monotonic()
        self._last_cursor_check_mono: float = 0.0
        self._click_through_active: bool = False
        self._cursor_over: bool = False
        self._last_save_pos_ts: float = time.monotonic()
        self._idle_flavor_next_ts: float = time.monotonic() + random.uniform(14.0, 26.0)

        # Sprite & crossfade state
        greet_state = greeting_state_for_hour(datetime.now().hour)
        self._current_state: PetState = greet_state
        self._override_state = greet_state
        self._override_until = time.monotonic() + 5.0
        self._docked_side: DockSide = DockSide.NONE
        self._dock_progress: float = 0.0
        self._sprite_url: str = ""
        self._prev_sprite_url: str = ""
        self._crossfade_nonce: int = 0
        self._sprite_anchor_x: float = 0.5
        self._sprite_aspect: float = 0.84

        # Transform & WalkRig state
        self._facing_sign: float = 1.0
        self._scale_x: float = 1.0
        self._scale_y: float = 1.0
        self._angle: float = 0.0
        self._trans_x: float = 0.0
        self._trans_y: float = 0.0
        self._walking: bool = False
        self._chibi_kinematics: dict[str, float] = {}
        self._std_kinematics: dict[str, float] = {}

        # Monitor, quota, chat & bubble state
        self._monitor_snapshot: MonitorSnapshot = MonitorSnapshot()
        self._quota_snapshot: DualQuotaSnapshot = self.quota_manager.snapshot()
        self._quota_popup_visible: bool = False
        self._quota_popup_w: float = 340.0
        self._quota_popup_h: float = 170.0
        self._quota_popup_x: float = init_x
        self._quota_popup_y: float = init_y
        self._hook_status: dict[str, Any] = self._safe_hook_status()
        self._bubble_text: str = self._pick_line(greet_state.value)
        self._bubble_visible: bool = True
        self._bubble_streaming: bool = False
        self._bubble_expires_at: float = time.monotonic() + 6.0
        self._chat_busy: bool = False
        self._attached_screenshot_bytes: Optional[bytes] = None
        self._attached_screenshot_path: str = ""

        # Worker pool for non-blocking AI & quota queries
        self._executor = ThreadPoolExecutor(max_workers=3, thread_name_prefix="wallspet")
        self._quota_lock = threading.Lock()
        self._quota_inflight = False

        # Connect thread-safe signals
        self._sigChatDelta.connect(self._on_chat_delta, Qt.ConnectionType.QueuedConnection)
        self._sigChatDone.connect(self._on_chat_done, Qt.ConnectionType.QueuedConnection)
        self._sigChatError.connect(self._on_chat_error, Qt.ConnectionType.QueuedConnection)
        self._sigToolEvent.connect(self._on_tool_event, Qt.ConnectionType.QueuedConnection)
        self._sigPetAction.connect(self._on_pet_action, Qt.ConnectionType.QueuedConnection)
        self._sigQuotaReady.connect(self._on_quota_ready, Qt.ConnectionType.QueuedConnection)
        self._sigScreenshotRequest.connect(self._on_screenshot_request, Qt.ConnectionType.QueuedConnection)

        # Initial sprite resolve
        self._refresh_sprite(force=True)

        # Timers (60Hz physics, 500ms monitor, 1s reminders/fullscreen/yield, 10s quota scheduler)
        self._frame_timer = QTimer(self)
        self._frame_timer.setInterval(16)
        self._frame_timer.timeout.connect(self._on_frame_tick)

        self._monitor_timer = QTimer(self)
        self._monitor_timer.setInterval(500)
        self._monitor_timer.timeout.connect(self._on_monitor_tick)

        self._housekeeping_timer = QTimer(self)
        self._housekeeping_timer.setInterval(1000)
        self._housekeeping_timer.timeout.connect(self._on_housekeeping_tick)

        self._quota_timer = QTimer(self)
        self._quota_timer.setInterval(10000)
        self._quota_timer.timeout.connect(self._on_quota_tick)

        if enable_timers:
            self._frame_timer.start()
            self._monitor_timer.start()
            self._housekeeping_timer.start()
            self._quota_timer.start()
            QTimer.singleShot(1200, lambda: self.refreshQuota(""))

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------
    def _style_enum(self) -> PetStyleMode:
        return (
            PetStyleMode.STANDARD
            if self.config.window.style_mode == PetStyleMode.STANDARD.value
            else PetStyleMode.CHIBI
        )

    def _compute_body_box(self) -> tuple[float, float]:
        scale = max(0.5, min(2.0, float(self.config.window.scale)))
        is_std = self._style_enum() == PetStyleMode.STANDARD
        h = (self._base_std_h if is_std else self._base_chibi_h) * scale
        w = h * (0.64 if is_std else 0.86)
        return (w, h)

    def _apply_physics_settings(self) -> None:
        bw, bh = self._compute_body_box()
        self.physics.width = bw
        self.physics.height = bh
        self.physics.scale = max(0.5, min(2.0, float(self.config.window.scale)))
        self.physics.roaming_enabled = bool(self.config.window.roaming_enabled)
        self.physics.edge_dock_enabled = bool(self.config.window.edge_dock_enabled)
        self.physics.throw_enabled = bool(self.config.window.throw_enabled)
        self.physics.throw.width = bw
        self.physics.throw.height = bh
        self.physics.walk.width = bw
        self.physics.walk.height = bh

    def _pick_line(self, state_key: str) -> str:
        pool = LINES.get(state_key) or LINES.get("idle") or ["喵～"]
        return random.choice(pool)

    def _safe_hook_status(self) -> dict[str, Any]:
        try:
            return dict(self.hook_installer.status())
        except Exception as exc:
            return {"error": str(exc)}

    def _effective_state(self, now_mono: float) -> PetState:
        if self._sleeping:
            return PetState.SLEEPING
        if self._override_state is not None and now_mono < self._override_until:
            return self._override_state
        self._override_state = None
        if self._chat_busy:
            return PetState.THINKING
        mon_state = self._monitor_snapshot.active_state
        if mon_state and mon_state != PetState.IDLE.value:
            try:
                return PetState(mon_state)
            except ValueError:
                pass
        if self._floating:
            return PetState.FLOAT
        if self._quota_snapshot.any_low:
            return PetState.TIRED
        if (
            not self.config.monitor.no_sleep
            and (now_mono - self._last_activity_ts) >= max(60, self.config.monitor.sleep_after_sec)
        ):
            return PetState.SLEEPING
        return PetState.IDLE

    def _refresh_sprite(self, force: bool = False) -> None:
        style = self._style_enum()
        peeking = self._hovered and self._docked_side != DockSide.NONE
        sleeping = self._current_state == PetState.SLEEPING
        path = self.catalog.sprite_path(
            self._current_state,
            style,
            dock_side=self._docked_side,
            peeking=peeking,
            sleeping=sleeping,
        )
        url = self.catalog.sprite_url(
            self._current_state,
            style,
            dock_side=self._docked_side,
            peeking=peeking,
            sleeping=sleeping,
        )
        metrics = self.catalog.metrics_for(path)
        self._sprite_anchor_x = float(metrics.anchor_x_norm)
        if metrics.height > 0:
            self._sprite_aspect = max(0.35, min(1.8, float(metrics.width) / float(metrics.height)))

        if force or url != self._sprite_url:
            if self._sprite_url and not force:
                self._prev_sprite_url = self._sprite_url
                self._crossfade_nonce += 1
            self._sprite_url = url
            self.visualChanged.emit()

    def _show_bubble(self, text: str, duration_sec: Optional[float] = None, streaming: bool = False) -> None:
        cleaned = (text or "").strip()
        if not cleaned and not streaming:
            self._bubble_visible = False
            self._bubble_streaming = False
            self.bubbleChanged.emit()
            return
        self._bubble_text = cleaned
        self._bubble_visible = True
        self._bubble_streaming = streaming
        if streaming:
            self._bubble_expires_at = float("inf")
        else:
            hold = float(self.config.ai.bubble_hold_sec or 0.0)
            if duration_sec is not None:
                auto_sec = duration_sec
            elif hold > 0:
                auto_sec = hold
            else:
                speed = max(0.5, min(2.0, float(self.config.ai.bubble_speed or 1.0)))
                auto_sec = max(3.5, min(16.0, 2.5 + len(cleaned) / (18.0 * speed)))
            self._bubble_expires_at = time.monotonic() + auto_sec
        self.bubbleChanged.emit()

    def _set_temp_state(self, state: PetState, duration_sec: float = 3.5) -> None:
        self._override_state = state
        self._override_until = time.monotonic() + max(0.5, duration_sec)
        self._last_activity_ts = time.monotonic()

    def _emit_pet_action_from_worker(self, action: PetToolAction) -> None:
        self._sigPetAction.emit(action.to_dict())

    def _current_screen_area(self) -> ScreenWorkArea:
        area = active_work_area(
            self.physics.x,
            self.physics.y,
            self.physics.width,
            self.physics.height,
            self._work_areas,
        )
        if area is not None:
            return area
        return ScreenWorkArea(index=0, x=0.0, y=0.0, width=1920.0, height=1040.0, scale=1.0)

    def compute_quota_popup_pos(self, popup_w: float, popup_h: float) -> tuple[float, float]:
        """Compute screen-space (x, y) for the Quota popup guaranteed to stay inside the active monitor."""
        w = max(180.0, float(popup_w or 340.0))
        h = max(80.0, float(popup_h or 170.0))
        area = self._current_screen_area()
        pad = 10.0
        px, py = self.physics.x, self.physics.y
        pw, ph = self.physics.width, self.physics.height

        if self._docked_side == DockSide.LEFT:
            # Docked on left edge -> open neatly to the right of the peeking pet
            vis_w = pw * 0.62
            x = px + vis_w + 10.0
            y = py + (ph - h) * 0.5
        elif self._docked_side == DockSide.RIGHT:
            # Docked on right edge -> open neatly to the left of the peeking pet
            vis_w = pw * 0.62
            x = px + (pw - vis_w) - w - 10.0
            y = py + (ph - h) * 0.5
        else:
            x = px + (pw - w) * 0.5
            # Prefer above pet when standing near taskbar/bottom, else below, else to the wider side
            if py - h - 12.0 >= area.top + pad:
                y = py - h - 12.0
            elif py + ph + 12.0 + h <= area.bottom - pad:
                y = py + ph + 12.0
            else:
                y = py + (ph - h) * 0.5
                right_room = area.right - (px + pw)
                left_room = px - area.left
                if right_room >= left_room:
                    x = px + pw + 12.0
                else:
                    x = px - w - 12.0

        min_x = area.left + pad
        max_x = max(min_x, area.right - w - pad)
        min_y = area.top + pad
        max_y = max(min_y, area.bottom - h - pad)
        return (round(max(min_x, min(x, max_x))), round(max(min_y, min(y, max_y))))

    def _sync_quota_popup_position(self) -> None:
        nx, ny = self.compute_quota_popup_pos(self._quota_popup_w, self._quota_popup_h)
        if abs(nx - self._quota_popup_x) > 0.5 or abs(ny - self._quota_popup_y) > 0.5:
            self._quota_popup_x = nx
            self._quota_popup_y = ny
            self.quotaPopupChanged.emit()

    def _sync_win32_pointer_state(self) -> None:
        """Poll global cursor in logical DIPs so WS_EX_TRANSPARENT can never lock out hover/clicks."""
        try:
            qpos = QCursor.pos()
            cx, cy = float(qpos.x()), float(qpos.y())
        except Exception:
            pos = get_cursor_screen_pos()
            if pos is None:
                return
            cx, cy = pos

        px, py = self.physics.x, self.physics.y
        pw, ph = self.physics.width, self.physics.height
        area = self._current_screen_area()
        near_right = (area.right - (px + pw)) < 110.0
        near_left = (px - area.left) < 110.0
        near_top = (py - area.top) < 155.0

        if self._docked_side == DockSide.LEFT:
            in_body = (px - 6.0 <= cx <= px + pw * 0.68) and (py - 8.0 <= cy <= py + ph + 8.0)
        elif self._docked_side == DockSide.RIGHT:
            in_body = (px + pw * 0.32 <= cx <= px + pw + 6.0) and (py - 8.0 <= cy <= py + ph + 8.0)
        else:
            pill_left = 56.0 if near_right else 10.0
            pill_right = 10.0 if near_right else 56.0
            in_body = (px - pill_left <= cx <= px + pw + pill_right) and (py - 10.0 <= cy <= py + ph + 10.0)

        if self._bubble_visible:
            if near_top:
                in_bubble = (px - 90.0 <= cx <= px + pw + 90.0) and (py + ph <= cy <= py + ph + self._margin_top)
            else:
                in_bubble = (px - 90.0 <= cx <= px + pw + 90.0) and (py - self._margin_top <= cy <= py)
        else:
            in_bubble = False

        if self._monitor_snapshot.sessions:
            if near_left:
                in_cards = (px + pw <= cx <= px + pw + self._margin_side) and (py <= cy <= py + ph)
            else:
                in_cards = (px - self._margin_side <= cx <= px) and (py <= cy <= py + ph)
        else:
            in_cards = False

        cursor_over = in_body or in_bubble or in_cards
        self._cursor_over = cursor_over
        want_yield = cursor_over and not self.physics.dragging and is_ctrl_pressed()

        if want_yield != self._yield_active:
            self._yield_active = want_yield
            self.visualChanged.emit()

        # Keep window clickable if cursor is over pet/bubble/cards, dragging, or QML has an open input/menu
        interactive = (not want_yield) and (cursor_over or self.physics.dragging or self._interactive_hit)
        want_through = not interactive
        self._set_click_through(want_through)

        # Synchronize hover/peek state cleanly on BOTH enter and leave
        want_hover = cursor_over and not want_yield
        if want_hover and not self._hovered:
            self._hovered = True
            self.physics.set_peeking(True)
            self._refresh_sprite()
            self.visualChanged.emit()
        elif not want_hover and self._hovered and not self.physics.dragging and not self._interactive_hit:
            self._hovered = False
            self.physics.set_peeking(False)
            self._refresh_sprite()
            self.visualChanged.emit()

    def shutdown(self) -> None:
        """Stop timers, persist last position, and shut down worker threads cleanly."""
        if self._window_geometry is not None:
            self._window_geometry.stop()
        self._frame_timer.stop()
        self._monitor_timer.stop()
        self._housekeeping_timer.stop()
        self._quota_timer.stop()
        self.config.window.last_x = round(self.physics.x, 1)
        self.config.window.last_y = round(self.physics.y, 1)
        self.config.window.docked_side = self._docked_side.value
        try:
            self.config_store.save(self.config)
        except OSError:
            pass
        self._executor.shutdown(wait=False, cancel_futures=True)

    # ------------------------------------------------------------------
    # Timer handlers (Main Qt Thread)
    # ------------------------------------------------------------------
    def _on_frame_tick(self) -> None:
        now_mono = time.monotonic()
        dt = min(max(now_mono - self._last_tick_mono, 0.001), 0.05)
        self._last_tick_mono = now_mono

        # WM_DPICHANGED may interrupt MouseArea position events. Continue
        # following the OS logical cursor while its button grab is active.
        if self.physics.dragging and self._pet_hwnd:
            pos = QCursor.pos()
            self.physics.drag_to(float(pos.x()), float(pos.y()))

        desired_state = self._effective_state(now_mono)
        frame = self.physics.step(dt, desired_state, self._work_areas)

        # Rage state overrides calm state when shaken violently
        effective_state = frame.rage_state if frame.rage_state is not None else desired_state
        if frame.rage_state is not None and effective_state != self._current_state:
            self._show_bubble(self._pick_line(effective_state.value), duration_sec=4.0)

        # Idle flavor animation every 16-30 seconds when truly calm
        if (
            effective_state == PetState.IDLE
            and not frame.walking
            and not self.physics.dragging
            and not self.physics.throw.active
            and self._docked_side == DockSide.NONE
            and now_mono >= self._idle_flavor_next_ts
        ):
            flavor = random.choice([PetState.IDLE_2, PetState.IDLE_3, PetState.HUM, PetState.STRETCH, PetState.YAWN, PetState.FLOAT])
            self._set_temp_state(flavor, duration_sec=4.5)
            effective_state = flavor
            self._idle_flavor_next_ts = now_mono + random.uniform(18.0, 34.0)

        # Impact events feedback
        if "floor_hit" in frame.events and not self._sleeping:
            self._set_temp_state(PetState.DIZZY, duration_sec=1.6)
            effective_state = PetState.DIZZY

        # Sync window & transform properties
        geom_dirty = (
            abs(frame.x - self._last_emitted_x) > 0.25
            or abs(frame.y - self._last_emitted_y) > 0.25
        ) if hasattr(self, "_last_emitted_x") else True
        if geom_dirty:
            self._last_emitted_x = frame.x
            self._last_emitted_y = frame.y
            self.windowGeometryChanged.emit()
            if self._quota_popup_visible:
                self._sync_quota_popup_position()

        tf = frame.transform
        tf_dirty = (
            abs(tf.facing_sign - self._facing_sign) > 0.01
            or abs(tf.scale_x - self._scale_x) > 0.002
            or abs(tf.scale_y - self._scale_y) > 0.002
            or abs(tf.angle - self._angle) > 0.05
            or abs(tf.trans_x - self._trans_x) > 0.1
            or abs(tf.trans_y - self._trans_y) > 0.1
        )
        if tf_dirty:
            self._facing_sign = tf.facing_sign
            self._scale_x = tf.scale_x
            self._scale_y = tf.scale_y
            self._angle = tf.angle
            self._trans_x = tf.trans_x
            self._trans_y = tf.trans_y
            self.transformChanged.emit()

        walk_dirty = frame.walking != self._walking or frame.walking
        self._walking = frame.walking
        if frame.walking:
            self._chibi_kinematics = dict(frame.chibi_kinematics)
            self._std_kinematics = dict(frame.std_kinematics)
        if walk_dirty:
            self.walkChanged.emit()

        dock_changed = (
            frame.docked_side != self._docked_side
            or abs(frame.dock_progress - self._dock_progress) > 0.01
        )
        self._docked_side = frame.docked_side
        self._dock_progress = frame.dock_progress
        state_changed = effective_state != self._current_state
        self._current_state = effective_state
        if state_changed or dock_changed:
            self._refresh_sprite()

        # Bubble expiry (paused while mouse hovered)
        if (
            self._bubble_visible
            and not self._bubble_streaming
            and not self._hovered
            and now_mono >= self._bubble_expires_at
        ):
            self._bubble_visible = False
            self.bubbleChanged.emit()

        # Periodic Win32 global cursor hit-test (recovers mouse input when WS_EX_TRANSPARENT is active)
        if self._pet_hwnd and self._visible and not self._fullscreen_hidden and (now_mono - self._last_cursor_check_mono) >= 0.05:
            self._last_cursor_check_mono = now_mono
            self._sync_win32_pointer_state()

        # Periodic position save
        if now_mono - self._last_save_pos_ts >= 15.0 and not self.physics.dragging:
            self._last_save_pos_ts = now_mono
            if (
                self.config.window.last_x is None
                or abs(self.config.window.last_x - self.physics.x) > 4.0
                or abs((self.config.window.last_y or 0.0) - self.physics.y) > 4.0
            ):
                self.config.window.last_x = round(self.physics.x, 1)
                self.config.window.last_y = round(self.physics.y, 1)
                self.config.window.docked_side = self._docked_side.value
                try:
                    self.config_store.save(self.config)
                except OSError:
                    pass

    def _on_monitor_tick(self) -> None:
        prev_payload = self._monitor_snapshot.to_dict()
        prev_payload.pop("updated_at", None)
        snap = self.monitor_watcher.poll(facing_right=(self._facing_sign >= 0))
        self._monitor_snapshot = snap
        if snap.active_state != PetState.IDLE.value:
            self._last_activity_ts = time.monotonic()
            if self._sleeping:
                self._sleeping = False
        curr_payload = snap.to_dict()
        curr_payload.pop("updated_at", None)
        if curr_payload != prev_payload:
            self.monitorChanged.emit()
            if snap.bubble_text and not self._chat_busy and snap.active_state != PetState.IDLE.value:
                self._show_bubble(snap.bubble_text, duration_sec=6.0)
                if snap.big_job and snap.active_state == PetState.PROUD.value:
                    self.trayNotifyRequested.emit("WallsPet · 任务大功告成", snap.bubble_text)

    def _on_housekeeping_tick(self) -> None:
        # Refresh work areas in case monitors changed
        self._work_areas = qt_screens_to_work_areas()

        # Re-sync Win32 pointer/yield state via single source of truth
        if self._pet_hwnd and self._visible and not self._fullscreen_hidden:
            self._sync_win32_pointer_state()

        # Check fullscreen auto-hide
        if self.config.window.hide_on_fullscreen:
            fs = is_foreground_fullscreen({self._pet_hwnd} if self._pet_hwnd else None)
            if fs != self._fullscreen_hidden:
                self._fullscreen_hidden = fs
                self.visualChanged.emit()
        elif self._fullscreen_hidden:
            self._fullscreen_hidden = False
            self.visualChanged.emit()

        # Poll reminders
        due = self.reminder_store.poll_due()
        if due:
            for item in due:
                msg = f"⏰ 提醒喵：{item.message}"
                self._set_temp_state(PetState.ASKING, duration_sec=8.0)
                self._show_bubble(msg, duration_sec=12.0)
                self.trayNotifyRequested.emit("WallsPet 定时提醒", item.message)
            self.remindersChanged.emit()

    def _on_quota_tick(self) -> None:
        busy = self._monitor_snapshot.active_state != PetState.IDLE.value or self._chat_busy
        self._schedule_quota_poll(force=False, busy=busy)

    def _schedule_quota_poll(self, force: bool = False, provider: str = "", busy: bool = False) -> None:
        with self._quota_lock:
            if self._quota_inflight:
                return
            self._quota_inflight = True

        def _worker() -> None:
            try:
                if force:
                    snap = self.quota_manager.refresh_now(provider or None)
                else:
                    snap = self.quota_manager.poll(busy=busy)
                self._sigQuotaReady.emit(snap)
            except Exception:
                pass
            finally:
                with self._quota_lock:
                    self._quota_inflight = False

        self._executor.submit(_worker)

    def _on_quota_ready(self, snap: DualQuotaSnapshot) -> None:
        was_low = self._quota_snapshot.any_low
        self._quota_snapshot = snap
        self.quotaChanged.emit()
        if snap.gpt.reset_celebration:
            self._set_temp_state(PetState.PROUD, duration_sec=5.0)
            self._show_bubble("✦ GPT Codex 额度提前满血重置啦喵！", duration_sec=7.0)
        elif snap.any_low and not was_low:
            who = []
            if snap.gemini.low:
                who.append("Gemini")
            if snap.gpt.low:
                who.append("GPT")
            self._show_bubble(f"{' / '.join(who)} 额度快见底了喵…省着点用！", duration_sec=7.0)

    # ------------------------------------------------------------------
    # Thread-safe AI callbacks (Main Qt Thread)
    # ------------------------------------------------------------------
    def _on_chat_delta(self, chunk: str) -> None:
        if not chunk:
            return
        if not self._bubble_streaming:
            self._bubble_text = ""
        self._bubble_text += chunk
        self._bubble_visible = True
        self._bubble_streaming = True
        self._bubble_expires_at = float("inf")
        self.bubbleChanged.emit()

    def _on_chat_done(self, reply: dict[str, Any]) -> None:
        self._chat_busy = False
        content = str(reply.get("content") or "").strip()
        if content:
            self._show_bubble(content, streaming=False)
        else:
            self._bubble_streaming = False
            self.bubbleChanged.emit()
        self.chatChanged.emit()
        self.memoryChanged.emit()
        self.remindersChanged.emit()
        self.usageChanged.emit()

    def _on_chat_error(self, err: str) -> None:
        self._chat_busy = False
        self._set_temp_state(PetState.OOPS, duration_sec=4.0)
        self._show_bubble(err or "喵呜…对话出错了", duration_sec=7.0)
        self.chatChanged.emit()

    def _on_tool_event(self, event: dict[str, Any]) -> None:
        name = str(event.get("name") or "")
        labels = {
            "memory_update": "正在记进小本本喵…",
            "memory_read": "翻翻记忆档案喵…",
            "memory_search": "检索记忆喵…",
            "reminder_set": "定好闹钟啦喵！",
            "capture_screen": "偷偷看一眼屏幕喵…",
        }
        if name in labels:
            self._show_bubble(labels[name], duration_sec=3.0)

    def _on_pet_action(self, action: dict[str, Any]) -> None:
        kind = str(action.get("kind") or "")
        if kind == "act":
            st_raw = str(action.get("state") or "")
            dur = float(action.get("duration_sec") or 3.5)
            try:
                self._set_temp_state(PetState(st_raw), duration_sec=dur)
            except ValueError:
                pass
        elif kind == "move":
            target = str(action.get("target") or "center").lower()
            area = self._current_screen_area()
            if target == "left":
                tx = area.left + 80.0
            elif target == "right":
                tx = area.right - self.physics.width - 80.0
            else:
                tx = area.left + (area.width - self.physics.width) * 0.5
            self._begin_walk(tx)
        elif kind == "say":
            txt = str(action.get("text") or "")
            if txt:
                self._show_bubble(txt)

    # ------------------------------------------------------------------
    # Qt Properties for QML
    # ------------------------------------------------------------------
    @Property(float, notify=windowGeometryChanged)
    def windowX(self) -> float:
        return round(self.physics.x - self._margin_side)

    @Property(float, notify=windowGeometryChanged)
    def windowY(self) -> float:
        return round(self.physics.y - self._margin_top)

    @Property(float, notify=settingsChanged)
    def windowWidth(self) -> float:
        return round(self.physics.width + self._margin_side * 2.0)

    @Property(float, notify=settingsChanged)
    def windowHeight(self) -> float:
        return round(self.physics.height + self._margin_top + self._margin_bottom)

    @Property(float, notify=settingsChanged)
    def marginTop(self) -> float:
        return self._margin_top

    @Property(float, notify=settingsChanged)
    def marginSide(self) -> float:
        return self._margin_side

    @Property(float, notify=settingsChanged)
    def marginBottom(self) -> float:
        return self._margin_bottom

    @Property(float, notify=settingsChanged)
    def bodyWidth(self) -> float:
        return self.physics.width

    @Property(float, notify=settingsChanged)
    def bodyHeight(self) -> float:
        return self.physics.height

    @Property(str, notify=visualChanged)
    def currentState(self) -> str:
        return self._current_state.value

    @Property(str, notify=visualChanged)
    def spriteUrl(self) -> str:
        return self._sprite_url

    @Property(str, notify=visualChanged)
    def prevSpriteUrl(self) -> str:
        return self._prev_sprite_url

    @Property(int, notify=visualChanged)
    def crossfadeNonce(self) -> int:
        return self._crossfade_nonce

    @Property(float, notify=visualChanged)
    def spriteAnchorX(self) -> float:
        return self._sprite_anchor_x

    @Property(str, notify=visualChanged)
    def dockedSide(self) -> str:
        return self._docked_side.value

    @Property(float, notify=visualChanged)
    def dockProgress(self) -> float:
        return self._dock_progress

    @Property(bool, notify=visualChanged)
    def petVisible(self) -> bool:
        return self._visible and not self._fullscreen_hidden

    @Property(bool, notify=visualChanged)
    def yieldActive(self) -> bool:
        return self._yield_active

    @Property(bool, notify=visualChanged)
    def hovered(self) -> bool:
        return self._hovered

    @Property(bool, notify=visualChanged)
    def sleeping(self) -> bool:
        return self._sleeping

    @Property(float, notify=transformChanged)
    def facingSign(self) -> float:
        return self._facing_sign

    @Property(float, notify=transformChanged)
    def scaleX(self) -> float:
        return self._scale_x

    @Property(float, notify=transformChanged)
    def scaleY(self) -> float:
        return self._scale_y

    @Property(float, notify=transformChanged)
    def angle(self) -> float:
        return self._angle

    @Property(float, notify=transformChanged)
    def transX(self) -> float:
        return self._trans_x

    @Property(float, notify=transformChanged)
    def transY(self) -> float:
        return self._trans_y

    @Property(bool, notify=walkChanged)
    def walking(self) -> bool:
        return self._walking

    @Property("QVariantMap", notify=walkChanged)
    def chibiKinematics(self) -> dict[str, Any]:
        return dict(self._chibi_kinematics)

    @Property("QVariantMap", notify=walkChanged)
    def stdKinematics(self) -> dict[str, Any]:
        return dict(self._std_kinematics)

    @Property("QVariantMap", notify=settingsChanged)
    def walkRigUrls(self) -> dict[str, Any]:
        return dict(self.catalog.walk_rig_urls(self._style_enum()))

    @Property("QVariantMap", notify=settingsChanged)
    def walkRigPivots(self) -> dict[str, Any]:
        raw = self.catalog.walk_rig_pivots(self._style_enum())
        return {k: {"x": float(v[0]), "y": float(v[1])} for k, v in raw.items()}

    @Property(str, notify=settingsChanged)
    def styleMode(self) -> str:
        return self.config.window.style_mode

    @Property(float, notify=settingsChanged)
    def petScale(self) -> float:
        return float(self.config.window.scale)

    @Property(float, notify=settingsChanged)
    def textScale(self) -> float:
        return float(self.config.window.text_scale)

    @Property(float, notify=settingsChanged)
    def petOpacity(self) -> float:
        return float(self.config.window.opacity)

    @Property(float, notify=windowGeometryChanged)
    def screenLeftLocal(self) -> float:
        return round(self._current_screen_area().left - self.windowX)

    @Property(float, notify=windowGeometryChanged)
    def screenRightLocal(self) -> float:
        return round(self._current_screen_area().right - self.windowX)

    @Property(float, notify=windowGeometryChanged)
    def screenTopLocal(self) -> float:
        return round(self._current_screen_area().top - self.windowY)

    @Property(float, notify=windowGeometryChanged)
    def screenBottomLocal(self) -> float:
        return round(self._current_screen_area().bottom - self.windowY)

    @Property(bool, notify=windowGeometryChanged)
    def nearLeftEdge(self) -> bool:
        area = self._current_screen_area()
        return (self.physics.x - area.left) < 115.0

    @Property(bool, notify=windowGeometryChanged)
    def nearRightEdge(self) -> bool:
        area = self._current_screen_area()
        return (area.right - (self.physics.x + self.physics.width)) < 115.0

    @Property(bool, notify=windowGeometryChanged)
    def nearTopEdge(self) -> bool:
        area = self._current_screen_area()
        return (self.physics.y - area.top) < 155.0

    @Property(bool, notify=windowGeometryChanged)
    def nearBottomEdge(self) -> bool:
        area = self._current_screen_area()
        return (area.bottom - (self.physics.y + self.physics.height)) < 90.0

    @Property(bool, notify=quotaPopupChanged)
    def quotaPopupVisible(self) -> bool:
        return self._quota_popup_visible

    @Property(float, notify=quotaPopupChanged)
    def quotaPopupX(self) -> float:
        return self._quota_popup_x

    @Property(float, notify=quotaPopupChanged)
    def quotaPopupY(self) -> float:
        return self._quota_popup_y

    @Property(bool, notify=settingsChanged)
    def alwaysOnTop(self) -> bool:
        return bool(self.config.window.always_on_top)

    @Property(bool, notify=settingsChanged)
    def showAura(self) -> bool:
        return bool(self.config.window.show_aura)

    @Property(str, notify=settingsChanged)
    def petName(self) -> str:
        return self.config.window.pet_name

    @Property(str, notify=settingsChanged)
    def activeAIProvider(self) -> str:
        return self.config.ai.active_provider

    @Property("QVariantMap", notify=settingsChanged)
    def configDict(self) -> dict[str, Any]:
        return self.config.to_dict()

    @Property(str, notify=monitorChanged)
    def monitorState(self) -> str:
        return self._monitor_snapshot.active_state

    @Property("QVariantList", notify=monitorChanged)
    def sessionCards(self) -> list[dict[str, Any]]:
        return [s.to_dict() for s in self._monitor_snapshot.sessions]

    @Property(bool, notify=monitorChanged)
    def bigJob(self) -> bool:
        return bool(self._monitor_snapshot.big_job)

    @Property("QVariantList", notify=quotaChanged)
    def quotaBars(self) -> list[dict[str, Any]]:
        if self.config.quota.show_merged_hud:
            bars = self._quota_snapshot.merged_bars
        else:
            bars = self._quota_snapshot.gemini.bars
        return [b.to_dict() for b in bars]

    @Property("QVariantMap", notify=quotaChanged)
    def geminiQuota(self) -> dict[str, Any]:
        return self._quota_snapshot.gemini.to_dict()

    @Property("QVariantMap", notify=quotaChanged)
    def gptQuota(self) -> dict[str, Any]:
        return self._quota_snapshot.gpt.to_dict()

    @Property(bool, notify=quotaChanged)
    def anyQuotaLow(self) -> bool:
        return bool(self._quota_snapshot.any_low)

    @Property(bool, notify=settingsChanged)
    def quotaBarStyle(self) -> bool:
        return bool(self.config.quota.bar_style)

    @Property(str, notify=bubbleChanged)
    def bubbleText(self) -> str:
        return self._bubble_text

    @Property(bool, notify=bubbleChanged)
    def bubbleVisible(self) -> bool:
        return self._bubble_visible

    @Property(bool, notify=bubbleChanged)
    def bubbleStreaming(self) -> bool:
        return self._bubble_streaming

    @Property(float, notify=settingsChanged)
    def bubbleSpeed(self) -> float:
        return float(self.config.ai.bubble_speed)

    @Property(bool, notify=chatChanged)
    def chatBusy(self) -> bool:
        return self._chat_busy

    @Property("QVariantList", notify=chatChanged)
    def chatHistory(self) -> list[dict[str, Any]]:
        return [m.to_dict() for m in getattr(self.chat_engine, "history", [])]

    @Property(str, notify=chatChanged)
    def attachedScreenshotPath(self) -> str:
        return self._attached_screenshot_path

    @Property(str, notify=memoryChanged)
    def partnerMemory(self) -> str:
        return self.memory_store.read_partner()

    @Property("QVariantList", notify=memoryChanged)
    def memoryFiles(self) -> list[str]:
        return self.memory_store.list_files()

    @Property("QVariantList", notify=memoryChanged)
    def memoryGitLog(self) -> list[dict[str, Any]]:
        return self.memory_store.git_log(limit=25)

    @Property("QVariantList", notify=remindersChanged)
    def reminders(self) -> list[dict[str, Any]]:
        return [r.to_dict() for r in self.reminder_store.list_reminders(include_fired=False)]

    @Property("QVariantMap", notify=hooksChanged)
    def hookStatus(self) -> dict[str, Any]:
        return dict(self._hook_status)

    @Property("QVariantMap", notify=usageChanged)
    def usageSummary(self) -> dict[str, Any]:
        return self.usage_ledger.summary(days=30)

    @Property("QVariantList", notify=usageChanged)
    def usageRecent(self) -> list[dict[str, Any]]:
        return [r.to_dict() for r in self.usage_ledger.recent(limit=30)]

    @Property(str, constant=True)
    def profileStandeeUrl(self) -> str:
        p = self.catalog.assets_dir / "Profile" / "gemini_standee.png"
        return p.resolve().as_uri() if p.exists() else ""

    # ------------------------------------------------------------------
    # Slots callable from QML
    # ------------------------------------------------------------------
    @Slot(QObject)
    def attachPetWindow(self, window: QObject) -> None:
        if self._window_geometry is None:
            self._window_geometry = PetWindowGeometry(window)

    @Slot(int)
    def registerPetWindowHandle(self, hwnd: int) -> None:
        self._pet_hwnd = int(hwnd)
        if self._pet_hwnd:
            set_window_topmost(self._pet_hwnd, self.config.window.always_on_top)

    def _set_click_through(self, enabled: bool) -> None:
        # A DPI transition can briefly drop QML hover while the pointer is still
        # grabbed. Never revoke mouse input from an in-progress drag.
        enabled = bool(enabled) and not self.physics.dragging
        if enabled != self._click_through_active:
            self._click_through_active = enabled
            self.inputChanged.emit()

    @Property(bool, notify=inputChanged)
    def clickThroughActive(self) -> bool:
        return self._click_through_active

    @Slot(bool)
    def setInteractiveHit(self, hit: bool) -> None:
        self._interactive_hit = bool(hit)
        self._set_click_through(
            self._yield_active or not (self._interactive_hit or self._cursor_over)
        )

    @Slot(bool)
    def setHovered(self, hovered: bool) -> None:
        hovered = bool(hovered)
        if hovered != self._hovered:
            self._hovered = hovered
            self.physics.set_peeking(hovered)
            self._refresh_sprite()
            self.visualChanged.emit()

    def _resolve_drag_cursor(self, fallback_x: float, fallback_y: float) -> tuple[float, float]:
        """Prefer OS logical QCursor.pos() on live desktop to eliminate cross-DPI moving-window jitter."""
        if self._pet_hwnd:
            try:
                pos = QCursor.pos()
                return (float(pos.x()), float(pos.y()))
            except Exception:
                pass
        return (float(fallback_x), float(fallback_y))

    @Slot(float, float)
    def beginDrag(self, globalX: float, globalY: float) -> None:
        self._last_activity_ts = time.monotonic()
        gx, gy = self._resolve_drag_cursor(globalX, globalY)
        self.physics.begin_drag(gx, gy)
        self._set_click_through(False)

    @Slot(float, float)
    def dragMove(self, globalX: float, globalY: float) -> None:
        gx, gy = self._resolve_drag_cursor(globalX, globalY)
        self.physics.drag_to(gx, gy)

    @Slot(float, float)
    def endDrag(self, globalX: float, globalY: float) -> None:
        gx, gy = self._resolve_drag_cursor(globalX, globalY)
        self.physics.drag_to(gx, gy)
        impulse = self.physics.release_drag(self._work_areas)
        if impulse.intensity > 0.35:
            self._set_temp_state(PetState.SURPRISED, duration_sec=1.5)
            self._show_bubble("喵呀！飞起来啦！", duration_sec=2.5)

    @Slot(float, float)
    def toggleQuotaPopup(self, popupW: float = 340.0, popupH: float = 170.0) -> None:
        if self._quota_popup_visible:
            self.hideQuotaPopup()
        else:
            self.showQuotaPopup(popupW, popupH)

    @Slot(float, float)
    def showQuotaPopup(self, popupW: float = 340.0, popupH: float = 170.0) -> None:
        self._quota_popup_w = max(180.0, float(popupW or 340.0))
        self._quota_popup_h = max(80.0, float(popupH or 170.0))
        self._quota_popup_x, self._quota_popup_y = self.compute_quota_popup_pos(
            self._quota_popup_w, self._quota_popup_h
        )
        self._quota_popup_visible = True
        self.quotaPopupChanged.emit()
        self.refreshQuota("")

    @Slot()
    def hideQuotaPopup(self) -> None:
        if self._quota_popup_visible:
            self._quota_popup_visible = False
            self.quotaPopupChanged.emit()

    @Slot(float, float)
    def repositionQuotaPopup(self, popupW: float, popupH: float) -> None:
        self._quota_popup_w = max(180.0, float(popupW or 340.0))
        self._quota_popup_h = max(80.0, float(popupH or 170.0))
        if self._quota_popup_visible:
            self._sync_quota_popup_position()

    @Slot()
    def patPet(self) -> None:
        self._last_activity_ts = time.monotonic()
        if self._sleeping:
            self._sleeping = False
            self._set_temp_state(PetState.HAPPY, duration_sec=3.0)
            self._show_bubble("唔…睡饱醒来啦喵！", duration_sec=4.0)
            self.visualChanged.emit()
            return
        calmed = self.physics.coax()
        if calmed is not None:
            self._set_temp_state(calmed, duration_sec=3.5)
            self._show_bubble(self._pick_line(calmed.value), duration_sec=4.0)
        else:
            self.physics.poke(strength=0.65, direction=1.0)
            self._set_temp_state(PetState.PAT, duration_sec=3.0)
            self._show_bubble(self._pick_line("pat"), duration_sec=4.0)

    @Slot(float)
    def pokePet(self, direction: float = 1.0) -> None:
        self._last_activity_ts = time.monotonic()
        self.physics.poke(strength=1.35, direction=direction or 1.0)
        self._set_temp_state(PetState.SURPRISED, duration_sec=2.5)
        self._show_bubble(self._pick_line("surprised"), duration_sec=3.5)

    @Slot()
    def toggleStyleMode(self) -> None:
        next_mode = (
            PetStyleMode.STANDARD.value
            if self.config.window.style_mode == PetStyleMode.CHIBI.value
            else PetStyleMode.CHIBI.value
        )
        self.updateConfig({"window": {"style_mode": next_mode}})

    @Slot()
    def toggleSleep(self) -> None:
        self._sleeping = not self._sleeping
        self._last_activity_ts = time.monotonic()
        if self._sleeping:
            self._show_bubble("晚安喵…Zzz", duration_sec=3.5)
        else:
            self._set_temp_state(PetState.HAPPY, duration_sec=2.5)
            self._show_bubble("早安喵！充满星光能量✦", duration_sec=3.5)
        self.visualChanged.emit()
        self._refresh_sprite()

    @Slot()
    def toggleFloat(self) -> None:
        self._floating = not self._floating
        self._last_activity_ts = time.monotonic()
        if self._floating:
            self._show_bubble("反——重——力——喵～✦", duration_sec=3.5)
        self.visualChanged.emit()

    def _begin_walk(self, target: float) -> None:
        self._last_activity_ts = time.monotonic()
        self._sleeping = False
        self._floating = False
        self._override_state = None
        self.physics.dock.undock()
        self.physics.walk.set_target(target)
        self.visualChanged.emit()

    @Slot()
    def triggerRoam(self) -> None:
        area = self._current_screen_area()
        target = random.uniform(area.left + 80.0, max(area.left + 120.0, area.right - self.physics.width - 80.0))
        self._begin_walk(target)

    @Slot()
    def resetPosition(self) -> None:
        area = self._work_areas[0]
        self.physics.dock.undock()
        self.physics.throw.active = False
        self.physics.walk.stop()
        self.physics.x = area.right - self.physics.width - 48.0
        self.physics.y = area.bottom - self.physics.height
        self.windowGeometryChanged.emit()

    @Slot()
    def dismissBubble(self) -> None:
        self._bubble_visible = False
        self._bubble_streaming = False
        self.bubbleChanged.emit()

    @Slot(int)
    def openConsole(self, tabIndex: int = 0) -> None:
        self.consoleRequested.emit(int(tabIndex))

    @Slot()
    def hidePet(self) -> None:
        self._visible = False
        self.hideQuotaPopup()
        self.visualChanged.emit()

    @Slot()
    def showPet(self) -> None:
        self._visible = True
        self._fullscreen_hidden = False
        self.visualChanged.emit()

    @Slot()
    def quitApp(self) -> None:
        self.quitRequested.emit()

    @Slot(str)
    def refreshQuota(self, provider: str = "") -> None:
        self._schedule_quota_poll(force=True, provider=provider)

    @Slot()
    def refreshHooks(self) -> None:
        self._hook_status = self._safe_hook_status()
        self.hooksChanged.emit()

    @Slot(str, result=bool)
    def installHook(self, target: str) -> bool:
        try:
            self.hook_installer.install(target)
            self.refreshHooks()
            self._show_bubble(f"已接入 {target} 监控钩子喵✦", duration_sec=4.0)
            return True
        except Exception as exc:
            self._show_bubble(f"接入 {target} 失败：{exc}", duration_sec=5.0)
            return False

    @Slot(str, result=bool)
    def uninstallHook(self, target: str) -> bool:
        try:
            self.hook_installer.uninstall(target)
            self.refreshHooks()
            self._show_bubble(f"已撤销 {target} 监控钩子喵", duration_sec=4.0)
            return True
        except Exception as exc:
            self._show_bubble(f"撤销 {target} 失败：{exc}", duration_sec=5.0)
            return False

    def _capture_current_screen(self, *, save_dir=None):
        image = capture_pet_monitor(self.physics.x, self.physics.y,
                                    self.physics.width, self.physics.height)
        return capture_screen_jpeg(save_dir=save_dir, image=image)

    def _capture_from_worker(self, *, save_dir=None):
        if QThread.currentThread() == self.thread():
            return self._capture_current_screen(save_dir=save_dir)
        request = {"ready": threading.Event(), "save_dir": save_dir, "cancelled": False}
        self._sigScreenshotRequest.emit(request)
        if not request["ready"].wait(10):
            request["cancelled"] = True
            raise RuntimeError("桌面截图超时，请稍后重试")
        if "error" in request:
            raise request["error"]
        return request["result"]

    @Slot(object)
    def _on_screenshot_request(self, request):
        if request["cancelled"]:
            return
        try:
            request["result"] = self._capture_current_screen(save_dir=request["save_dir"])
        except Exception as exc:
            request["error"] = exc
        finally:
            request["ready"].set()

    @Slot(result=str)
    def captureScreenshotForChat(self) -> str:
        try:
            save_dir = self.data_dir / "captures"
            save_dir.mkdir(parents=True, exist_ok=True)
            data, saved = self._capture_current_screen(save_dir=save_dir)
            self._attached_screenshot_bytes = data
            self._attached_screenshot_path = saved.resolve().as_uri() if saved else ""
            self.chatChanged.emit()
            self._show_bubble("已截取我所在的屏幕，输入问题一起发给我喵✦", duration_sec=3.5)
            return self._attached_screenshot_path
        except Exception as exc:
            self._show_bubble(f"截屏失败：{exc}", duration_sec=4.0)
            return ""

    @Slot()
    def clearAttachedScreenshot(self) -> None:
        self._attached_screenshot_bytes = None
        self._attached_screenshot_path = ""
        self.chatChanged.emit()

    @Slot(str, bool)
    def sendChat(self, message: str, includeScreenshot: bool = False) -> None:
        text = (message or "").strip()
        if not text or self._chat_busy:
            return
        self._last_activity_ts = time.monotonic()
        self._sleeping = False

        images: list[bytes] = []
        if self._attached_screenshot_bytes is not None:
            images.append(self._attached_screenshot_bytes)
            self._attached_screenshot_bytes = None
            self._attached_screenshot_path = ""
        elif includeScreenshot and self.config.ai.screen_vision_enabled:
            try:
                raw, _ = self._capture_current_screen()
                images.append(raw)
            except Exception:
                pass

        self._chat_busy = True
        self._show_bubble("思考中喵…", streaming=True)
        self.chatChanged.emit()

        quota_ctx = f"Gemini: {self._quota_snapshot.gemini.text or '未知'} | GPT: {self._quota_snapshot.gpt.text or '未知'}"
        monitor_ctx = f"活跃状态: {self._monitor_snapshot.active_state}, 会话数: {len(self._monitor_snapshot.sessions)}"

        def _worker() -> None:
            try:
                reply = self.chat_engine.chat(
                    text,
                    on_delta=lambda d: self._sigChatDelta.emit(d),
                    on_tool_event=lambda ev: self._sigToolEvent.emit(ev),
                    image_bytes_list=images or None,
                    quota_context=quota_ctx,
                    monitor_context=monitor_ctx,
                )
                self._sigChatDone.emit(reply.to_dict())
            except Exception as exc:
                self._sigChatError.emit(f"对话出错喵：{exc}")

        self._executor.submit(_worker)

    @Slot()
    def clearChatHistory(self) -> None:
        self.chat_engine.clear_history()
        self.chatChanged.emit()

    @Slot(str, result=str)
    def readMemoryFile(self, relPath: str) -> str:
        try:
            return self.memory_store.read_file(relPath)
        except Exception as exc:
            return f"读取失败：{exc}"

    @Slot(str, result=bool)
    def savePartnerMemory(self, content: str) -> bool:
        try:
            self.memory_store.write_partner(content)
            self.memoryChanged.emit()
            return True
        except Exception:
            return False

    @Slot(str, str, result=bool)
    def saveTopicMemory(self, topicName: str, content: str) -> bool:
        try:
            self.memory_store.write_topic(topicName, content)
            self.memoryChanged.emit()
            return True
        except Exception:
            return False

    @Slot(str, result="QVariantList")
    def searchMemory(self, query: str) -> list[dict[str, Any]]:
        try:
            return self.memory_store.search(query)
        except Exception:
            return []

    @Slot(str, result=bool)
    def rollbackMemory(self, commitHash: str) -> bool:
        try:
            ok = self.memory_store.rollback(commitHash)
            self.memoryChanged.emit()
            return bool(ok)
        except Exception:
            return False

    @Slot()
    def refreshMemory(self) -> None:
        self.memoryChanged.emit()

    @Slot(str, float, str, bool, result=bool)
    def addReminder(self, message: str, inMinutes: float = 0.0, atTime: str = "", daily: bool = False) -> bool:
        try:
            self.reminder_store.add_reminder(
                message=message,
                in_minutes=inMinutes if inMinutes > 0 else None,
                at_time=atTime.strip() or None,
                daily=bool(daily),
            )
            self.remindersChanged.emit()
            self._show_bubble(f"记下提醒啦喵：{message}", duration_sec=3.5)
            return True
        except Exception as exc:
            self._show_bubble(f"添加提醒失败：{exc}", duration_sec=4.0)
            return False

    @Slot(str, result=bool)
    def cancelReminder(self, reminderId: str) -> bool:
        ok = self.reminder_store.cancel_reminder(reminderId)
        self.remindersChanged.emit()
        return bool(ok)

    @Slot()
    def refreshReminders(self) -> None:
        self.remindersChanged.emit()

    @Slot()
    def refreshUsage(self) -> None:
        self.usageChanged.emit()

    @Property(bool, constant=True)
    def startupSupported(self) -> bool:
        return self.startup_manager.supported

    @Property(bool, notify=startupChanged)
    def startupEnabled(self) -> bool:
        return self._startup_enabled

    @Property(str, notify=startupChanged)
    def startupError(self) -> str:
        return self._startup_error

    @Slot()
    def refreshStartupStatus(self) -> None:
        try:
            self._startup_enabled = self.startup_manager.is_enabled()
            self._startup_error = ""
        except OSError as exc:
            self._startup_error = str(exc)
        self.startupChanged.emit()

    @Slot(bool, result=bool)
    def setStartupEnabled(self, enabled: bool) -> bool:
        try:
            self.startup_manager.set_enabled(bool(enabled))
            self.refreshStartupStatus()
            return self._startup_enabled == bool(enabled)
        except OSError as exc:
            self._startup_error = str(exc)
            self.startupChanged.emit()
            return False

    @Slot(result=bool)
    def createDesktopShortcut(self) -> bool:
        try:
            self.startup_manager.create_shortcut()
            self._startup_error = ""
            self.startupChanged.emit()
            return True
        except Exception as exc:
            self._startup_error = f"创建快捷方式失败：{exc}"
            self.startupChanged.emit()
            return False

    @Slot("QVariantMap")
    def updateConfig(self, patch: dict[str, Any]) -> None:
        if not isinstance(patch, dict):
            return
        cur = self.config.to_dict()
        for section in ("window", "quota", "monitor", "ai"):
            if isinstance(patch.get(section), dict):
                cur[section].update(patch[section])
        self.config = AppConfig.from_dict(cur)
        self.config_store.save(self.config)
        self._apply_physics_settings()
        self.quota_manager.settings = self.config.quota
        self.monitor_watcher.big_job_tools = self.config.monitor.big_job_tools
        if self._pet_hwnd:
            set_window_topmost(self._pet_hwnd, self.config.window.always_on_top)
        self._refresh_sprite(force=True)
        self.settingsChanged.emit()
        self.windowGeometryChanged.emit()
        self.quotaChanged.emit()
