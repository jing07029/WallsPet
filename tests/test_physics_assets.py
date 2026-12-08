"""Behavioral regressions for the headless physics and bundled artwork."""
import math
from pathlib import Path
from urllib.parse import unquote, urlparse
from urllib.request import url2pathname

import pytest
from PIL import Image

from wallspet.assets import AssetCatalog, LINES, greeting_state_for_hour
from wallspet.contracts import DockSide, PetState, PetStyleMode, ScreenWorkArea, SpriteMetrics, TransformSnapshot
from wallspet.physics import (
    DragTrailEstimator, DockController, PetPhysicsEngine, PokeTiltSpring,
    ShakeRageTracker, SquashSpring, ThrowImpulse, ThrowSimulation, WalkController,
    clamp, damp_exp, ease_out_cubic, smoothstep, soft_clamp_speed,
    spring_step_1d, landing_squash_depth,
    compute_chibi_walk_kinematics, compute_std_walk_kinematics,
)

AREA = ScreenWorkArea(0, 0, 0, 800, 600)


def uri_path(url):
    parsed = urlparse(url)
    assert parsed.scheme == 'file'
    assert url.startswith('file:///') and '\\' not in url
    return Path(url2pathname(parsed.path))


def test_math_helpers():
    assert clamp(-1, 0, 1) == 0
    assert clamp(2, 0, 1) == 1
    assert ease_out_cubic(0) == smoothstep(0) == 0
    assert ease_out_cubic(1) == smoothstep(1) == 1
    assert ease_out_cubic(-1) == 0
    assert smoothstep(2) == 1
    assert 0 < damp_exp(0, 1, 10, 1 / 60) < 1
    assert soft_clamp_speed(0) == soft_clamp_speed(-5) == 0
    assert soft_clamp_speed(100) < soft_clamp_speed(1000) < 1950
    assert soft_clamp_speed(1e8) <= 1950


@pytest.mark.parametrize('dt', [1 / 240, 1 / 60, 0.05])
@pytest.mark.parametrize('start,target', [(0, 100), (100, 0), (-100, -500)])
def test_overdamped_spring_converges_without_overshoot(dt, start, target):
    x, v = start, 0
    for _ in range(math.ceil(4 / dt)):
        old = x
        x, v = spring_step_1d(x, v, target, dt)
        assert min(start, target) - 1e-10 <= x <= max(start, target) + 1e-10
        assert abs(target - x) <= abs(target - old) + 1e-10
    assert x == pytest.approx(target, abs=1e-6)
    assert abs(v) < 1e-5


@pytest.mark.parametrize('dt', [-1.0, 0.0, float('nan'), float('inf')])
def test_invalid_dt_is_noop(dt):
    assert spring_step_1d(2, 3, 100, dt) == (2, 3)
    spring = SquashSpring()
    spring.trigger_squash(0.2)
    assert spring.step(dt) == spring.scales
    sim = ThrowSimulation(100, 100)
    sim.launch(500, 100)
    sim.step(dt, [AREA])
    assert (sim.x, sim.y, sim.vx, sim.vy) == (100, 100, 500, 100)


def test_stall_dt_is_clamped():
    assert spring_step_1d(0, 0, 100, 2) == spring_step_1d(0, 0, 100, 0.05)
    a, b = ThrowSimulation(200, 200), ThrowSimulation(200, 200)
    a.launch(800, -200)
    b.launch(800, -200)
    a.step(10, [AREA])
    b.step(0.05, [AREA])
    assert (a.x, a.y, a.vx, a.vy) == (b.x, b.y, b.vx, b.vy)


def test_drag_trail_dead_zone_stale_and_extreme_speed():
    trail = DragTrailEstimator()
    trail.add_sample(0, 0, 10)
    trail.add_sample(100, -50, 10.05)
    impulse = trail.release(10.06)
    assert impulse.vx > 0 and impulse.vy < 0
    assert impulse.vy / impulse.vx == pytest.approx(-0.5)
    assert 0 < math.hypot(impulse.vx, impulse.vy) <= 1950
    assert 0 < impulse.intensity <= 1
    assert impulse.amplitude_px == pytest.approx(math.hypot(100, 50))
    assert trail.release(10.166) == ThrowImpulse()
    trail.clear()
    trail.add_sample(0, 0, 1)
    trail.add_sample(4, 0, 1.01)
    assert trail.release(1.01).vx == 0
    trail.add_sample(1e6, 1e6, 1.02)
    assert math.hypot(trail.release(1.02).vx, trail.release(1.02).vy) <= 1950.000001
    trail.add_sample(7, 7, 1.02)  # duplicate/out-of-order timestamp ignored
    trail.add_sample(7, 7, 1.01)
    assert len(trail.samples) == 3
    trail.add_sample(1e6, 1e6, 1.2)
    assert trail.release(1.2) == ThrowImpulse()
    trail.add_sample(1e6, 1e6, 1.6)
    assert len(trail.samples) == 1


