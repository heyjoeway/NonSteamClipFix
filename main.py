"""Watches Steam's log for save-clip requests that failed because Steam truncated a
non-Steam game's ID (ValveSoftware/steam-for-linux#14042), and tells the frontend."""
import asyncio
import json
import os
import re

import decky

LOG_FILE = os.path.join(decky.DECKY_USER_HOME, ".local/share/Steam/logs/streaming_log.txt")
SETTINGS_FILE = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "settings.json")
DEFAULTS = {"enabled": True, "seconds": 30}
POLL_SECONDS = 0.25

REQUESTED = re.compile(rb"Instant clip requested for game (\d+)\s*$")
NOT_RUNNING = re.compile(rb"\] Game (\d+) is not running\s*$")


class FailedClipParser:
    """Feed it log bytes; returns the (truncated) IDs of clip requests that failed."""

    def __init__(self):
        self.partial = b""
        self.requested = None

    def feed(self, data: bytes) -> list[int]:
        failed = []
        lines = (self.partial + data).split(b"\n")
        self.partial = lines.pop()
        for line in lines:
            if m := REQUESTED.search(line):
                self.requested = m.group(1)
            elif m := NOT_RUNNING.search(line):
                if m.group(1) == self.requested:
                    failed.append(int(m.group(1)))
                self.requested = None
        return failed


class LogTail:
    """Returns bytes appended since the last read. Starts at the end, survives rotation."""

    def __init__(self, path: str):
        self.path = path
        self.inode = None
        self.pos = 0
        try:
            st = os.stat(path)
            self.inode, self.pos = st.st_ino, st.st_size
        except FileNotFoundError:
            pass

    def read(self) -> bytes:
        try:
            st = os.stat(self.path)
            if st.st_ino != self.inode or st.st_size < self.pos:
                self.inode, self.pos = st.st_ino, 0
            if st.st_size == self.pos:
                return b""
            with open(self.path, "rb") as f:
                f.seek(self.pos)
                data = f.read()
            self.pos += len(data)
            return data
        except FileNotFoundError:
            return b""


def load_settings() -> dict:
    try:
        with open(SETTINGS_FILE) as f:
            saved = json.load(f)
        return {k: saved.get(k, v) for k, v in DEFAULTS.items()}
    except (OSError, ValueError, AttributeError):
        return dict(DEFAULTS)


class Plugin:
    async def _main(self):
        self.settings = load_settings()
        tail, parser = LogTail(LOG_FILE), FailedClipParser()
        decky.logger.info(f"Watching {LOG_FILE}")
        while True:
            try:
                failed = parser.feed(tail.read())
                if failed and self.settings["enabled"]:
                    decky.logger.info(f"Steam failed to clip game {failed[-1]}, retrying")
                    await decky.emit("clip_failed", failed[-1])
            except Exception:
                decky.logger.exception("Log watcher")
            await asyncio.sleep(POLL_SECONDS)

    async def _unload(self):
        pass

    async def get_settings(self) -> dict:
        return load_settings()

    async def set_settings(self, settings: dict) -> dict:
        self.settings = {k: settings.get(k, v) for k, v in DEFAULTS.items()}
        os.makedirs(os.path.dirname(SETTINGS_FILE), exist_ok=True)
        with open(SETTINGS_FILE, "w") as f:
            json.dump(self.settings, f)
        return self.settings

    async def log(self, message: str):
        decky.logger.info(message)
