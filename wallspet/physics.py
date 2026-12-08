"""Qt-independent desktop-pet motion. Coordinates are sprite top-lefts in pixels.

All step methods discard invalid/negative dt and cap stalls at 50 ms. Work areas
are a union, so a sprite may straddle a shared seam but never a desktop void.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass, field
import math
import random
import time
from typing import Optional

from .contracts import DockSide, PetState, ScreenWorkArea, TransformSnapshot

DRAG_SPRING_K = 220.0
DRAG_SPRING_C = 31.5
SUBSTEP_MAX_PX = 14.0
MAX_DT = 0.05


def clamp(val: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, val))


def _dt(dt: float) -> float:
    return clamp(dt, 0.0, MAX_DT) if math.isfinite(dt) else 0.0


def damp_exp(cur: float, target: float, speed: float, dt: float) -> float:
    return target + (cur - target) * math.exp(-max(0.0, speed) * _dt(dt))


def ease_out_cubic(p: float) -> float:
    return 1.0 - (1.0 - clamp(p, 0.0, 1.0)) ** 3


def smoothstep(p: float) -> float:
    p = clamp(p, 0.0, 1.0)
    return p * p * (3.0 - 2.0 * p)


def soft_clamp_speed(speed: float, max_speed: float = 1950.0) -> float:
    if max_speed <= 0.0:
        return 0.0
    return max_speed * math.tanh(max(0.0, speed) / max_speed)


def spring_step_1d(cur: float, velocity: float, target: float, dt: float,
                   k: float = DRAG_SPRING_K, c: float = DRAG_SPRING_C) -> tuple[float, float]:
    """Exact unit-mass spring solution; stable independent of frame rate."""
    dt = _dt(dt)
    if not dt:
        return cur, velocity
    displacement = cur - target
    discriminant = c * c - 4.0 * k
    if discriminant > 1e-10:
        root = math.sqrt(discriminant)
        r1, r2 = (-c + root) / 2.0, (-c - root) / 2.0
        a = (velocity - r2 * displacement) / (r1 - r2)
        b = displacement - a
        e1, e2 = math.exp(r1 * dt), math.exp(r2 * dt)
        return target + a * e1 + b * e2, r1 * a * e1 + r2 * b * e2
    decay = c / 2.0
    e = math.exp(-decay * dt)
    if abs(discriminant) <= 1e-10:
        b = velocity + decay * displacement
        return target + (displacement + b * dt) * e, (velocity - decay * b * dt) * e
    frequency = math.sqrt(-discriminant) / 2.0
    b = (velocity + decay * displacement) / frequency
    cs, sn = math.cos(frequency * dt), math.sin(frequency * dt)
    offset = displacement * cs + b * sn
    return target + e * offset, e * (-decay * offset + frequency * (b * cs - displacement * sn))


@dataclass(frozen=True)
class ThrowImpulse:
    vx: float = 0.0
    vy: float = 0.0
    amplitude_px: float = 0.0
    raw_speed: float = 0.0
    intensity: float = 0.0


class DragTrailEstimator:
    WINDOW = 0.280
    STALE_CUTOFF = 0.115
    DEAD_ZONE = 450.0

    def __init__(self) -> None:
        self.samples: deque[tuple[float, float, float]] = deque()

    def clear(self) -> None:
        self.samples.clear()

    def add_sample(self, x: float, y: float, mono_time: Optional[float] = None) -> None:
        now = time.monotonic() if mono_time is None else mono_time
        if not all(math.isfinite(v) for v in (x, y, now)):
            return
        if self.samples and now <= self.samples[-1][2]:
            return
        self.samples.append((x, y, now))
        while self.samples and now - self.samples[0][2] > self.WINDOW:
            self.samples.popleft()

    def release(self, mono_time: Optional[float] = None) -> ThrowImpulse:
        now = time.monotonic() if mono_time is None else mono_time
        samples = [p for p in self.samples if 0 <= now - p[2] <= self.WINDOW]
        if len(samples) < 2 or now - samples[-1][2] > self.STALE_CUTOFF:
            return ThrowImpulse()
        # Stationary pointer events must not keep an old flick alive.
        moving = [b[2] for a, b in zip(samples, samples[1:])
                  if math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5]
        if not moving or now - moving[-1] > self.STALE_CUTOFF:
            return ThrowImpulse()
        vx = vy = total = 0.0
        for a, b in zip(samples, samples[1:]):
            duration = b[2] - a[2]
            weight = duration * math.exp(-(now - b[2]) / 0.070)
            vx += (b[0] - a[0]) / duration * weight
            vy += (b[1] - a[1]) / duration * weight
            total += weight
        vx, vy = vx / total, vy / total
        raw = math.hypot(vx, vy)
        amplitude = math.hypot(samples[-1][0] - samples[0][0], samples[-1][1] - samples[0][1])
        if raw <= self.DEAD_ZONE:
            return ThrowImpulse(amplitude_px=amplitude, raw_speed=raw)
        speed = soft_clamp_speed(raw - self.DEAD_ZONE)
        return ThrowImpulse(vx * speed / raw, vy * speed / raw, amplitude, raw, speed / 1950.0)

    release_impulse = release


class SquashSpring:
    def __init__(self, omega: float = 17.5, zeta: float = 0.46) -> None:
        self.omega, self.zeta = omega, zeta
        self.value = self.velocity = 0.0  # positive = vertical stretch

    def trigger_squash(self, depth: float) -> None:
        self.value = -clamp(depth, 0.0, 0.45)
        self.velocity = 0.0

    def trigger_stretch(self, amount: float) -> None:
        self.value = clamp(amount, 0.0, 0.45)
        self.velocity = 0.0

    def trigger_bounce_rebound(self, impact_depth: float) -> None:
        self.trigger_squash(impact_depth)
        self.velocity = clamp(impact_depth, 0.0, 0.45) * self.omega * 0.7

    @property
    def scales(self) -> tuple[float, float]:
        sy = 1.0 + clamp(self.value, -0.45, 0.45)
        return 1.0 / sy, sy

    def step(self, dt: float) -> tuple[float, float]:
        remaining = _dt(dt)
        while remaining > 1e-12:
            h = min(remaining, 1.0 / 240.0)
            self.value, self.velocity = spring_step_1d(
                self.value, self.velocity, 0.0, h, self.omega ** 2, 2 * self.zeta * self.omega)
            remaining -= h
        return self.scales


def landing_squash_depth(impact_vy: float) -> float:
    return 0.06 + 0.15 * clamp((abs(impact_vy) - 300.0) / 1450.0, 0.0, 1.0)


def _merge(intervals: list[tuple[float, float]]) -> list[tuple[float, float]]:
    result: list[tuple[float, float]] = []
    for lo, hi in sorted(intervals):
        if result and lo <= result[-1][1] + 1e-7:
            result[-1] = (result[-1][0], max(hi, result[-1][1]))
        else:
            result.append((lo, hi))
    return result


def _axis_ranges(areas: list[ScreenWorkArea], orth: float, orth_size: float,
                 size: float, horizontal: bool) -> list[tuple[float, float]]:
    """Intersect cross-sections of the union, then erode by sprite size.

    Unlike shrinking monitors separately, this preserves traversable seams.
    """
    rectangles = [(a.left, a.right, a.top, a.bottom) if horizontal else
                  (a.top, a.bottom, a.left, a.right) for a in areas]
    end = orth + orth_size
    cuts = sorted({orth, end} | {v for r in rectangles for v in r[2:] if orth < v < end})
    probes = [(a + b) / 2 for a, b in zip(cuts, cuts[1:])] or [orth]
    result: Optional[list[tuple[float, float]]] = None
    for probe in probes:
        spans = _merge([(lo, hi) for lo, hi, bottom, top in rectangles
                        if bottom - 1e-7 <= probe <= top + 1e-7])
        if result is None:
            result = spans
        else:
            result = _merge([(max(a, c), min(b, d)) for a, b in result for c, d in spans
                             if max(a, c) <= min(b, d)])
    return [(a, b - size) for a, b in (result or []) if b - a >= size - 1e-7]


def _project(x: float, y: float, width: float, height: float,
             areas: list[ScreenWorkArea],
             preferred_area: Optional[ScreenWorkArea] = None) -> tuple[float, float]:
    if not areas:
        return x, y
    if any(lo - 1e-7 <= x <= hi + 1e-7 for lo, hi in _axis_ranges(areas, y, height, width, True)):
        return x, y
    # A dragged sprite must follow its target onto the destination monitor.
    # Choosing the closest point to its lagging spring position can otherwise
    # trap it on the old monitor at a stepped (non-shared) screen edge.
    projection_areas = [preferred_area] if preferred_area is not None else areas
    candidates = [(clamp(x, a.left, max(a.left, a.right - width)),
                   clamp(y, a.top, max(a.top, a.bottom - height))) for a in projection_areas]
    return min(candidates, key=lambda p: (p[0] - x) ** 2 + (p[1] - y) ** 2)


@dataclass
class ThrowStepResult:
    x: float
    y: float
    vx: float
    vy: float
    wall_hit: bool = False
    floor_hit: bool = False
    landed: bool = False
    impact_speed: float = 0.0
    events: list[str] = field(default_factory=list)


class ThrowSimulation:
    GRAVITY = 1560.0
    AIR_DRAG = 0.16
    WALL_RESTITUTION = 0.46
    FLOOR_RESTITUTION = 0.38
    GROUND_FRICTION = 5.4
    SUBSTEP_MAX_PX = SUBSTEP_MAX_PX

    def __init__(self, x: float = 0.0, y: float = 0.0, width: float = 120.0,
                 height: float = 120.0) -> None:
        if width < 0 or height < 0:
            raise ValueError('Sprite dimensions must be nonnegative')
        self.x, self.y, self.width, self.height = x, y, width, height
        self.vx = self.vy = 0.0
        self.active = False
        self.resting = True

    def launch(self, vx: float | ThrowImpulse, vy: float = 0.0) -> None:
        if isinstance(vx, ThrowImpulse):
            vx, vy = vx.vx, vx.vy
        self.vx, self.vy = vx, vy
        self.active, self.resting = True, False

    def step(self, dt: float, work_areas: list[ScreenWorkArea]) -> ThrowStepResult:
        dt = _dt(dt)
        self.x, self.y = _project(self.x, self.y, self.width, self.height, work_areas)
        result = ThrowStepResult(self.x, self.y, self.vx, self.vy)
        if not self.active or not dt:
            return result
        count = min(18, max(1, math.ceil((math.hypot(self.vx, self.vy) + self.GRAVITY * dt) * dt / SUBSTEP_MAX_PX)))
        h = dt / count
        for _ in range(count):
            self.vx *= math.exp(-self.AIR_DRAG * h)
            self.vy = self.vy * math.exp(-self.AIR_DRAG * h) + self.GRAVITY * h
            grounded = False
            for horizontal in (True, False):
                current, velocity = (self.x, self.vx) if horizontal else (self.y, self.vy)
                ranges = _axis_ranges(work_areas, self.y if horizontal else self.x,
                                      self.height if horizontal else self.width,
                                      self.width if horizontal else self.height, horizontal)
                span = next(((a, b) for a, b in ranges if a - 1e-6 <= current <= b + 1e-6), None)
                proposed = current + velocity * h
                if span is not None:
                    proposed = clamp(proposed, *span)
                    hit = (velocity < 0 and current + velocity * h < span[0]) or (velocity > 0 and current + velocity * h > span[1])
                    if hit:
                        impact = abs(velocity)
                        floor = not horizontal and velocity > 0
                        result.impact_speed = max(result.impact_speed, impact)
                        result.wall_hit |= horizontal or not floor
                        result.floor_hit |= floor
                        velocity *= -(self.WALL_RESTITUTION if horizontal else self.FLOOR_RESTITUTION)
                        if floor and impact < 100.0:
                            velocity, grounded = 0.0, True
                elif work_areas:
                    proposed, velocity = current, 0.0
                if horizontal:
                    self.x, self.vx = proposed, velocity
                else:
                    self.y, self.vy = proposed, velocity
            if grounded:
                self.vx *= math.exp(-self.GROUND_FRICTION * h)
                if abs(self.vx) < 8.0:
                    self.vx = self.vy = 0.0
                    self.active, self.resting = False, True
                    result.landed = True
                    break
        result.x, result.y, result.vx, result.vy = self.x, self.y, self.vx, self.vy
        result.events = [name for name in ('wall_hit', 'floor_hit', 'landed') if getattr(result, name)]
        if result.impact_speed:
            result.events.append('impact_speed')
        return result


class PokeTiltSpring:
    def __init__(self) -> None:
        self.angle = self.velocity = 0.0

    def poke(self, strength: float = 1.0, direction: float = 1.0) -> None:
        self.velocity += clamp(strength, 0.0, 3.0) * (1 if direction >= 0 else -1) * 110.0

    trigger = poke

    def step(self, dt: float) -> float:
        self.angle, self.velocity = spring_step_1d(self.angle, self.velocity, 0.0, dt, 144.0, 8.0)
        return self.angle


def flight_tilt(vx: float, vy: float) -> float:
    return clamp(vx / 1950.0 * 32.0 + math.atan2(vx, max(350.0, abs(vy))) * 8.0, -42.0, 42.0)


class ShakeRageTracker:
    """Two fast reversals per level in a rolling 1.2 s agitation window."""
    def __init__(self) -> None:
        self.level = 0
        self.state: Optional[PetState] = None
        self._last: Optional[tuple[float, float]] = None
        self._direction = 0
        self._reversals: deque[float] = deque()
        self._age = 0.0

    def begin_drag(self) -> None:
        self._last = None
        self._direction = 0
        self._reversals.clear()

    def add_sample(self, x: float, mono_time: Optional[float] = None) -> Optional[PetState]:
        now = time.monotonic() if mono_time is None else mono_time
        if not math.isfinite(x) or not math.isfinite(now):
            return self.state
        if self._last is not None:
            previous, stamp = self._last
            elapsed, dx = now - stamp, x - previous
            if elapsed <= 0:
                return self.state
            while self._reversals and now - self._reversals[0] > 1.2:
                self._reversals.popleft()
            if abs(dx) >= 12.0 and abs(dx) / elapsed >= 500.0:
                direction = 1 if dx > 0 else -1
                if self._direction and direction != self._direction:
                    self._reversals.append(now)
                    level = min(4, (len(self._reversals) + 1) // 2)
                    if level > self.level:
                        self.level, self._age = level, 0.0
                        self.state = (None, PetState.ANNOYED, PetState.PUFFED, PetState.DIZZY, PetState.REDHOT)[level]
                self._direction = direction
            elif elapsed > 0.2:
                self._direction = 0
        self._last = (x, now)
        return self.state

    def step(self, dt: float) -> Optional[PetState]:
        self._age += _dt(dt)
        if self.state == PetState.REDHOT and self._age >= 1.0:
            self.state, self._age = PetState.SULK, 0.0
        elif self.state == PetState.COAXED and self._age >= 0.65:
            self.state, self.level, self._age = PetState.FORGIVEN, 0, 0.0
        elif self.state == PetState.FORGIVEN and self._age >= 1.2:
            self.state = None
        return self.state

    def coax(self) -> Optional[PetState]:
        if self.state is not None or self.level:
            self.level = max(0, self.level - 2)
            self.state = PetState.FORGIVEN if self.state == PetState.COAXED else PetState.COAXED
            self._age = 0.0
            self.begin_drag()
        return self.state


def active_work_area(
    x: float,
    y: float,
    width: float,
    height: float,
    work_areas: list[ScreenWorkArea],
) -> Optional[ScreenWorkArea]:
    """Return the monitor work area containing the pet center, or the nearest one."""
    if not work_areas:
        return None
    cx = x + width * 0.5
    cy = y + height * 0.5
    for area in work_areas:
        if area.left <= cx <= area.right and area.top <= cy <= area.bottom:
            return area
    return min(
        work_areas,
        key=lambda a: (
            (clamp(cx, a.left, a.right) - cx) ** 2
            + (clamp(cy, a.top, a.bottom) - cy) ** 2
        ),
    )


def _edge_is_exposed(
    area: ScreenWorkArea,
    edge_x: float,
    y0: float,
    y1: float,
    work_areas: list[ScreenWorkArea],
    side: DockSide,
) -> bool:
    """Return True if a monitor's vertical edge is NOT shared with an adjacent monitor at [y0, y1]."""
    for other in work_areas:
        if other is area:
            continue
        adj_x = other.right if side == DockSide.LEFT else other.left
        if abs(adj_x - edge_x) <= 2.0:
            overlap = min(y1, other.bottom) - max(y0, other.top)
            if overlap > 8.0:
                return False
    return True


