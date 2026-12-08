"""Read-only catalog for the bundled Gemini-chan artwork.

No image generation or Qt dependency. URLs use pathlib's percent-encoded file
URIs, including Windows drive letters and filenames containing spaces.
"""
from __future__ import annotations

from dataclasses import replace
from functools import lru_cache
from pathlib import Path

from PIL import Image

from .config import ASSETS_DIR
from .contracts import DockSide, PetState, PetStyleMode, SpriteMetrics


CHIBI_PIVOTS = {
    'body': (0.48, 0.56), 'tail': (0.648, 0.750),
    'arm_l': (0.3250, 0.5083), 'arm_r': (0.5643, 0.5483),
    'leg_l': (0.3538, 0.7233), 'leg_r': (0.5172, 0.7233),
    'leg_l_back': (0.3538, 0.7233), 'leg_r_back': (0.5172, 0.7233),
}
STANDARD_PIVOTS = {
    'body': (0.50, 0.46), 'hip': (0.3086, 0.5578),
    'knee': (0.3472, 0.7022), 'back_arm': (0.295, 0.242),
    'front_arm': (0.347, 0.242), 'tail': (0.525, 0.538),
}


class WalkRigUrls(dict[str, str]):
    """Part-name -> URL mapping, with normalized pivots in .pivots.

    Keeping metadata as an attribute preserves the dict[str, str] URL contract.
    Hip/knee pivots are shared by front/back thigh/shin layers.
    """
    def __init__(self, urls: dict[str, str], pivots: dict[str, tuple[float, float]]) -> None:
        super().__init__(urls)
        self.pivots = dict(pivots)


LINES: dict[str, list[str]] = {
    'idle': ['Gemini 娘在这里陪你喵 ✦', '今天也一起收集小星星吧。'],
    'work': ['正在认真思考喵……', '交给我，一步一步来 ✦'],
    'quota': ['星星能量快用完啦，休息一下吧。', '能量补充完成，继续出发喵！'],
    'greeting': ['见到你真好喵 ✦'],
    'greet_morning': ['早安喵！新的一天开始啦 ✦'],
    'greet_noon': ['中午好，记得吃饭喵。'],
    'greet_afternoon': ['下午好，要来杯茶吗？'],
    'greet_evening': ['晚上好，今天辛苦啦 ✦'],
    'greet_night': ['夜深啦，我陪你慢慢收尾喵。'],
    'greet_dawn': ['天快亮了，记得让眼睛休息喵。'],
    'pat': ['呼噜呼噜……再摸一下嘛。', '收到你的温柔啦 ✦'],
    'poke': ['喵？！是谁戳我！', '小星星也会怕痒的啦。'],
    'rage': ['尾巴都要炸毛啦！'],
    'annoyed': ['别晃啦，耳朵都歪了喵。'],
    'puffed': ['哼，尾巴炸起来了！'],
    'dizzy': ['星星怎么转起来了……'],
    'redhot': ['喵！真的生气啦！'],
    'sulk': ['哼，要摸摸头才肯原谅你。'],
    'coaxed': ['那……再摸一下嘛。'],
    'forgiven': ['好啦，原谅你了喵 ✦'],
}


def greeting_state_for_hour(hour: int) -> PetState:
    if not isinstance(hour, int) or not 0 <= hour <= 23:
        raise ValueError('hour must be an integer from 0 to 23')
    if 5 <= hour <= 10:
        return PetState.GREET_MORNING
    if 11 <= hour <= 13:
        return PetState.GREET_NOON
    if 14 <= hour <= 17:
        return PetState.GREET_AFTERNOON
    if 18 <= hour <= 21:
        return PetState.GREET_EVENING
    if hour >= 22 or hour <= 1:
        return PetState.GREET_NIGHT
    return PetState.GREET_DAWN


