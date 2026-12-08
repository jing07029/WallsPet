"""Build the Windows x64 portable ZIP with documentation and dependency licenses."""
from __future__ import annotations

import argparse
import hashlib
import importlib.metadata as metadata
import json
from pathlib import Path
import platform
import shutil
import subprocess
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from wallspet import __version__


def replace_tree(source, target, output):
    resolved = target.resolve()
    if not resolved.is_relative_to(output) or resolved == output:
        raise ValueError("Build target must be a child of the output directory")
    if target.exists():
        shutil.rmtree(target)
    shutil.copytree(source, target)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--package-only", action="store_true", help="Reuse an already built executable")
    parser.add_argument("--output", type=Path, default=ROOT / "dist")
    args = parser.parse_args()
    if sys.platform != "win32" or platform.machine().lower() not in {"amd64", "x86_64"}:
        parser.error("Build this release on Windows x64")
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    if not args.package_only:
        subprocess.run([sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean",
                    "--distpath", str(output / "frozen"), "--workpath", str(output / "build"),
                    str(ROOT / "packaging" / "WallsPet.spec")], cwd=ROOT, check=True)
    name = f"WallsPet-v{__version__}-windows-x64"
    stage = output / "stage" / name
    replace_tree(output / "frozen" / "WallsPet", stage, output)
    for file in ("README.md", "ATTRIBUTION.md", "CHANGELOG.md", "THIRD_PARTY_NOTICES.md"):
        shutil.copy2(ROOT / file, stage / file)
    shutil.copy2(ROOT / "docs" / "USAGE.zh-CN.md", stage / "使用说明.md")
    shutil.copy2(ROOT / "docs" / "USAGE.zh-CN.md", stage / "USAGE.zh-CN.md")
    licenses = stage / "licenses"
    versions = {}
    for name_ in ("PySide6", "PySide6_Essentials", "PySide6_Addons", "shiboken6", "Pillow",
                  "httpx", "httpcore", "anyio", "certifi", "h11", "idna", "sniffio", "typing_extensions"):
        try:
            dist = metadata.distribution(name_)
        except metadata.PackageNotFoundError:
            continue
        versions[name_] = dist.version.strip()
        for file in dist.files or []:
            if any(part in str(file).lower() for part in ("license", "copying", "copyright")):
                source = Path(dist.locate_file(file))
                if source.is_file():
                    target = licenses / name_ / str(file).replace("../", "")
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(source, target)
    shutil.copytree(ROOT / "packaging" / "licenses", licenses / "upstream", dirs_exist_ok=True)
    python_license = next((path for path in (Path(sys.base_prefix) / "LICENSE.txt",
                          Path(sys.base_prefix) / "LICENSE_PYTHON.txt") if path.is_file()), None)
    if python_license is not None:
        licenses.mkdir(exist_ok=True)
        shutil.copy2(python_license, licenses / "Python-LICENSE.txt")
    manifest = {"version": __version__, "platform": "windows-x64",
                "python": platform.python_version(), "dependencies": versions}
    (stage / "BUILD-INFO.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    archive = output / f"{name}.zip"
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
        for file in sorted(stage.rglob("*")):
            if file.is_file():
                bundle.write(file, file.relative_to(stage.parent))
    with archive.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    (output / "SHA256SUMS.txt").write_text(f"{digest}  {archive.name}\n", encoding="ascii")
    shutil.copy2(ROOT / "docs" / "USAGE.zh-CN.md", output / "USAGE.zh-CN.md")
    print(json.dumps({"archive": str(archive), "bytes": archive.stat().st_size,
                      "sha256": digest}, ensure_ascii=True), flush=True)


if __name__ == "__main__":
    main()
