"""Additional checks for the current checkout. Never print file contents."""
import hashlib
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[2]
PUBLIC_ENV = {"frontend/.env.production", "frontend/.env.development"}
# Review changes to these public examples before updating their SHA-256 pins.
TEMPLATES = {
    ".env.example": "b00b025f6175b30f6928e56e54f00b95758afc4c1df2fb297998a68a7359c93d",
    "backend/.env.example": "8199e30fdd702c95bd2a2f290e9e463d7e1e8b89856f7addb11dcbce712ba828",
    "backend-rust/.env.example": "fcd88eebc9432e08213f2f2a541f80502ed28641d429be2e2f80b81bc49af37f",
    "frontend/.env.example": "e03b37e285bf2d28124f14308a6d0c3541cf2707373204c3be506bf07ae9eb72",
}
WRAPPER = "frontend/android/gradle/wrapper/gradle-wrapper.jar"
WRAPPER_SHA256 = "a8451eeda314d0568b5340498b36edf147a8f0d692c5ff58082d477abe9146e4"
PRIVATE_FILE = re.compile(
    r"\.(?:db(?:[.-].*)?|sqlite.*|dump|bundle|tar|gz|tgz|zip|7z|p12|pfx|pem|key|jks|keystore)\Z",
    re.IGNORECASE,
)
SQL_SOURCE = {
    "backend-rust/src/practice_paths.sql",
    "backend-rust/src/learner_questions.sql",
    "backend-rust/src/reviewed_questions.sql",
    "backend-rust/src/practice_questions.sql",
    "backend-rust/src/install_reviewed_authored.sql",
    "backend-rust/tests/fixtures/admin/seed.sql",
    "backend-rust/tests/fixtures/admin/security_extras.sql",
}
MIGRATION = re.compile(r"backend-rust/migrations/[0-9]{4}_[a-z0-9_]+\.sql")
CONNECTION = re.compile(rb"\b(?:host|hostaddr|user|dbname)\s*=", re.I)
PASSWORD = re.compile(rb"""\bpassword\s*=\s*('(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|\S+)""", re.I)
VARIABLE = re.compile(rb"\$(?:[a-zA-Z_]\w*|\{[a-zA-Z_]\w*\})")


def private_path(path):
    name = Path(path).name.lower()
    if name == ".env" or name.startswith(".env."):
        return path not in PUBLIC_ENV and path not in TEMPLATES
    if name.endswith(".sql"):
        return path not in SQL_SOURCE and not MIGRATION.fullmatch(path)
    return bool(PRIVATE_FILE.search(name))


def literal_connection(line):
    if b"password" not in line.lower() or not CONNECTION.search(line):
        return False
    for match in PASSWORD.finditer(line):
        value = match[1]
        if value[:1] in (b"'", b'"') and value[-1:] == value[:1]:
            value = value[1:-1]
        if value and not VARIABLE.fullmatch(value):
            return True
    return False


def problem(path, root=ROOT):
    file = root / path
    if private_path(path) or file.is_symlink() or not file.is_file():
        return True
    if path == WRAPPER:
        data = file.read_bytes()
        return not data.startswith(b"PK\x03\x04") or hashlib.sha256(data).hexdigest() != WRAPPER_SHA256
    if path in TEMPLATES:
        data = file.read_bytes().replace(b"\r\n", b"\n")
        return hashlib.sha256(data).hexdigest() != TEMPLATES[path]
    with file.open("rb") as source:
        if path in PUBLIC_ENV:
            # These two files contain comments and a single same-origin setting.
            settings = []
            for line in source:
                if b"\0" in line or b"\r" in line.removesuffix(b"\r\n") or literal_connection(line):
                    return True
                if line.strip() and not line.lstrip().startswith(b"#"):
                    settings.append(line.strip())
            return settings != [b"VITE_API_URL="]
        prefix = source.read(8192)
        if prefix.startswith((b"SQLite format 3\0", b"\x1f\x8b", b"PK\x03\x04")):
            return True
        if b"\0" in prefix:
            return False
        source.seek(0)
        return any(literal_connection(line) for line in source)


PRIVATE_EXAMPLES = ("export.SQL", "nested/pass.PfX", "frontend/public/old.Db", "site/dump.sql.GZ",
                    "backend-rust/src/export.sql", "backend-rust/migrations/backup.db.sql", "old.SQLite_backup",
                    "nested/cache.SQLite3-WAL", ".ENV.private", "backend/data.BuNdLe", "file.TaR.Gz")
