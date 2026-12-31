"""Extra publication checks for formats that text secret scanners can miss."""
from pathlib import Path
import re
import subprocess
import unittest

ROOT = Path(__file__).resolve().parents[2]
# The frontend files contain public API locations only. Templates stay reviewable.
PUBLIC_ENV = {"frontend/.env.production", "frontend/.env.development"}
PRIVATE_FILE = re.compile(
    r"\.(?:db(?:[.-].*)?|sqlite3?(?:[.-].*)?|dump|bundle|tar(?:\.gz)?|tgz|zip|7z|p12|pem|key|jks|keystore)$",
    re.IGNORECASE,
)
# libpq keyword connection strings can contain a complete credential on one line.
CONNECTION = re.compile(
    rb"(?i)\b(?:host|user|dbname)\s*=.{1,500}\bpassword\s*=\s*[^\s$'\x22<{]"
    rb"|\bpassword\s*=\s*[^\s$'\x22<{].{1,500}\b(?:host|user|dbname)\s*="
)


def private_path(path):
    name = Path(path).name
    if name == ".env" or name.startswith(".env."):
        return name != ".env.example" and path not in PUBLIC_ENV
    return bool(PRIVATE_FILE.search(name))


def problem(path):
    if private_path(path):
        return True
    with (ROOT / path).open("rb") as source:
        prefix = source.read(8192)
        if prefix.startswith((b"SQLite format 3\0", b"\x1f\x8b", b"PK\x03\x04")):
            return path != "frontend/android/gradle/wrapper/gradle-wrapper.jar"
        if b"\0" in prefix:
            return False
        source.seek(0)
        for line in source:
            if path in PUBLIC_ENV:
                key = line.strip().split(b"=", 1)[0]
                if key and not key.startswith(b"#") and key != b"VITE_API_URL":
                    return True
            if b"password" in line.lower() and CONNECTION.search(line):
                return True
    return False


class PublicationTests(unittest.TestCase):
    def test_reject_private_files_but_allow_templates_and_source(self):
        for name in (".env", "x/.env.prod", "tmp/backup.db.bak_1", "work.sqlite3", "app.tar.gz",
                     "copy.bundle", "device.jks", "cache.db-wal"):
            self.assertTrue(private_path(name))
        for name in (".env.example", "example.sql", "file.json", "frontend/.env.production"):
            self.assertFalse(private_path(name))

    def test_keyword_connection_strings(self):
        example_field = b"password=sample"
        for example in (b"host=local user=local " + example_field, example_field + b" dbname=db"):
            self.assertIsNotNone(CONNECTION.search(example))
        self.assertIsNone(CONNECTION.search(b"host=local " + b"password=$DB_PASSWORD"))

    def test_public_tree(self):
        names = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
        flagged = [name for name in names if name and problem(name)]
        self.assertFalse(flagged, "Review these files privately before publication: " + ", ".join(flagged))