class DockController:
    THRESHOLD = 24.0
    DURATION = 0.34

    def __init__(self) -> None:
        self.side = DockSide.NONE
        self.dock_progress = 0.0
        self.peeking = False
        self.dock_target_x: Optional[float] = None
        self._elapsed = 0.0

    @property
    def docked_side(self) -> DockSide:
        return self.side

    def release(self, x: float, y: float, width: float, height: float,
                work_areas: list[ScreenWorkArea]) -> DockSide:
        self.undock()
        if not work_areas:
            return self.side
        candidates: list[tuple[float, DockSide, float]] = []
        for a in work_areas:
            v_overlap = min(y + height, a.bottom) - max(y, a.top)
            if v_overlap < min(height, a.height) * 0.5:
                continue
            y0 = max(y, a.top)
            y1 = min(y + height, a.bottom)
            if _edge_is_exposed(a, a.left, y0, y1, work_areas, DockSide.LEFT):
                candidates.append((abs(x - a.left), DockSide.LEFT, a.left))
            if _edge_is_exposed(a, a.right, y0, y1, work_areas, DockSide.RIGHT):
                candidates.append((abs((x + width) - a.right), DockSide.RIGHT, a.right - width))
        if candidates:
            distance, side, target_x = min(candidates, key=lambda item: item[0])
            if distance <= self.THRESHOLD:
                self.side = side
                self.dock_target_x = target_x
        return self.side

    def set_peeking(self, peeking: bool) -> None:
        self.peeking = bool(peeking) and self.side != DockSide.NONE

    def undock(self) -> None:
        self.side, self.dock_progress = DockSide.NONE, 0.0
        self.dock_target_x = None
        self.peeking, self._elapsed = False, 0.0

    def step(self, dt: float, working: bool = False, dragging: bool = False) -> float:
        if working or dragging:
            self.undock()
        if self.side != DockSide.NONE:
            self._elapsed += _dt(dt)
            self.dock_progress = ease_out_cubic(self._elapsed / self.DURATION)
        return self.dock_progress