PUBLIC_EXAMPLES = ("backend-rust/src/learner_questions.sql", "backend-rust/migrations/0009_question_reports.sql")


class PublicationTests(unittest.TestCase):
    def test_git_exclusions(self):
        for path in (*PRIVATE_EXAMPLES, "deploy/trivia-seed.db", *PUBLIC_EXAMPLES, *PUBLIC_ENV, *TEMPLATES):
            result = subprocess.run(["git", "check-ignore", "--no-index", "-q", "--", path], cwd=ROOT)
            expected = 0 if path in PRIVATE_EXAMPLES or path == "deploy/trivia-seed.db" else 1
            self.assertEqual(result.returncode, expected, path)

    @unittest.skipUnless(shutil.which("docker"), "Docker is required to check the actual build context")
    def test_docker_context(self):
        # Exercise the Docker matcher with fake files only. No base image or network needed.
        with tempfile.TemporaryDirectory() as folder:
            context = Path(folder) / "context"
            output = Path(folder) / "output"
            allowed = (*PUBLIC_EXAMPLES, "deploy/trivia-seed.db")
            for path in (*PRIVATE_EXAMPLES, *PUBLIC_ENV, *TEMPLATES, *allowed):
                target = context / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(b"synthetic")
            shutil.copyfile(ROOT / ".dockerignore", context / ".dockerignore")
            (context / "Dockerfile").write_text("FROM scratch\nCOPY . /\n")
            subprocess.run(["docker", "build", "--network=none", "--output", f"type=local,dest={output}",
                            str(context)], check=True)
            for path in (*PRIVATE_EXAMPLES, *PUBLIC_ENV, *TEMPLATES):
                self.assertFalse((output / path).exists(), path)
            for path in allowed:
                self.assertTrue((output / path).is_file(), path)

    def test_reject_private_files_but_allow_templates_and_source(self):
        for name in (*PRIVATE_EXAMPLES, ".env", "x/.env.prod", "tmp/backup.db.bak_1", "work.sqlite3", "app.tar.gz",
                     "copy.bundle", "device.jks", "cache.db-wal", "x/.ENV.Example", "site/asset.PfX",
                     "export.SQL", "data/archive.sql.GZ", "data/snapshot.DB", "private.SQLite3-shm"):
            self.assertTrue(private_path(name), name)
        for name in (*TEMPLATES, *PUBLIC_ENV, "file.json", "backend-rust/src/learner_questions.sql",
                     "backend-rust/migrations/0009_question_reports.sql", "backend-rust/tests/fixtures/admin/seed.sql"):
            self.assertFalse(private_path(name), name)

    def test_keyword_connection_strings(self):
        for value in (b"sample", b"'two words'", b'"sample"', b"'escaped\\' quote'", b"$NAME-suffix"):
            field = b"password=" + value
            self.assertTrue(literal_connection(b"host=local " + field))
            self.assertTrue(literal_connection(field + b" dbname=db"))
        for value in (b"$DB_PASSWORD", b"'${DB_PASSWORD}'", b'"$DB_PASSWORD"', b"''"):
            self.assertFalse(literal_connection(b"user=local " + b"password=" + value))

    def test_disguised_files_and_public_exceptions(self):
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            for path, data in [
                ("asset", b"SQLite format 3\0"), ("asset", b"\x1f\x8b"), ("asset", b"PK\x03\x04"),
                (WRAPPER, b"SQLite format 3\0"), (WRAPPER, b"PK\x03\x04changed"),
                (".env.example", b"UNREVIEWED=value"),
                ("frontend/.env.production", b"VITE_API_URL=\0\nOTHER=value"),
                ("frontend/.env.development", b"# comment\rOTHER=value\nVITE_API_URL=\n"),
                ("frontend/.env.development", b"# local\nVITE_API_URL=\nOTHER=value"),
                ("frontend/.env.production", b"VITE_API_URL=https://example.org"),
            ]:
                target = root / path
                target.parent.mkdir(parents=True, exist_ok=True)
                target.write_bytes(data)
                self.assertTrue(problem(path, root), path)
            (root / "frontend/.env.production").write_bytes(b"# public\r\nVITE_API_URL=\r\n")
            self.assertFalse(problem("frontend/.env.production", root))

    def test_public_tree(self):
        names = subprocess.check_output(["git", "ls-files", "-z"], cwd=ROOT).decode().split("\0")
        flagged = [ascii(name) for name in names if name and problem(name)]
        self.assertFalse(flagged, "Review these files privately before publication: " + ", ".join(flagged))
