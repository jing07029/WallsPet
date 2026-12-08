"""Windowless desktop/startup entry point with visible failure reporting."""
from pathlib import Path
import os
import sys
import traceback


def launch():
    if len(sys.argv) > 1 and sys.argv[1] == "--hook":
        from wallspet.monitor.hook_script import main
        return main(sys.argv[2:])
    from wallspet.runtime import application_root
    root = application_root()
    os.chdir(root)
    sys.path.insert(0, str(root))
    try:
        from wallspet.main import run_app
        return run_app()
    except Exception:
        details = traceback.format_exc()
        try:
            from wallspet.config import resolve_data_dir
            log = resolve_data_dir() / "logs" / "startup-error.log"
            log.parent.mkdir(parents=True, exist_ok=True)
            log.write_text(details, encoding="utf-8")
            message = f"WallsPet 启动失败。请查看日志：\n{log}"
        except Exception:
            message = "WallsPet 启动失败，请在项目目录运行 python run.py 查看错误。"
        if os.name == "nt":
            import ctypes
            ctypes.windll.user32.MessageBoxW(None, message, "WallsPet", 0x10)
        else:
            print(details, file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(launch())