def test_trail_direction_weights_recent_motion():
    trail = DragTrailEstimator()
    for x, stamp in [(0, 0), (-100, 0.08), (-150, 0.16), (100, 0.24)]:
        trail.add_sample(x, 0, stamp)
    assert trail.release(0.24).vx > 0


@pytest.mark.parametrize('trigger', ['trigger_squash', 'trigger_stretch', 'trigger_bounce_rebound'])
def test_squash_area_preservation_and_decay(trigger):
    spring = SquashSpring()
    getattr(spring, trigger)(0.21)
    for _ in range(600):
        sx, sy = spring.step(1 / 60)
        assert sx * sy == pytest.approx(1.0, abs=1e-12)
        assert 0.5 < sx < 2 and 0.5 < sy < 2
        assert math.isfinite(spring.velocity)
    assert spring.scales == pytest.approx((1, 1), abs=1e-9)


def test_landing_squash_mapping():
    assert landing_squash_depth(300) == pytest.approx(0.06)
    assert landing_squash_depth(1750) == pytest.approx(0.21)
    assert landing_squash_depth(900) > landing_squash_depth(500)
    assert landing_squash_depth(100000) == pytest.approx(0.21)


def test_throw_bounces_wall_floor_and_eventually_rests():
    sim = ThrowSimulation(650, 100, 100, 100)
    sim.launch(1200, 500)
    events = set()
    impacts = []
    for _ in range(1800):
        result = sim.step(1 / 60, [AREA])
        events.update(result.events)
        if result.wall_hit or result.floor_hit:
            impacts.append(result.impact_speed)
        assert 0 <= sim.x <= 700
        assert 0 <= sim.y <= 500
        if result.landed:
            break
    assert {'wall_hit', 'floor_hit', 'landed', 'impact_speed'} <= events
    assert max(impacts) > 500
    assert sim.resting and not sim.active
    assert (sim.vx, sim.vy) == (0, 0)
    assert sim.y == pytest.approx(500)
    assert sim.step(1 / 60, [AREA]).events == []


def test_high_speed_wall_does_not_tunnel():
    sim = ThrowSimulation(300, 100, 100, 100)
    sim.launch(100000, 0)
    result = sim.step(0.05, [AREA])
    assert result.wall_hit
    assert 0 <= sim.x <= 700


@pytest.mark.parametrize('direction', [-1, 1])
def test_throw_crosses_adjacent_monitor_seam_with_nonzero_size(direction):
    areas = [ScreenWorkArea(0, -800, -100, 800, 700), AREA]
    sim = ThrowSimulation(-150 if direction > 0 else 50, 100, 100, 100)
    sim.launch(direction * 1200, -50)
    for _ in range(15):
        result = sim.step(1 / 60, areas)
        assert not result.wall_hit
    assert sim.x > 0 if direction > 0 else sim.x < -100


def test_throw_crosses_vertical_monitor_seam():
    areas = [AREA, ScreenWorkArea(1, 0, 600, 800, 600)]
    sim = ThrowSimulation(200, 450, 100, 100)
    sim.launch(0, 800)
    for _ in range(12):
        result = sim.step(1 / 60, areas)
        assert not result.floor_hit
    assert sim.y > 600


def test_monitor_gap_and_offset_void_are_solid():
    gap = [AREA, ScreenWorkArea(1, 850, 0, 800, 600)]
    offset = [AREA, ScreenWorkArea(1, 800, 300, 800, 600)]
    for areas in (gap, offset):
        sim = ThrowSimulation(690, 0, 100, 100)
        sim.launch(1200, 0)
        result = sim.step(1 / 60, areas)
        assert result.wall_hit
        assert sim.x <= 700
        assert sim.vx < 0


