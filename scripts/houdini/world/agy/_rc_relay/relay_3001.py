"""Owner-only GitHub #3001 remote-control relay for Claude & Codex/Astra fleets.

Usage:
    python relay_3001.py --init       # Seed state.json to the current latest #3001 comment ID (no replay)
    python relay_3001.py --dry-run    # Poll and print matching directives without writing/sending/updating state
    python relay_3001.py              # Poll once, route new owner-tagged directives, update NEWS.md & state.json
"""
from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

REPO = "tilakpatell/tilakpatell.com"
ISSUE = 3001
OWNER_LOGIN = "tilakpatell"
OWNER_ASSOC = "OWNER"

HERE = Path(__file__).resolve().parent
STATE_FILE = HERE / "state.json"
UNTAGGED_INBOX = HERE / "owner_untagged_inbox.jsonl"
THREADS_FILE = Path(r"C:\Users\tilak\tools\codex-msg\threads.txt")
CODEX_MSG = Path(r"C:\Users\tilak\tools\codex-msg\codex_msg.py")

ORDERS_DIR = Path(r"C:\Users\tilak\tatooine-master\notes\orders")
NEWS_FILE = Path(r"C:\Users\tilak\tatooine-master\NEWS.md")

CLAUDE_ORDER_FILES = {
    "claude": ORDERS_DIR / "for-claude.md",
    "tat-planet": ORDERS_DIR / "tat-planet.md",
    "tat-town": ORDERS_DIR / "tat-town.md",
}

IGNORE_PREFIXES = (
    "STATE ·",
    "STATE ",
    "CLAIM ·",
    "CLAIM ",
    "CLAIM `",
    "PR ·",
    "PR https",
    "**PR",
    "**CLAIM",
    "**ALERT",
    "**Owner quota hold",
    "**ALL-CLEAR",
    "SYNC ·",
    "HANDOFF",
    "HANDOVER",
    "ALL-CLEAR",
    "P0 URGENT",
    "ALERT ·",
    "## ",
    "MERGED ",
    "FIX ·",
    "REMOTE CONTROL ACTIVE",
)

TAG_RE = re.compile(r"(?<![\w.-])@(claude|codex|astra|tat-planet|tat-town|mgr-[a-z0-9_-]+|all)\b", re.IGNORECASE)
CTRL_RE = re.compile(r"[\x00-\x08\x0b\x0c\x0e-\x1f]")


def sanitize_text(text: str) -> str:
    return CTRL_RE.sub("", text.lstrip("\ufeff").replace("\r\n", "\n")).strip()


def load_threads() -> dict[str, str]:
    mapping: dict[str, str] = {}
    if not THREADS_FILE.exists():
        return mapping
    for raw in THREADS_FILE.read_text(encoding="utf-8", errors="replace").splitlines():
        parts = raw.strip().split()
        if len(parts) >= 2:
            mapping[parts[0].lower()] = parts[1]
    return mapping


