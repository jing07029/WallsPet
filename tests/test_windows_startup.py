from pathlib import Path
import os
import pytest

from wallspet.startup import StartupManager, RUN_NAME


class Registry:
    HKEY_CURRENT_USER = 'current-user'
    KEY_SET_VALUE = 2
    REG_SZ = 1

    def __init__(self):
        self.values = {'OtherApp': 'leave this alone'}

    def __enter__(self): return self
    def __exit__(self, *args): pass
    def OpenKey(self, *args): return self
    def CreateKeyEx(self, *args): return self
    def QueryValueEx(self, key, name):
        if name not in self.values: raise FileNotFoundError(name)
        return self.values[name], self.REG_SZ
    def SetValueEx(self, key, name, reserved, kind, value): self.values[name] = value
    def DeleteValue(self, key, name):
        if name not in self.values: raise FileNotFoundError(name)
        del self.values[name]


@pytest.fixture
def launch_root(tmp_path_factory):
    return tmp_path_factory.mktemp("launch")


def manager(tmp_path, registry):
    root = tmp_path/'Project with spaces'
    root.mkdir()
    (root/'launch.pyw').touch()
    python_dir = tmp_path/'Python with spaces'
    python_dir.mkdir()
    (python_dir/'pythonw.exe').touch()
    return StartupManager(root, python_dir/'python.exe', registry)


def test_startup_roundtrip_preserves_other_apps_and_quotes_paths(launch_root):
    registry = Registry()
    startup = manager(launch_root, registry)
    assert not startup.is_enabled()
    startup.set_enabled(True)
    assert startup.is_enabled()
    command = registry.values[RUN_NAME]
    assert command.startswith('"') and 'pythonw.exe" "' in command
    assert command.endswith('launch.pyw" --startup')
    assert registry.values['OtherApp'] == 'leave this alone'
    startup.set_enabled(False)
    startup.set_enabled(False)
    assert not startup.is_enabled()
    assert registry.values == {'OtherApp': 'leave this alone'}


def test_startup_registration_detects_old_project_location(launch_root):
    registry = Registry()
    startup = manager(launch_root, registry)
    registry.values[RUN_NAME] = 'pythonw.exe old-project/launch.pyw --startup'
    assert not startup.is_enabled()
    startup.set_enabled(True)
    assert startup.is_enabled()


def test_registration_failure_is_reported(launch_root):
    class Denied(Registry):
        def SetValueEx(self, *args): raise PermissionError('permission denied')
    startup = manager(launch_root, Denied())
    with pytest.raises(PermissionError): startup.set_enabled(True)
    assert not startup.is_enabled()


def test_missing_launcher_is_not_registered(launch_root):
    registry = Registry()
    startup = manager(launch_root, registry)
    (startup.root/'launch.pyw').unlink()
    with pytest.raises(FileNotFoundError): startup.set_enabled(True)
    assert RUN_NAME not in registry.values


def test_single_instance_activates_owner_and_releases_lock(tmp_path):
    os.environ.setdefault('QT_QPA_PLATFORM', 'offscreen')
    from PySide6.QtWidgets import QApplication
    from PySide6.QtTest import QTest
    from wallspet.single_instance import SingleInstance
    app = QApplication.instance() or QApplication([])
    first, second = SingleInstance(tmp_path), SingleInstance(tmp_path)
    activations = []
    first.activationRequested.connect(lambda: activations.append(True))
    try:
        assert first.acquire()
        # Use a real second process so the owner's Qt event loop can accept
        # the local connection while the duplicate waits for pipe readiness.
        import subprocess, sys, time
        script = "from PySide6.QtCore import QCoreApplication; from wallspet.single_instance import SingleInstance; import sys; app=QCoreApplication([]); guard=SingleInstance(sys.argv[1]); assert not guard.acquire()"
        child = subprocess.Popen([sys.executable, "-c", script, str(tmp_path)],
                                 cwd=Path(__file__).resolve().parents[1],
                                 stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        deadline = time.monotonic() + 5
        while child.poll() is None and time.monotonic() < deadline:
            QTest.qWait(40)
        if child.poll() is None:
            child.kill()
        output = child.communicate(timeout=2)
        assert child.returncode == 0, output
        QTest.qWait(100)
        assert activations == [True]
        assert not second.acquire(activate=False)
        for _ in range(3): app.processEvents()
        assert activations == [True]
        first.close()
        assert second.acquire()
    finally:
        first.close()
        second.close()