def test_initial_outside_position_projects_inside_and_no_monitors_is_valid():
    sim = ThrowSimulation(-5000, 9000, 100, 100)
    sim.step(0, [AREA])
    assert (sim.x, sim.y) == (0, 500)
    sim.launch(100, 0)
    assert math.isfinite(sim.step(1 / 60, []).y)


def test_shake_rage_escalates_and_coax_calms():
    rage = ShakeRageTracker()
    seen = set()
    for index in range(12):
        state = rage.add_sample(0 if index % 2 else 100, index * 0.06)
        seen.add(state)
    assert {PetState.ANNOYED, PetState.PUFFED, PetState.DIZZY, PetState.REDHOT} <= seen
    assert rage.level == 4
    for _ in range(61):
        rage.step(1 / 60)
    assert rage.state == PetState.SULK
    assert rage.coax() == PetState.COAXED
    assert rage.level < 4
    for _ in range(40):
        rage.step(1 / 60)
    assert rage.state == PetState.FORGIVEN and rage.level == 0
    for _ in range(75):
        rage.step(1 / 60)
    assert rage.state is None


def test_slow_pointer_and_sparse_reversals_do_not_trigger_rage():
    rage = ShakeRageTracker()
    for i in range(20):
        rage.add_sample(0 if i % 2 else 100, i * 0.5)
    assert rage.level == 0 and rage.coax() is None


def test_poke_spring_and_flight_recovery():
    poke = PokeTiltSpring()
    poke.poke()
    assert poke.step(1 / 60) > 0
    for _ in range(600):
        poke.step(1 / 60)
    assert poke.angle == pytest.approx(0, abs=1e-9)
    engine = PetPhysicsEngine(200, 100, 100, 100)
    engine.throw.launch(900, -300)
    frame = engine.step(1 / 60, PetState.FLOAT, [AREA])
    assert frame.transform.angle > 0
    engine.throw.active = False
    for _ in range(180):
        frame = engine.step(1 / 60, PetState.FLOAT, [AREA])
    assert abs(frame.transform.angle) < 1e-8
    assert frame.transform.trans_y != 0


@pytest.mark.parametrize('fn', [compute_chibi_walk_kinematics, compute_std_walk_kinematics])
def test_walk_kinematics_finite_continuous_periodic_and_zero_blend(fn):
    for index in range(721):
        p = math.tau * index / 720
        values = fn(p)
        ahead = fn(p + 1e-6)
        assert all(math.isfinite(v) for v in values.values())
        assert max(abs(v - ahead[k]) for k, v in values.items()) < 1e-3
        assert fn(p, blend=0) == dict.fromkeys(values, 0.0)
        assert fn(p + math.tau) == pytest.approx(values, abs=1e-10)
        if fn is compute_std_walk_kinematics:
            assert values['front_knee'] <= 0 and values['back_knee'] <= 0


def test_standard_gait_matches_fourier_coefficients():
    for p in (0, 0.4, 2.1, 4.5):
        values = compute_std_walk_kinematics(p)
        assert values['front_hip'] == pytest.approx(1.5 + 16 * math.cos(p) + 1.4 * math.sin(2 * p))
        knee = (-13.583 + 2.701 * math.cos(p) + 13.733 * math.sin(p)
                + 6.187 * math.cos(2 * p) - 5.287 * math.sin(2 * p)
                - 0.178 * math.cos(3 * p) - 2.375 * math.sin(3 * p))
        assert values['front_knee'] == pytest.approx(min(0, knee))


def test_chibi_foot_lift_and_pendulum_lag():
    a, b = compute_chibi_walk_kinematics(0), compute_chibi_walk_kinematics(math.pi)
    assert a['leg_l_ty'] < 0 and a['leg_r_ty'] == pytest.approx(0)
    assert b['leg_r_ty'] < 0 and b['leg_l_ty'] == pytest.approx(0)
    p = 0.26
    assert compute_chibi_walk_kinematics(p)['arm_l_rot'] == pytest.approx(0)
    assert compute_chibi_walk_kinematics(0.75)['tail_rot'] == pytest.approx(0)


def test_walk_accelerates_stops_and_respects_bounds():
    walk = WalkController(100, 100)
    walk.set_target(550)
    x = 200
    velocities = []
    for _ in range(600):
        result = walk.step(1 / 60, x, 500, [AREA])
        x = result.x
        velocities.append(result.velocity)
        assert 0 <= x <= 700
        assert 0 <= result.gait_blend <= 1
        if walk.target_x is None:
            break
    assert 0 < velocities[0] < max(velocities) <= walk.speed
    assert x == pytest.approx(550, abs=1)
    walk.set_target(-1000)
    for _ in range(60):
        result = walk.step(1 / 60, x, 500, [AREA])
        x = result.x
    assert result.facing_sign == -1.0
    for _ in range(120):
        result = walk.step(1 / 60, x, 500, [AREA], enabled=False)
    assert not result.walking and result.gait_blend < 1e-4