def compute_chibi_walk_kinematics(phase: float, scale: float = 1.0,
                                   blend: float = 1.0, speed_ratio: float = 1.0) -> dict[str, float]:
    b = clamp(blend, 0.0, 1.0)
    s = max(0.0, scale)
    pace = clamp(speed_ratio, 0.0, 2.0)
    p = phase
    lift_l = (0.5 + 0.5 * math.cos(p)) ** 2
    lift_r = (0.5 + 0.5 * math.cos(p + math.pi)) ** 2
    return {key: value * b for key, value in {
        'leg_l_rot': 19.0 * math.sin(p) * pace,
        'leg_l_tx': 4.0 * s * math.sin(p) * pace,
        'leg_l_ty': -7.0 * s * lift_l * pace,
        'leg_r_rot': -19.0 * math.sin(p) * pace,
        'leg_r_tx': -4.0 * s * math.sin(p) * pace,
        'leg_r_ty': -7.0 * s * lift_r * pace,
        'arm_l_rot': -13.0 * math.sin(p - 0.26) * pace,
        'arm_r_rot': 13.0 * math.sin(p - 0.26) * pace,
        'arm_ty': 0.8 * s * math.cos(2 * p) * pace,
        'tail_rot': 11.0 * math.sin(p - 0.75) * pace,
        'body_ty': -1.8 * s * (1.0 - math.cos(2 * p)) * pace,
        'body_rot': 2.0 * math.sin(p) * pace,
    }.items()}


