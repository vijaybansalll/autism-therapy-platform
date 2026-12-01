"""Atomic, lock-serialized JSON file store with per-path caching."""

from __future__ import annotations

import json
import os
import threading
import uuid
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any


class JsonFileStore[T]:
    """Thread-safe atomic JSON index store mirroring `src/server/storage/json-store.ts`."""

    def __init__(
        self,
        get_file_path: Callable[[], Path],
        create_default: Callable[[], T],
        normalize: Callable[[Any], T] | None = None,
    ) -> None:
        self._get_file_path = get_file_path
        self._create_default = create_default
        self._normalize = normalize
        self._cached_path: Path | None = None
        self._cached_data: T | None = None
        self._lock = threading.RLock()

    def _atomic_write(self, file_path: Path, data: T) -> None:
        file_path.parent.mkdir(parents=True, exist_ok=True)
        temp_file = file_path.parent / f"{file_path.name}.{uuid.uuid4().hex}.tmp"
        temp_file.write_text(json.dumps(data, indent=2), encoding="utf-8")
        os.replace(temp_file, file_path)
        self._cached_path = file_path
        self._cached_data = data

    def _ensure_file(self, file_path: Path) -> None:
        file_path.parent.mkdir(parents=True, exist_ok=True)
        if not file_path.exists():
            self._atomic_write(file_path, self._create_default())

    def read_sync(self) -> T:
        file_path = self._get_file_path()
        with self._lock:
            if self._cached_data is not None and self._cached_path == file_path:
                return self._cached_data
            self._ensure_file(file_path)
            try:
                raw = json.loads(file_path.read_text(encoding="utf-8"))
                value = self._normalize(raw) if self._normalize else raw
            except Exception:
                value = self._create_default()
            self._cached_path = file_path
            self._cached_data = value
            return value

    async def read(self) -> T:
        return self.read_sync()

    async def update(self, updater: Callable[[T], T | Awaitable[T]]) -> T:
        with self._lock:
            file_path = self._get_file_path()
            self._ensure_file(file_path)
            if self._cached_data is not None and self._cached_path == file_path:
                current = self._cached_data
            else:
                try:
                    raw = json.loads(file_path.read_text(encoding="utf-8"))
                    current = self._normalize(raw) if self._normalize else raw
                except Exception:
                    current = self._create_default()

            result = updater(current)
            if hasattr(result, "__await__"):
                next_val = await result  # type: ignore[misc]
            else:
                next_val = result  # type: ignore[assignment]
            self._atomic_write(file_path, next_val)
            return next_val

    def invalidate_cache(self) -> None:
        with self._lock:
            self._cached_path = None
            self._cached_data = None