def test_autonomous_walk_picks_target_after_pause():
    walk = WalkController(100, 100, seed=4)
    x = 200
    for _ in range(200):
        result = walk.step(1 / 60, x, 500, [AREA])
        x = result.x
    assert result.walking and x != 200


@pytest.mark.parametrize('x,side', [(10, DockSide.LEFT), (690, DockSide.RIGHT)])
def test_dock_easing_peeking_and_auto_undock(x, side):
    dock = DockController()
    assert dock.release(x, 400, 100, 100, [AREA]) == side
    progress = []
    for _ in range(21):
        progress.append(dock.step(1 / 60))
    assert progress == sorted(progress)
    assert progress[-1] == 1
    dock.set_peeking(True)
    assert dock.peeking
    dock.step(1 / 60, working=True)
    assert dock.side == DockSide.NONE and dock.dock_progress == 0 and not dock.peeking
    dock.release(x, 400, 100, 100, [AREA])
    dock.step(1 / 60, dragging=True)
    assert dock.side == DockSide.NONE


def test_dock_ignores_internal_seams_and_far_edges():
    areas = [AREA, ScreenWorkArea(1, 800, 0, 800, 600)]
    dock = DockController()
    assert dock.release(700, 100, 100, 100, areas) == DockSide.NONE
    assert dock.release(30, 100, 100, 100, areas) == DockSide.NONE
    assert dock.release(0, -100, 100, 100, areas) == DockSide.NONE


def test_engine_drag_release_throw_and_composed_frame():
    engine = PetPhysicsEngine(200, 200, 100, 100)
    engine.begin_drag(210, 210, 0)
    for i in range(1, 11):
        engine.drag_to(210 + 10 * i, 210 - 4 * i, i / 60)
        frame = engine.step(1 / 60, PetState.IDLE, [AREA])
    assert 200 < frame.x < 300
    assert frame.y < 200
    assert isinstance(frame.transform, TransformSnapshot)
    assert frame.transform.scale_x * frame.transform.scale_y == pytest.approx(1)
    impulse = engine.release_drag([AREA], 10 / 60)
    assert impulse.vx > 0 and engine.throw.active
    events = set()
    for _ in range(900):
        frame = engine.step(1 / 60, PetState.THINKING, [AREA])
        events.update(frame.events)
        if 'landed' in events:
            break
    assert 'landed' in events
    assert not frame.walking
    assert frame.docked_side == DockSide.NONE
    assert frame.chibi_kinematics and frame.std_kinematics


def test_engine_docks_and_working_or_dragging_undocks():
    engine = PetPhysicsEngine(10, 400, 100, 100)
    engine.begin_drag(10, 400, 0)
    engine.release_drag([AREA], 0)
    for _ in range(21):
        frame = engine.step(1 / 60, PetState.IDLE, [AREA])
    assert frame.x == 0 and frame.docked_side == DockSide.LEFT and frame.dock_progress == 1
    assert engine.step(1 / 60, PetState.WRITING, [AREA]).docked_side == DockSide.NONE
    engine.begin_drag(0, 400, 1)
    assert engine.dock.side == DockSide.NONE


@pytest.mark.parametrize('style', list(PetStyleMode))
@pytest.mark.parametrize('state', list(PetState))
def test_every_pet_state_resolves_existing_png_and_valid_metrics(style, state):
    catalog = AssetCatalog()
    path = catalog.sprite_path(state, style)
    assert path.is_file() and path.suffix == '.png'
    assert path.parent.name == ('Sprites' if style == PetStyleMode.CHIBI else 'Standard')
    if state != PetState.IDLE:
        assert path.stem == state.value
    assert uri_path(catalog.sprite_url(state, style)) == path
    metrics = catalog.metrics_for(path)
    assert isinstance(metrics, SpriteMetrics)
    assert metrics.width > 0 and metrics.height > 0
    assert 0 <= metrics.content_x < metrics.width
    assert 0 <= metrics.content_y < metrics.height
    assert 0 < metrics.content_w <= metrics.width - metrics.content_x
    assert 0 < metrics.content_h <= metrics.height - metrics.content_y
    assert 0 < metrics.anchor_x_norm < 1 and 0 < metrics.feet_y_norm <= 1


