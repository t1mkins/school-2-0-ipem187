"""Rehearse a trusted public snapshot offline against this checkout's migrations."""
import argparse
import getpass
import os
from pathlib import Path
import re
import subprocess
import tempfile
import zipfile

import py7zr  # 1.1.5

ROOT = Path(__file__).resolve().parents[1]


def verify(archive, password):
    if not password:
        raise ValueError("Missing snapshot password")
    with tempfile.TemporaryDirectory() as scratch:
        with py7zr.SevenZipFile(archive, "r", password=password) as z:
            if not z.needs_password():
                raise ValueError("Expected an encrypted snapshot")
            names = set()
            for item in z.list():
                path = item.filename.rstrip("/")
                if item.is_directory:
                    allowed = path in ("IPEM187", "IPEM187/media")
                else:
                    allowed = re.fullmatch(r"IPEM187/(?:[\w-][\w.-]*|media/[0-9a-f]{32}\.(?:jpg|pdf))", path)
                if not allowed or path in names or item.is_symlink:
                    raise ValueError("Unexpected snapshot entry")
                names.add(path)
            z.extractall(scratch)
        folder = Path(scratch)/"IPEM187"
        for name in ("source.zip", "site.zip"):
            with zipfile.ZipFile(folder/name) as package:
                if package.testzip():
                    raise ValueError("Damaged ZIP")
        # Run only the current trusted source. Never execute an archived script.
        subprocess.run(["node", "tests/recovery.cjs", folder], cwd=ROOT, check=True)


if __name__ == "__main__":
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    verify(args.archive, getpass.getpass("Snapshot password: "))
    print("Public snapshot verified locally.")