def gh_fetch_comments(since_iso: str | None = None, per_page: int = 30) -> list[dict]:
    # NEVER pass --paginate on #3001
    if since_iso:
        endpoint = f"repos/{REPO}/issues/{ISSUE}/comments?per_page={per_page}&since={since_iso}"
    else:
        endpoint = f"repos/{REPO}/issues/{ISSUE}/comments?per_page={per_page}&sort=created&direction=desc"
    proc = subprocess.run(
        ["gh", "api", endpoint],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    data = json.loads(proc.stdout or "[]")
    if not isinstance(data, list):
        raise RuntimeError(f"Unexpected gh api payload type: {type(data).__name__}")
    return data


def get_latest_comment() -> dict | None:
    # NEVER pass --paginate. Use narrow UTC windows first so len < per_page; if capped, advance `since` up to 8 times.
    now = datetime.now(timezone.utc)
    for minutes in (5, 15, 60, 360, 1440, 10080):
        since_iso = datetime.fromtimestamp(now.timestamp() - minutes * 60, tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        comments = gh_fetch_comments(since_iso=since_iso, per_page=30)
        if not comments:
            continue
        latest = max(comments, key=lambda c: int(c["id"]))
        for _ in range(8):
            if len(comments) < 30:
                break
            next_since = max(c.get("updated_at") or c.get("created_at") or since_iso for c in comments)
            if next_since == since_iso:
                break
            since_iso = next_since
            comments = gh_fetch_comments(since_iso=since_iso, per_page=30)
            if comments:
                cand = max(comments, key=lambda c: int(c["id"]))
                if int(cand["id"]) > int(latest["id"]):
                    latest = cand
        return latest
    comments = gh_fetch_comments(since_iso=None, per_page=30)
    return max(comments, key=lambda c: int(c["id"])) if comments else None


def load_state() -> dict:
    if STATE_FILE.exists():
        return json.loads(STATE_FILE.read_text(encoding="utf-8"))
    return {"last_comment_id": 0, "last_seen_iso": "1970-01-01T00:00:00Z", "updated_at": None}


def save_state(state: dict) -> None:
    HERE.mkdir(parents=True, exist_ok=True)
    tmp = STATE_FILE.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(state, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, STATE_FILE)


def is_ignored_automated(body: str) -> bool:
    stripped = body.lstrip()
    if not stripped:
        return True
    return any(stripped.startswith(prefix) for prefix in IGNORE_PREFIXES)


def resolve_targets(body: str, threads: dict[str, str]) -> tuple[list[Path], list[tuple[str, str]], list[str]]:
    tags = []
    for m in TAG_RE.finditer(body):
        t = m.group(1).lower()
        if t not in tags:
            tags.append(t)
    if not tags:
        return [], [], []

    order_files: list[Path] = []
    codex_targets: list[tuple[str, str]] = []

    def add_order(key: str) -> None:
        p = CLAUDE_ORDER_FILES.get(key)
        if p and p not in order_files:
            order_files.append(p)

    def add_codex(name: str) -> None:
        tid = threads.get(name.lower())
        if tid and (name, tid) not in codex_targets:
            codex_targets.append((name, tid))

    for tag in tags:
        if tag == "all":
            add_order("claude")
            add_order("tat-planet")
            add_order("tat-town")
            add_codex("astra-orch")
        elif tag == "claude":
            add_order("claude")
            add_order("tat-planet")
            add_order("tat-town")
        elif tag in ("tat-planet", "tat-town"):
            add_order(tag)
        elif tag in ("codex", "astra"):
            add_codex("astra-orch")
        elif tag.startswith("mgr-"):
            add_codex(tag)

    return order_files, codex_targets, tags


def prepend_order_file(path: Path, header: str, body: str) -> None:
    existing = path.read_text(encoding="utf-8", errors="replace") if path.exists() else ""
    block = f"{header}\n{body}\n\n---\n\n"
    path.write_text(block + existing, encoding="utf-8", newline="\n")


def append_news(line: str) -> None:
    with NEWS_FILE.open("a", encoding="utf-8", newline="\n") as fh:
        fh.write("\n" + line + "\n")


def send_codex_message(name: str, tid: str, text: str) -> tuple[bool, str]:
    proc = subprocess.run(
        [sys.executable, str(CODEX_MSG), "send", tid, text],
        capture_output=True,
        text=True,
        encoding="utf-8",
        timeout=30,
    )
    out = (proc.stdout or proc.stderr or "").strip()
    return proc.returncode == 0 and "turn/start:" in out, out[:200]


def main() -> int:
    ap = argparse.ArgumentParser(description="Owner-only GitHub #3001 remote-control relay")
    ap.add_argument("--init", action="store_true", help="Seed state.json to current latest #3001 comment ID")
    ap.add_argument("--dry-run", action="store_true", help="Poll and report without writing/sending/updating state")
    args = ap.parse_args()

    if args.init:
        latest = get_latest_comment()
        if not latest:
            print("INIT_ERROR: no comments returned from #3001", file=sys.stderr)
            return 1
        state = {
            "repo": REPO,
            "issue": ISSUE,
            "last_comment_id": int(latest["id"]),
            "last_seen_iso": latest.get("updated_at") or latest.get("created_at") or datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "updated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        }
        save_state(state)
        print(f"INIT_OK last_comment_id={state['last_comment_id']} last_seen_iso={state['last_seen_iso']}")
        return 0

    if not STATE_FILE.exists():
        print("STATE_MISSING: run with --init first to avoid replaying historical comments.", file=sys.stderr)
        return 2

    state = load_state()
    last_id = int(state.get("last_comment_id", 0))
    since_iso = state.get("last_seen_iso") or "2026-12-19T01:25:00Z"
    threads = load_threads()

    comments = gh_fetch_comments(since_iso=since_iso, per_page=30)
    comments.sort(key=lambda c: int(c["id"]))

    max_id = last_id
    max_iso = since_iso
    routed_count = 0
    skipped_count = 0

    for c in comments:
        cid = int(c["id"])
        upd = c.get("updated_at") or c.get("created_at") or since_iso
        if upd > max_iso:
            max_iso = upd
        if cid <= last_id:
            continue
        if cid > max_id:
            max_id = cid

        user = (c.get("user") or {}).get("login") or ""
        assoc = c.get("author_association") or ""
        body = sanitize_text(c.get("body") or "")

        if user != OWNER_LOGIN or assoc != OWNER_ASSOC:
            skipped_count += 1
            print(f"SKIP {cid}: unauthorized ({user}/{assoc})")
            continue
        if is_ignored_automated(body):
            skipped_count += 1
            print(f"SKIP {cid}: automated/prefixed comment")
            continue

        order_files, codex_targets, tags = resolve_targets(body, threads)
        if not tags:
            skipped_count += 1
            created_u = c.get("created_at") or upd
            if not args.dry_run:
                entry = {
                    "id": cid,
                    "created_at": created_u,
                    "updated_at": upd,
                    "user": user,
                    "author_association": assoc,
                    "body": body,
                    "recorded_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                }
                with UNTAGGED_INBOX.open("a", encoding="utf-8", newline="\n") as inbox:
                    inbox.write(json.dumps(entry, ensure_ascii=False) + "\n")
                append_news(
                    f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} | relay_3001 | "
                    f"OWNER_UNTAGGED #{ISSUE}/{cid} -> owner_untagged_inbox.jsonl | {body.splitlines()[0][:180]}"
                )
            print(f"INBOX_UNTAGGED {cid}: saved to owner_untagged_inbox.jsonl (no @routing tag)")
            continue

        created = c.get("created_at") or upd
        header = f"## OWNER REMOTE-CONTROL (#{ISSUE} comment {cid}, {created}, tags: {', '.join('@'+t for t in tags)})"
        news_summary = body.splitlines()[0][:180]
        routed_names = [p.name for p in order_files] + [n for n, _ in codex_targets]

        if args.dry_run:
            print(f"DRY_RUN ROUTE {cid} tags={tags} -> {routed_names} | {news_summary}")
            routed_count += 1
            continue

        for p in order_files:
            prepend_order_file(p, header, body)

        codex_results = []
        for name, tid in codex_targets:
            ok, info = send_codex_message(name, tid, f"{header}\n{body}")
            codex_results.append(f"{name}:{'OK' if ok else 'ERR'}({info[:60]})")

        news_line = (
            f"{datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M:%S UTC')} | relay_3001 | "
            f"OWNER #{ISSUE}/{cid} [{', '.join('@'+t for t in tags)}] -> {', '.join(routed_names)} "
            f"| {news_summary}"
        )
        if codex_results:
            news_line += f" | codex={'; '.join(codex_results)}"
        append_news(news_line)
        print(f"ROUTED {cid} -> {routed_names} {codex_results}")
        routed_count += 1

    if not args.dry_run:
        state["last_comment_id"] = max_id
        state["last_seen_iso"] = max_iso
        state["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        save_state(state)

    print(
        f"RELAY_OK mode={'dry-run' if args.dry_run else 'live'} fetched={len(comments)} "
        f"routed={routed_count} skipped={skipped_count} last_comment_id={max_id} threads={len(threads)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