@pytest.mark.parametrize('style', list(PetStyleMode))
@pytest.mark.parametrize('side', [DockSide.LEFT, DockSide.RIGHT])
@pytest.mark.parametrize('peeking,sleeping,suffix', [(False, False, ''), (True, False, '_peek'), (False, True, '_sleep'), (True, True, '_sleep')])
def test_docking_sprite_variants(style, side, peeking, sleeping, suffix):
    path = AssetCatalog().sprite_path(PetState.IDLE, style, side, peeking, sleeping)
    assert path.name == f'edge_{side.value}{suffix}.png' and path.is_file()


def test_asset_fallback_cache_and_available_states():
    catalog = AssetCatalog()
    for style in PetStyleMode:
        assert catalog.sprite_path('../../untrusted', style) == catalog.sprite_path(PetState.IDLE, style)
        assert set(s.value for s in PetState) <= set(catalog.available_states(style))
    path = catalog.sprite_path(PetState.IDLE, PetStyleMode.CHIBI)
    first = catalog.metrics_for(path)
    first.anchor_x_norm = -1
    assert catalog.metrics_for(path).anchor_x_norm > 0


def test_all_sixteen_walk_rig_parts_and_canonical_pivots():
    catalog = AssetCatalog()
    paths = set()
    for style in PetStyleMode:
        urls = catalog.walk_rig_urls(style)
        assert len(urls) == 8
        assert urls.pivots == catalog.walk_rig_pivots(style)
        for name, url in urls.items():
            path = uri_path(url)
            assert path.is_file() and path.parent.name == 'WalkRig'
            assert catalog.metrics_for(path).content_w > 0
            paths.add(path)
    assert paths == set((catalog.assets_dir / 'WalkRig').glob('*.png'))
    assert len(paths) == 16
    assert catalog.walk_rig_pivots(PetStyleMode.CHIBI)['arm_l'] == (0.3250, 0.5083)
    assert catalog.walk_rig_pivots(PetStyleMode.STANDARD)['knee'] == (0.3472, 0.7022)


@pytest.mark.parametrize('hour,expected', [(0, 'night'), (1, 'night'), (2, 'dawn'), (4, 'dawn'), (5, 'morning'), (10, 'morning'), (11, 'noon'), (13, 'noon'), (14, 'afternoon'), (17, 'afternoon'), (18, 'evening'), (21, 'evening'), (22, 'night'), (23, 'night')])
def test_greeting_hour_boundaries(hour, expected):
    assert greeting_state_for_hour(hour).value == 'greet_' + expected
    assert AssetCatalog.greeting_state_for_hour(hour) == greeting_state_for_hour(hour)


@pytest.mark.parametrize('hour', [-1, 24, 1.5])
def test_invalid_greeting_hour(hour):
    with pytest.raises(ValueError):
        greeting_state_for_hour(hour)


def test_persona_lines_cover_interactions():
    assert {'idle', 'work', 'quota', 'greeting', 'pat', 'poke', 'rage', 'redhot', 'sulk', 'coaxed', 'forgiven'} <= LINES.keys()
    assert all(isinstance(line, str) and line for lines in LINES.values() for line in lines)


def test_metrics_alpha_threshold_lower_body_anchor_and_cache(monkeypatch):
    from wallspet.assets import _metrics_cached
    catalog = AssetCatalog()
    path = catalog.sprite_path(PetState.IDLE, PetStyleMode.CHIBI)
    image = Image.new('RGBA', (10, 10))
    # Hair on the left does not move the supporting body's anchor.
    for y in range(1, 4):
        image.putpixel((1, y), (255, 255, 255, 255))
    for y in range(5, 9):
        for x in (6, 7):
            image.putpixel((x, y), (255, 255, 255, 255))
    image.putpixel((9, 9), (255, 255, 255, 8))
    calls = []

    def fake_open(filename):
        calls.append(filename)
        return image.copy()

    _metrics_cached.cache_clear()
    monkeypatch.setattr(Image, 'open', fake_open)
    try:
        metrics = catalog.metrics_for(path)
        assert (metrics.content_x, metrics.content_y, metrics.content_w, metrics.content_h) == (1, 1, 7, 8)
        assert metrics.anchor_x_norm == pytest.approx(0.7)
        assert metrics.feet_y_norm == pytest.approx(0.9)
        assert catalog.metrics_for(path) == metrics
        assert len(calls) == 1
    finally:
        _metrics_cached.cache_clear()