def compute_std_walk_kinematics(phase: float, scale: float = 1.0,
                                 blend: float = 1.0, speed_ratio: float = 1.0) -> dict[str, float]:
    def hip(p: float) -> float:
        return 1.5 + 16 * math.cos(p) + 1.4 * math.sin(2 * p)

    def knee(p: float) -> float:
        return min(0.0, -13.583 + 2.701 * math.cos(p) + 13.733 * math.sin(p)
                   + 6.187 * math.cos(2 * p) - 5.287 * math.sin(2 * p)
                   - 0.178 * math.cos(3 * p) - 2.375 * math.sin(3 * p))

    b = clamp(blend, 0.0, 1.0) * clamp(speed_ratio, 0.0, 2.0)
    s, p = max(0.0, scale), phase
    return {key: value * b for key, value in {
        'front_hip': hip(p), 'front_knee': knee(p),
        'back_hip': hip(p + math.pi), 'back_knee': knee(p + math.pi),
        'front_arm_rot': -10 * math.cos(p - 0.26),
        'back_arm_rot': 10 * math.cos(p - 0.26),
        'tail_rot': 8 * math.sin(p - 0.75),
        'hip_tx': 1.2 * s * math.sin(p), 'hip_ty': -1.0 * s * math.cos(2 * p),
        'body_ty': -1.5 * s * (1 - math.cos(2 * p)), 'body_rot': 1.2 * math.sin(p),
    }.items()}


