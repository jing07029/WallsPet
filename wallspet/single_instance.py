"""A per-data-directory lock and local activation message for repeated launches."""
from __future__ import annotations

import hashlib
from pathlib import Path

from PySide6.QtCore import QLockFile, QObject, Signal, QTimer
from PySide6.QtNetwork import QLocalServer, QLocalSocket


class SingleInstance(QObject):
    activationRequested = Signal()

    def __init__(self, data_dir, parent=None):
        super().__init__(parent)
        data_dir = Path(data_dir).resolve()
        data_dir.mkdir(parents=True, exist_ok=True)
        self.name = "WallsPet-" + hashlib.sha256(str(data_dir).casefold().encode()).hexdigest()[:24]
        self.lock = QLockFile(str(data_dir / "instance.lock"))
        self.lock.setStaleLockTime(0)
        self.server = QLocalServer(self)
        self.server.setSocketOptions(QLocalServer.UserAccessOption)
        self.server.newConnection.connect(self._accept)
        self.owned = False

    def acquire(self, activate=True):
        if not self.lock.tryLock(0):
            if self.lock.error() != QLockFile.LockError.LockFailedError:
                raise OSError("无法访问 WallsPet 实例锁，请检查数据目录权限")
            if activate:
                socket = QLocalSocket()
                socket.connectToServer(self.name)
                if socket.waitForConnected(800):
                    socket.write(b"show\n")
                    socket.flush()
                    if socket.bytesToWrite():
                        socket.waitForBytesWritten(800)
                    socket.disconnectFromServer()
                    if socket.state() != QLocalSocket.UnconnectedState:
                        socket.waitForDisconnected(800)
                socket.close()
            return False
        self.owned = True
        # Only the owner of this data directory's lock may remove a stale socket.
        QLocalServer.removeServer(self.name)
        if not self.server.listen(self.name):
            self.close()
            raise OSError("无法创建 WallsPet 本地启动通道")
        return True

    def _accept(self):
        while self.server.hasPendingConnections():
            socket = self.server.nextPendingConnection()
            buffer = bytearray()

            def read(socket=socket, buffer=buffer):
                buffer.extend(bytes(socket.readAll()))
                if b"\n" in buffer or len(buffer) > 64:
                    if buffer == b"show\n":
                        self.activationRequested.emit()
                    socket.disconnectFromServer()

            socket.readyRead.connect(read)
            socket.disconnected.connect(socket.deleteLater)
            QTimer.singleShot(2000, socket, socket.close)
            read()

    def close(self):
        self.server.close()
        if self.owned:
            self.lock.unlock()
            self.owned = False