def test_sprite_url_encodes_spaces_and_unicode_without_writing_files(monkeypatch):
    catalog = AssetCatalog()
    path = (catalog.assets_dir / '星 空' / 'idle #1.png').resolve()
    monkeypatch.setattr(catalog, 'sprite_path', lambda *args: path)
    url = catalog.sprite_url(PetState.IDLE, PetStyleMode.CHIBI)
    assert '%20' in url and '%23' in url and ' ' not in url
    assert uri_path(url) == path


def test_ceiling_collision_reports_impact():
    sim = ThrowSimulation(200, 1, 100, 100)
    sim.launch(0, -800)
    result = sim.step(1 / 60, [AREA])
    assert result.wall_hit and not result.floor_hit
    assert result.impact_speed > 700 and sim.vy > 0


def test_shake_window_excludes_old_fast_reversals():
    rage = ShakeRageTracker()
    for i in range(8):
        # Each reversal is fast, but independent shakes are 2 seconds apart.
        rage.add_sample(0, i * 2.0)
        rage.add_sample(100, i * 2.0 + 0.05)
        rage.add_sample(0, i * 2.0 + 0.1)
    assert rage.level <= 1


# Unequal-height, mixed-DPI desktop regression coverage.
UNEQUAL_AREAS = [
    ScreenWorkArea(0, 0, 0, 1707, 1019, 1.5),
    ScreenWorkArea(1, -2560, -232, 2560, 1392, 1.0),
]


@pytest.mark.parametrize('side', [DockSide.LEFT, DockSide.RIGHT])
def test_corner_release_with_vertical_overshoot_docks(side):
    area = UNEQUAL_AREAS[1 if side == DockSide.LEFT else 0]
    width, height = 159, 185
    x = area.left if side == DockSide.LEFT else area.right - width
    y = area.bottom - height + 8
    # Exercise the controller directly as well as release-time projection.
    dock = DockController()
    assert dock.release(x, y, width, height, UNEQUAL_AREAS) == side
    engine = PetPhysicsEngine(x, y, width, height)
    engine.begin_drag(x, y, 0)
    engine.release_drag(UNEQUAL_AREAS, 0)
    assert engine.dock.side == side
    assert engine.y + height <= area.bottom
    for _ in range(30):
        frame = engine.step(1 / 60, PetState.IDLE, UNEQUAL_AREAS)
    assert frame.docked_side == side and frame.dock_progress == 1
    assert frame.x == x


@pytest.mark.parametrize('side', [DockSide.LEFT, DockSide.RIGHT])
def test_gentle_release_uses_edge_target_when_spring_lags(side):
    area = UNEQUAL_AREAS[0]
    width, height = 159, 185
    target_x = area.left if side == DockSide.LEFT else area.right - width
    start_x = target_x + 35 if side == DockSide.LEFT else target_x - 35
    engine = PetPhysicsEngine(start_x, 400, width, height)
    engine.begin_drag(start_x, 400, 0)
    engine.drag_to(target_x, 400, 0.1)
    assert abs(engine.x - target_x) == 35 > DockController.THRESHOLD
    assert DockController().release(engine.x, engine.y, width, height, [area]) == DockSide.NONE
    impulse = engine.release_drag([area], 0.1)
    assert impulse.intensity == 0
    assert engine.dock.side == side and not engine.throw.active
    for _ in range(30):
        frame = engine.step(1 / 60, PetState.IDLE, [area])
    assert frame.x == target_x and frame.docked_side == side


@pytest.mark.parametrize('start_x,target', [(10, -1000), (1538, 3000)])
def test_walk_stays_on_primary_taskbar_with_unequal_monitor_floors(start_x, target):
    walk = WalkController(159, 185, seed=4)
    walk.set_target(target)
    x = start_x
    positions = []
    for _ in range(1800):
        result = walk.step(1 / 60, x, 834, UNEQUAL_AREAS)
        x = result.x
        positions.append(x)
        assert 0 <= x <= 1707 - walk.width
        if walk.target_x is not None:
            assert 0 <= walk.target_x <= 1707 - walk.width
    assert max(positions) - min(positions) > 10


