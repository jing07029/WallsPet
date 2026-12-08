"""Create launch shortcuts and optionally enable/disable current-user startup."""
import argparse
from pathlib import Path
from wallspet.startup import StartupManager


def main():
    parser = argparse.ArgumentParser(description="WallsPet 一键启动与开机自启设置")
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--enable-startup", action="store_true")
    group.add_argument("--disable-startup", action="store_true")
    args = parser.parse_args()
    manager = StartupManager()
    print(manager.create_shortcut(Path(__file__).resolve().parent / "启动 WallsPet.lnk"))
    print(manager.create_shortcut())
    if args.enable_startup or args.disable_startup:
        manager.set_enabled(args.enable_startup)
    print("开机自启：" + ("已开启" if manager.is_enabled() else "已关闭"))


if __name__ == "__main__":
    main()