@lru_cache(maxsize=512)
def _metrics_cached(path: Path, mtime_ns: int, file_size: int) -> SpriteMetrics:
    # Stat arguments invalidate the cache if the image is replaced in place.
    with Image.open(path) as image:
        alpha = image.convert('RGBA').getchannel('A')
        mask = alpha.point(lambda a: 255 if a > 8 else 0)
        bounds = mask.getbbox()
        if bounds is None:
            raise ValueError(f'Sprite has no visible pixels (alpha > 8): {path}')
        left, top, right, bottom = bounds
        width, height = image.size
        # Lower torso/feet emphasize the supporting body rather than hair/tail.
        lower_top = top + int((bottom - top) * 0.55)
        lower = alpha.crop((left, lower_top, right, bottom))
        mass = moment = 0
        for index, opacity in enumerate(lower.tobytes()):
            if opacity > 8:
                mass += opacity
                moment += (index % lower.width + left) * opacity
        anchor = (moment / mass + 0.5) / width if mass else (left + right) / (2.0 * width)
        return SpriteMetrics(width, height, left, top, right - left, bottom - top,
                             anchor_x_norm=anchor, feet_y_norm=bottom / height)


class AssetCatalog:
    LINES = LINES

    def __init__(self, assets_dir: Path | None = None) -> None:
        self.assets_dir = (Path(assets_dir) if assets_dir is not None else ASSETS_DIR).resolve()

    def _sprite_dir(self, style: PetStyleMode) -> Path:
        return self.assets_dir / ('Sprites' if PetStyleMode(style) == PetStyleMode.CHIBI else 'Standard')

    def sprite_path(self, state: PetState | str, style: PetStyleMode,
                    dock_side: DockSide = DockSide.NONE, peeking: bool = False,
                    sleeping: bool = False) -> Path:
        directory = self._sprite_dir(style)
        name = state.value if isinstance(state, PetState) else str(state)
        side = DockSide(dock_side)
        if side != DockSide.NONE:
            suffix = '_sleep' if sleeping or name == PetState.SLEEPING.value else '_peek' if peeking else ''
            name = f'edge_{side.value}{suffix}'
        # Restrict names to this directory; arbitrary strings never become paths.
        if name in self.available_states(style):
            candidate = directory / f'{name}.png'
            if candidate.is_file():
                return candidate
        # The upstream Standard pack uses standee.png as its neutral idle pose.
        idle = directory / 'idle.png'
        if idle.is_file():
            return idle
        standee = directory / 'standee.png'
        if PetStyleMode(style) == PetStyleMode.STANDARD and standee.is_file():
            return standee
        raise FileNotFoundError(f'No idle sprite in {directory}')

    def sprite_url(self, state: PetState | str, style: PetStyleMode,
                   dock_side: DockSide = DockSide.NONE, peeking: bool = False,
                   sleeping: bool = False) -> str:
        return self.sprite_path(state, style, dock_side, peeking, sleeping).as_uri()

    def walk_rig_pivots(self, style: PetStyleMode) -> dict[str, tuple[float, float]]:
        return dict(CHIBI_PIVOTS if PetStyleMode(style) == PetStyleMode.CHIBI else STANDARD_PIVOTS)

    def walk_rig_urls(self, style: PetStyleMode) -> dict[str, str]:
        if PetStyleMode(style) == PetStyleMode.CHIBI:
            parts = {name: f'chibi_{name}.png' for name in CHIBI_PIVOTS}
        else:
            parts = {'body': 'std_body.png', 'tail': 'std_tail.png',
                     'front_arm': 'std_arm.png', 'back_arm': 'std_arm_back.png',
                     'front_thigh': 'std_thigh.png', 'front_shin': 'std_shin.png',
                     'back_thigh': 'std_thigh_back.png', 'back_shin': 'std_shin_back.png'}
        urls = {}
        for name, filename in parts.items():
            path = self.assets_dir / 'WalkRig' / filename
            if not path.is_file():
                raise FileNotFoundError(path)
            urls[name] = path.as_uri()
        return WalkRigUrls(urls, self.walk_rig_pivots(style))

    def metrics_for(self, path: Path) -> SpriteMetrics:
        resolved = Path(path).resolve()
        stat = resolved.stat()
        return replace(_metrics_cached(resolved, stat.st_mtime_ns, stat.st_size))

    def available_states(self, style: PetStyleMode) -> list[str]:
        names = {p.stem for p in self._sprite_dir(style).glob('*.png') if p.is_file()}
        if PetStyleMode(style) == PetStyleMode.STANDARD and 'standee' in names:
            names.add(PetState.IDLE.value)
        return sorted(names)

    greeting_state_for_hour = staticmethod(greeting_state_for_hour)