@pytest.mark.parametrize('x,expected', [
    (-2560, DockSide.LEFT),
    (1548, DockSide.RIGHT),
    (0, DockSide.NONE),
    (-159, DockSide.NONE),
])
def test_dock_unequal_monitor_outer_edges_and_shared_seam(x, expected):
    dock = DockController()
    assert dock.release(x, 500, 159, 185, UNEQUAL_AREAS) == expected
    if expected != DockSide.NONE:
        assert dock.dock_target_x == x


@pytest.mark.parametrize("source_index,target_index", [(0, 1), (1, 0)])
@pytest.mark.parametrize("edge", ["top", "bottom"])
def test_drag_crosses_height_offset_without_getting_trapped(source_index, target_index, edge):
    areas = [ScreenWorkArea(0, 0, 0, 1707, 1019, 1.5),
             ScreenWorkArea(1, -2560, -232, 2560, 1392, 1.0)]
    source, target = areas[source_index], areas[target_index]
    width, height = 170, 265
    rightward = target.left > source.left
    sx = source.right-width-8 if rightward else source.left+8
    tx = target.left+8 if rightward else target.right-width-8
    sy = source.top+8 if edge == "top" else source.bottom-height-8
    ty = target.top+8 if edge == "top" else target.bottom-height-8
    engine = PetPhysicsEngine(sx, sy, width, height)
    engine.begin_drag(sx, sy, mono_time=0)
    for step in range(65):
        fraction = step / 64
        engine.drag_to(sx+(tx-sx)*fraction, sy+(ty-sy)*fraction, mono_time=(step+1)/30)
        for _ in range(2):
            frame = engine.step(1/60, PetState.IDLE, areas)
            covered = sum(max(0, min(frame.x+width, a.right)-max(frame.x, a.left))
                          * max(0, min(frame.y+height, a.bottom)-max(frame.y, a.top)) for a in areas)
            assert covered == pytest.approx(width*height, abs=1e-5)
    for _ in range(90):
        engine.step(1/60, PetState.IDLE, areas)
    assert engine.x == pytest.approx(tx, abs=.1)
    assert engine.y == pytest.approx(ty, abs=.1)


@pytest.mark.parametrize("autonomous", [True, False])
def test_explicit_walk_works_while_tired(autonomous):
    engine = PetPhysicsEngine(200,500,100,100)
    engine.roaming_enabled = autonomous
    engine.walk.set_target(600)
    for _ in range(60):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
    assert frame.walking
    assert frame.x > 240


def test_explicit_walk_finishes_without_enabling_autonomous_roaming():
    engine = PetPhysicsEngine(200,500,100,100)
    engine.roaming_enabled = False
    engine.walk.set_target(350)
    for _ in range(500):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
    assert frame.x == pytest.approx(350, abs=1)
    stopped_x = frame.x
    for _ in range(500):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
    assert frame.x == stopped_x
    assert not frame.walking and engine.walk.target_x is None
    assert not engine.roaming_enabled


def test_tired_pet_does_not_start_autonomous_walk():
    engine = PetPhysicsEngine(200,500,100,100)
    for _ in range(1200):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
        assert not frame.walking and frame.x == 200
    assert engine.walk.target_x is None


def test_becoming_tired_stops_existing_autonomous_walk():
    engine = PetPhysicsEngine(200,500,100,100)
    for _ in range(200):
        frame = engine.step(1/60, PetState.IDLE, [AREA])
    assert frame.walking
    position = frame.x
    for _ in range(300):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
        assert not frame.walking and frame.x == position
    assert engine.walk.target_x is None


@pytest.mark.parametrize("paused_state", [PetState.SLEEPING, PetState.FLOAT])
def test_explicit_walk_pauses_until_physical_state_allows_it(paused_state):
    engine = PetPhysicsEngine(200,500,100,100)
    engine.roaming_enabled = False
    engine.walk.set_target(600)
    for _ in range(60):
        frame = engine.step(1/60, paused_state, [AREA])
    assert frame.x == 200 and not frame.walking
    assert engine.walk.target_x == 600
    for _ in range(60):
        frame = engine.step(1/60, PetState.TIRED, [AREA])
    assert frame.walking and frame.x > 240


def test_drag_cancels_explicit_walk():
    engine = PetPhysicsEngine(200,500,100,100)
    engine.walk.set_target(600)
    engine.begin_drag(210,510)
    assert engine.walk.target_x is None
    assert not engine.walk.explicit_target