@dataclass
class WalkStepResult:
    x: float
    velocity: float
    facing_sign: float
    stride_phase: float
    gait_blend: float
    walking: bool


class WalkController:
    def __init__(self, width: float = 120.0, height: float = 120.0,
                 speed: float = 85.0, seed: Optional[int] = 0) -> None:
        self.width, self.height, self.speed = width, height, max(0.0, speed)
        self.target_x: Optional[float] = None
        self.explicit_target = False
        self.velocity = self.stride_phase = self.gait_blend = 0.0
        self.facing_sign = 1.0
        self._wait = 3.0
        self._random = random.Random(seed)

    def set_target(self, x: float) -> None:
        self.target_x = x
        self.explicit_target = True
        self._wait = 0.0

    def stop(self) -> None:
        self.target_x = None
        self.explicit_target = False
        self.velocity = self.gait_blend = 0.0
        self._wait = 3.0

    def step(self, dt: float, x: float, y: float, work_areas: list[ScreenWorkArea],
             enabled: bool = True, *, autonomous: bool = True) -> WalkStepResult:
        dt = _dt(dt)
        # Keep autonomous roaming on monitors that share the current floor height
        # so the pet never walks off a taskbar onto mid-air on an unequal-height display.
        roam_areas = work_areas
        if len(work_areas) > 1:
            cur_area = active_work_area(x, y, self.width, self.height, work_areas)
            if cur_area is not None:
                same_floor = [a for a in work_areas if abs(a.bottom - cur_area.bottom) <= 24.0]
                if same_floor:
                    roam_areas = same_floor
        spans = _axis_ranges(roam_areas, y, self.height, self.width, True)
        span = next(((a, b) for a, b in spans if a - 1e-6 <= x <= b + 1e-6), None)
        allowed = enabled and span is not None and self.speed > 0
        # Temporary motion blockers pause a requested destination. Only
        # autonomous targets are discarded when roaming is disabled.
        if (not enabled or not autonomous) and not self.explicit_target:
            self.target_x = None
        if allowed and self.target_x is None and autonomous:
            self._wait -= dt
            if self._wait <= 0 and span[1] - span[0] > 30:
                self.target_x = self._random.uniform(*span)
        desired = 0.0
        if allowed and self.target_x is not None:
            self.target_x = clamp(self.target_x, *span)
            distance = self.target_x - x
            desired = clamp(distance * 3.0, -self.speed, self.speed)
            if abs(distance) < 1.0 and abs(self.velocity) < 5.0:
                self.target_x = None
                self.explicit_target = False
                self._wait = self._random.uniform(2.0, 6.0)
        self.velocity = damp_exp(self.velocity, desired, 7.0, dt)
        new_x = clamp(x + self.velocity * dt, *span) if allowed else x
        if allowed and new_x == x and abs(self.velocity) > 1e-6:
            self.velocity = 0.0
        if abs(self.velocity) > 2.0:
            self.facing_sign = 1.0 if self.velocity > 0 else -1.0
        self.stride_phase = (self.stride_phase + abs(new_x - x) / 65.0 * math.tau) % math.tau
        self.gait_blend = damp_exp(self.gait_blend, min(1.0, abs(self.velocity) / max(1.0, self.speed)), 10.0, dt)
        return WalkStepResult(new_x, self.velocity, self.facing_sign, self.stride_phase,
                              self.gait_blend, allowed and abs(self.velocity) > 2.0)


