"""Snapshot only what an unauthenticated visitor can read. See docs/recovery.ru.txt."""
import argparse
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import subprocess
import tempfile
import urllib.request
import zipfile

import py7zr  # 1.1.5

ROOT = Path(__file__).resolve().parents[1]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def reader(release):
    with zipfile.ZipFile(release) as z:
        html = z.read("index.html").decode()
        if z.testzip() or "sw.js" not in z.namelist():
            raise ValueError("Invalid release ZIP")

    def meta(name):
        return re.search(r'name="ipem-' + name + r'" content="([^"]+)"', html)[1]

    host = meta("project")
    key = meta("key")
    if not re.fullmatch(r"https://[a-z0-9]{20}\.supabase\.co", host) or not key.startswith("sb_publishable_"):
        raise ValueError("Expected a Supabase project and publishable key")
    client = urllib.request.build_opener(NoRedirect())

    def get(path, limit=20*1024*1024):
        request = urllib.request.Request(host + path, headers={"apikey": key})
        with client.open(request, timeout=30) as resp:
            data = resp.read(limit + 1)
            if len(data) > limit or resp.status != 200:
                raise ValueError("Oversized or incomplete response")
            return data
    return get


def snapshot(get):
    def rpc(name):
        return json.loads(get("/rest/v1/rpc/get_school_" + name))
    planner = rpc("planner")
    if planner["settings"]["mode"] not in ("prototype", "public"):
        raise ValueError("Cannot copy a site in maintenance mode")
    pages = rpc("pages")
    notices = rpc("notices")["items"]
    news = []
    seen = set()
    while True:
        rows = json.loads(get("/rest/v1/publications?select=id,content,version,published_at,byline"
                              "&kind=eq.news&archived_at=is.null&order=published_at.desc,id.asc"
                              f"&limit=500&offset={len(news)}"))
        if not rows:
            break
        for row in rows:
            if row["id"] in seen:
                raise ValueError("Unstable news pagination")
            seen.add(row["id"])
            news.append(row)
    docs = [item["content"] for item in news + notices] + [pages["about"] or {}]
    media = sorted({path for doc in docs for path in doc.get("media", [])})
    return dict(format=1, planner=planner, news=news, pages=pages, notices=notices, media=media)


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def collect(folder, release):
    get = reader(release)
    data = snapshot(get)
    (folder / "media").mkdir()
    for path in data["media"]:
        if not re.fullmatch(r"[0-9a-f]{32}\.(jpg|pdf)", path):
            raise ValueError("Unexpected media path")
        blob = get("/storage/v1/object/ipem-news/" + path, 5242880)
        if not blob.startswith(b"%PDF-" if path.endswith(".pdf") else b"\xff\xd8\xff"):
            raise ValueError("Unexpected file format")
        (folder / "media" / path).write_bytes(blob)
    if data != snapshot(get):
        raise ValueError("Public data changed, retry later")
    payload = json.dumps(data, ensure_ascii=False, indent=2).encode()
    (folder / "public.json").write_bytes(payload)
    sql = (ROOT / "scripts/restore-public.sql").read_text()
    (folder / "restore-public.sql").write_text(sql.replace("__SNAPSHOT_HEX__", payload.hex()))
    shutil.copyfile(release, folder / "site.zip")
    shutil.copyfile(ROOT / "docs/recovery.ru.txt", folder / "README.ru.txt")
    commit = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
    subprocess.run(["git", "archive", "-o", folder / "source.zip", commit, "portal", "supabase",
                    "scripts", "docs", "tests", "README.md", "PROJECT.ru.txt", "AGENTS.md",
                    ".gitignore", "vercel.json", "demo", "prototypes"], cwd=ROOT, check=True)
    stamp = datetime.datetime.now(datetime.timezone.utc).isoformat()
    (folder / "snapshot.txt").write_text(f"PUBLIC ONLY\nUTC {stamp}\nSource {commit}\n")
    hashes = [f"{sha(p)}  {p.relative_to(folder)}\n" for p in sorted(folder.rglob("*")) if p.is_file()]
    (folder / "SHA256SUMS").write_text("".join(hashes))
    print("News, notices, schedule, calendar, media:", len(data["news"]), len(data["notices"]),
          len(data["planner"]["schedule"] or []), len(data["planner"]["calendar"] or []), len(data["media"]))


def main():
    os.umask(0o077)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("site_zip", type=Path)
    parser.add_argument("new_folder", type=Path)
    parser.add_argument("--key-file", type=Path,
                        help="New file on separate storage, outside Git and the archive folder")
    args = parser.parse_args()
    dest = args.new_folder.resolve()
    if dest.is_relative_to(ROOT) or dest.exists():
        parser.error("Use a new folder outside the repository")
    key_path = dest / "IPEM187-Recovery-Key.txt"
    if args.key_file:
        key_path = args.key_file.resolve()
        if (key_path.is_relative_to(ROOT) or key_path.is_relative_to(dest)
                or not key_path.parent.is_dir() or key_path.exists() or args.key_file.is_symlink()):
            parser.error("Choose a new key file in an existing folder outside Git and the snapshot")
    if subprocess.check_output(["git", "status", "--porcelain"], cwd=ROOT):
        parser.error("Commit source changes first")
    with tempfile.TemporaryDirectory(dir=dest.parent) as scratch:
        folder = Path(scratch) / "IPEM187"
        folder.mkdir()
        collect(folder, args.site_zip)
        key = secrets.token_hex(16)
        archive = Path(scratch) / "IPEM187-Recovery.7z"
        with py7zr.SevenZipFile(archive, "w", password=key, header_encryption=True) as z:
            z.writeall(folder, arcname=folder.name)
        check = Path(scratch) / "check"
        with py7zr.SevenZipFile(archive, "r", password=key) as z:
            z.extractall(check)
        for path in folder.rglob("*"):
            if path.is_file() and sha(path) != sha(check / folder.name / path.relative_to(folder)):
                raise ValueError("Verification failed")
        subprocess.run(["node", "tests/recovery.cjs", check / folder.name], cwd=ROOT, check=True)
        dest.mkdir(mode=0o700)
        with key_path.open("x", encoding="ascii") as handle:
            handle.write(key + "\n")
            handle.flush()
            os.fsync(handle.fileno())
        archive.rename(dest / archive.name)
        print("Archive verified. Key saved separately." if args.key_file else
              "Archive verified. Move the key to separate storage.")


if __name__ == "__main__":
    main()