@dataclass
class PhysicsFrame:
    x: float
    y: float
    transform: TransformSnapshot
    docked_side: DockSide
    dock_progress: float
    walking: bool
    chibi_kinematics: dict[str, float]
    std_kinematics: dict[str, float]
    rage_state: Optional[PetState]
    events: list[str]


_WORKING = {PetState.LISTENING, PetState.THINKING, PetState.READING, PetState.WRITING,
            PetState.RUNNING, PetState.SEARCHING, PetState.DELEGATING, PetState.DRAWING,
            PetState.COMPACT, PetState.ASKING, PetState.BUSY_LEFT, PetState.BUSY_RIGHT,
            PetState.SWAMPED_LEFT, PetState.SWAMPED_RIGHT}
_ROAMING = {PetState.IDLE, PetState.IDLE_2, PetState.IDLE_3, PetState.HUM, PetState.HAPPY, PetState.TIRED}


class PetPhysicsEngine:
    def __init__(self, x: float = 0.0, y: float = 0.0, width: float = 120.0,
                 height: float = 120.0, scale: float = 1.0) -> None:
        self.x, self.y, self.width, self.height, self.scale = x, y, width, height, scale
        self.dragging = False
        self.roaming_enabled = self.edge_dock_enabled = self.throw_enabled = True
        self.trail = DragTrailEstimator()
        self.throw = ThrowSimulation(x, y, width, height)
        self.squash = SquashSpring()
        self.poke_tilt = PokeTiltSpring()
        self.rage = ShakeRageTracker()
        self.dock = DockController()
        self.walk = WalkController(width, height)
        self.vx = self.vy = self._time = self._tilt = 0.0
        self._target = (x, y)
        self._offset = (0.0, 0.0)
        self._dock_origin = (x, y)

    def begin_drag(self, pointer_x: float, pointer_y: float, mono_time: Optional[float] = None) -> None:
        self.dragging = True
        self.dock.undock()
        self.walk.stop()
        self.throw.active = False
        self.vx = self.vy = 0.0
        self._offset = (self.x - pointer_x, self.y - pointer_y)
        self._target = (self.x, self.y)
        self.trail.clear()
        self.rage.begin_drag()
        self.trail.add_sample(pointer_x, pointer_y, mono_time)
        self.rage.add_sample(pointer_x, mono_time)

    def drag_to(self, pointer_x: float, pointer_y: float, mono_time: Optional[float] = None) -> None:
        if self.dragging:
            self._target = (pointer_x + self._offset[0], pointer_y + self._offset[1])
            self.trail.add_sample(pointer_x, pointer_y, mono_time)
            self.rage.add_sample(pointer_x, mono_time)

    def release_drag(self, work_areas: list[ScreenWorkArea], mono_time: Optional[float] = None) -> ThrowImpulse:
        if not self.dragging:
            return ThrowImpulse()
        self.dragging = False
        impulse = self.trail.release(mono_time)
        self.x, self.y = _project(self.x, self.y, self.width, self.height, work_areas)
        side = DockSide.NONE
        if self.edge_dock_enabled:
            side = self.dock.release(self.x, self.y, self.width, self.height, work_areas)
            if side == DockSide.NONE and impulse.intensity < 0.35:
                tx, ty = _project(self._target[0], self._target[1], self.width, self.height, work_areas)
                side = self.dock.release(tx, ty, self.width, self.height, work_areas)
        self._dock_origin = (self.x, self.y)
        self.throw.x, self.throw.y = self.x, self.y
        if side == DockSide.NONE:
            self.throw.launch(impulse if self.throw_enabled else ThrowImpulse())
            if impulse.intensity and self.throw_enabled:
                self.squash.trigger_stretch(0.12 * impulse.intensity)
        self.vx = self.vy = 0.0
        return impulse

    def poke(self, strength: float = 1.0, direction: float = 1.0) -> None:
        self.poke_tilt.poke(strength, direction)
        self.squash.trigger_squash(0.05 * clamp(strength, 0.0, 3.0))

    def coax(self) -> Optional[PetState]:
        return self.rage.coax()

    def set_peeking(self, peeking: bool) -> None:
        self.dock.set_peeking(peeking)

    def step(self, dt: float, state: PetState, work_areas: list[ScreenWorkArea]) -> PhysicsFrame:
        dt = _dt(dt)
        state = PetState(state)
        self._time += dt
        events: list[str] = []
        working = state in _WORKING
        progress = self.dock.step(dt, working, self.dragging)
        moving_vx = moving_vy = 0.0
        if self.dragging:
            self.x, self.vx = spring_step_1d(self.x, self.vx, self._target[0], dt)
            self.y, self.vy = spring_step_1d(self.y, self.vy, self._target[1], dt)
            moving_vx, moving_vy = self.vx, self.vy
        elif self.dock.side != DockSide.NONE and work_areas:
            if self.dock.dock_target_x is not None:
                target = self.dock.dock_target_x
            else:
                target = min(a.left for a in work_areas) if self.dock.side == DockSide.LEFT else max(a.right for a in work_areas) - self.width
            self.x = self._dock_origin[0] + (target - self._dock_origin[0]) * progress
        elif self.throw.active:
            result = self.throw.step(dt, work_areas)
            self.x, self.y = result.x, result.y
            moving_vx, moving_vy = result.vx, result.vy
            events.extend(result.events)
            if result.floor_hit:
                self.squash.trigger_bounce_rebound(landing_squash_depth(result.impact_speed))
            elif result.wall_hit:
                self.squash.trigger_stretch(0.08)
        target_area = active_work_area(*self._target, self.width, self.height, work_areas) if self.dragging else None
        self.x, self.y = _project(self.x, self.y, self.width, self.height, work_areas, target_area)
        autonomous = self.roaming_enabled and state in _ROAMING
        requested = self.walk.explicit_target and state not in {PetState.SLEEPING, PetState.FLOAT}
        allowed = (not self.dragging and not self.throw.active
                   and self.dock.side == DockSide.NONE and (autonomous or requested))
        walk = self.walk.step(dt, self.x, self.y, work_areas, allowed, autonomous=autonomous)
        self.x = walk.x
        self.throw.x, self.throw.y = self.x, self.y
        sx, sy = self.squash.step(dt)
        breath = 1.0 + 0.007 * math.sin(self._time * 2.2)
        self._tilt = damp_exp(self._tilt, flight_tilt(moving_vx, moving_vy), 10.0, dt)
        transform = TransformSnapshot(
            facing_sign=walk.facing_sign, scale_x=sx / breath, scale_y=sy * breath,
            angle=self._tilt + self.poke_tilt.step(dt),
            trans_y=math.sin(self._time * 1.7) * 5.0 if state == PetState.FLOAT else 0.0)
        return PhysicsFrame(self.x, self.y, transform, self.dock.side, progress, walk.walking,
                            compute_chibi_walk_kinematics(walk.stride_phase, self.scale, walk.gait_blend),
                            compute_std_walk_kinematics(walk.stride_phase, self.scale, walk.gait_blend),
                            self.rage.step(dt), events)
