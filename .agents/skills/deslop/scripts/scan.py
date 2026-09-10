#!/usr/bin/env python3
"""Scan a draft. Print one JSON object per finding, then a summary. Wipe the temp dir."""

from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from typing import Any

VALE_PACKAGES = [
    "https://github.com/tbhb/vale-ai-tells/releases/download/v1.31.0/ai-tells.zip",
    "https://github.com/ammil-industries/vale-signs-of-ai-writing/releases/latest/download/signs-of-ai-writing.zip",
    "https://github.com/errata-ai/proselint/releases/latest/download/proselint.zip",
    "https://github.com/errata-ai/write-good/releases/latest/download/write-good.zip",
]
DESLOP_ZIP = "https://github.com/JMill/deslop/releases/latest/download/Deslop.zip"

VALE_STYLES = "Vale, proselint, write-good, ai-tells, signs-of-ai-writing"


def emit(obj: dict[str, Any]) -> None:
    sys.stdout.write(json.dumps(obj, ensure_ascii=True) + "\n")


def severity_of(raw: Any) -> str:
    text = str(raw or "warning").strip().lower()
    if text in {"error", "high", "fatal"}:
        return "error"
    if text in {"warning", "warn", "medium"}:
        return "warning"
    return "suggestion"


def line_from_offset(text: str, offset: int) -> int:
    if offset <= 0:
        return 1
    return text.count("\n", 0, min(len(text), offset)) + 1


def run(
    argv: list[str],
    cwd: Path,
    timeout: int = 90,
) -> subprocess.CompletedProcess[str] | None:
    try:
        return subprocess.run(
            argv,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None


def write_vale_ini(work: Path, packages: list[str], styles: str) -> None:
    (work / "styles").mkdir(parents=True, exist_ok=True)
    body = (
        f"StylesPath = styles\n"
        f"MinAlertLevel = suggestion\n"
        f"Packages = {', '.join(packages)}\n"
        f"\n"
        f"[*.{{md,mdx,txt}}]\n"
        f"BasedOnStyles = {styles}\n"
        f"write-good.E-Prime = NO\n"
    )
    (work / ".vale.ini").write_text(body, encoding="utf-8")


def parse_vale(payload: str, dest_to_src: dict[Path, Path]) -> list[dict[str, Any]]:
    try:
        data = json.loads(payload)
    except json.JSONDecodeError:
        return []
    if not isinstance(data, dict):
        return []
    findings: list[dict[str, Any]] = []
    for dest_text, alerts in data.items():
        dest = Path(dest_text)
        src = dest_to_src.get(dest, dest)
        if not isinstance(alerts, list):
            continue
        for alert in alerts:
            if not isinstance(alert, dict):
                continue
            findings.append(
                {
                    "tool": "vale",
                    "path": str(src),
                    "line": int(alert.get("Line") or 1),
                    "rule": str(alert.get("Check") or "vale"),
                    "severity": severity_of(alert.get("Severity")),
                    "excerpt": str(alert.get("Match") or alert.get("Message") or "")[:240],
                }
            )
    return findings


def scan_vale(
    work: Path,
    dests: list[Path],
    dest_to_src: dict[Path, Path],
    skipped: list[str],
) -> list[dict[str, Any]]:
    vale = shutil.which("vale")
    if not vale:
        skipped.append("vale")
        return []

    packages = list(VALE_PACKAGES)
    styles = VALE_STYLES
    write_vale_ini(work, packages + [DESLOP_ZIP], styles + ", Deslop")
    synced = run([vale, "sync"], cwd=work, timeout=120)
    if synced is None or synced.returncode != 0:
        write_vale_ini(work, packages, styles)
        synced = run([vale, "sync"], cwd=work, timeout=120)
        if synced is None or synced.returncode != 0:
            skipped.append("vale")
            return []

    names = [dest.name for dest in dests]
    result = run([vale, "--output=JSON", *names], cwd=work, timeout=90)
    if result is None:
        skipped.append("vale")
        return []
    return parse_vale(result.stdout, dest_to_src)


def parse_sloplint_json(payload: str, default_path: Path) -> list[dict[str, Any]]:
    try:
        data = json.loads(payload)
    except json.JSONDecodeError:
        return []
    notes: list[Any]
    if isinstance(data, list):
        notes = data
    elif isinstance(data, dict):
        notes = []
        for path_text, items in data.items():
            if isinstance(items, list):
                for item in items:
                    if isinstance(item, dict) and "path" not in item:
                        item = dict(item)
                        item["path"] = path_text
                    notes.append(item)
            elif path_text in {"path", "line", "rule", "severity", "excerpt"}:
                notes = [data]
                break
    else:
        return []
    findings: list[dict[str, Any]] = []
    for note in notes:
        if not isinstance(note, dict):
            continue
        findings.append(
            {
                "tool": "sloplint",
                "path": str(note.get("path") or default_path),
                "line": int(note.get("line") or 1),
                "rule": str(note.get("rule") or note.get("id") or "sloplint"),
                "severity": severity_of(note.get("severity")),
                "excerpt": str(note.get("excerpt") or note.get("message") or "")[:240],
            }
        )
    return findings


def scan_sloplint(
    dest: Path,
    src: Path,
    skipped: list[str],
) -> list[dict[str, Any]]:
    binary = shutil.which("sloplint")
    if not binary:
        skipped.append("sloplint")
        return []

    attempts = (
        [binary, "check", "--markdown", "-o", "json", dest.name],
        [binary, "-o", "json", "check", dest.name],
        [binary, dest.name],
    )
    for argv in attempts:
        result = run(argv, cwd=dest.parent)
        if result is None:
            continue
        findings = parse_sloplint_json(result.stdout, src)
        if findings:
            return findings
        if result.stdout.strip().startswith("{") or result.stdout.strip().startswith("["):
            return []
        if result.returncode in {0, 1} and result.stdout.strip():
            findings = []
            for raw_line in result.stdout.splitlines():
                if not raw_line.strip():
                    continue
                findings.append(
                    {
                        "tool": "sloplint",
                        "path": str(src),
                        "line": 1,
                        "rule": "sloplint",
                        "severity": "warning",
                        "excerpt": raw_line[:240],
                    }
                )
            return findings
        if result.returncode in {0, 1}:
            return []
    skipped.append("sloplint")
    return []


def parse_slopscore(payload: str, src: Path, text: str) -> list[dict[str, Any]]:
    try:
        data = json.loads(payload)
    except json.JSONDecodeError:
        return []
    evidence = data.get("evidence") if isinstance(data, dict) else None
    if not isinstance(evidence, list):
        return []
    findings: list[dict[str, Any]] = []
    for item in evidence:
        if not isinstance(item, dict):
            continue
        start = int(item.get("start_char") or 0)
        findings.append(
            {
                "tool": "slopscore",
                "path": str(src),
                "line": line_from_offset(text, start),
                "rule": str(item.get("rule_id") or "slopscore"),
                "severity": severity_of(item.get("severity")),
                "excerpt": str(item.get("span") or item.get("explanation") or "")[:240],
            }
        )
    return findings


def scan_slopscore(
    dest: Path,
    src: Path,
    skipped: list[str],
) -> list[dict[str, Any]]:
    binary = shutil.which("slopscore-lint")
    if not binary:
        skipped.append("slopscore")
        return []
    result = run(
        [binary, "scan", dest.name, "--format", "json", "--fail-on", "none"],
        cwd=dest.parent,
    )
    if result is None:
        skipped.append("slopscore")
        return []
    text = dest.read_text(encoding="utf-8")
    return parse_slopscore(result.stdout, src, text)


def parse_slopsift(payload: str, dest_to_src: dict[Path, Path], fallback: Path) -> list[dict[str, Any]]:
    blobs: list[Any] = []
    stripped = payload.strip()
    if not stripped:
        return []
    try:
        loaded = json.loads(stripped)
        blobs.append(loaded)
    except json.JSONDecodeError:
        for line in stripped.splitlines():
            try:
                blobs.append(json.loads(line))
            except json.JSONDecodeError:
                continue
    files: list[dict[str, Any]] = []
    for blob in blobs:
        if isinstance(blob, list):
            files.extend(item for item in blob if isinstance(item, dict))
        elif isinstance(blob, dict):
            files.append(blob)
    findings: list[dict[str, Any]] = []
    for file_result in files:
        dest_text = str(file_result.get("filePath") or fallback)
        src = dest_to_src.get(Path(dest_text), Path(dest_text))
        messages = file_result.get("messages")
        if not isinstance(messages, list):
            continue
        for message in messages:
            if not isinstance(message, dict):
                continue
            findings.append(
                {
                    "tool": "slopsift",
                    "path": str(src),
                    "line": int(message.get("line") or 1),
                    "rule": str(message.get("ruleId") or "slopsift"),
                    "severity": severity_of(message.get("severity") or message.get("level")),
                    "excerpt": str(message.get("text") or message.get("message") or "")[:240],
                }
            )
    return findings


def scan_slopsift(
    dests: list[Path],
    dest_to_src: dict[Path, Path],
    skipped: list[str],
) -> list[dict[str, Any]]:
    binary = shutil.which("slopsift")
    argv_prefix: list[str] | None = None
    if binary:
        argv_prefix = [binary]
    if argv_prefix is None:
        skipped.append("slopsift")
        return []
    names = [dest.name for dest in dests]
    for fmt in ("json-lines", "json"):
        result = run([*argv_prefix, *names, "--format", fmt], cwd=dests[0].parent)
        if result is None:
            continue
        findings = parse_slopsift(result.stdout, dest_to_src, dest_to_src[dests[0]])
        if findings or result.returncode in {0, 1}:
            return findings
    skipped.append("slopsift")
    return []


def copy_drafts(paths: list[Path], work: Path) -> tuple[list[Path], dict[Path, Path]]:
    dests: list[Path] = []
    dest_to_src: dict[Path, Path] = {}
    used: set[str] = set()
    for index, src in enumerate(paths):
        name = src.name
        if name in used:
            name = f"{index}-{src.name}"
        used.add(name)
        dest = work / name
        shutil.copy2(src, dest)
        dests.append(dest)
        dest_to_src[dest] = src
        dest_to_src[dest.resolve()] = src
        # Scanners run with cwd=work and report the bare name they were given.
        dest_to_src[Path(name)] = src
    return dests, dest_to_src


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Scan a draft for AI-isms. Print JSONL findings. Wipe the temp copy."
    )
    parser.add_argument("paths", nargs="+", help="Draft files to scan")
    return parser.parse_args(argv)


def main(argv: list[str]) -> int:
    args = parse_args(argv)
    sources: list[Path] = []
    for raw in args.paths:
        path = Path(raw)
        if not path.is_file():
            sys.stderr.write(f"deslop: not a file: {path}\n")
            return 2
        sources.append(path)

    work = Path(tempfile.mkdtemp(prefix="deslop-"))
    findings: list[dict[str, Any]] = []
    skipped: list[str] = []
    try:
        dests, dest_to_src = copy_drafts(sources, work)
        findings.extend(scan_vale(work, dests, dest_to_src, skipped))
        for dest in dests:
            src = dest_to_src[dest]
            findings.extend(scan_sloplint(dest, src, skipped))
            findings.extend(scan_slopscore(dest, src, skipped))
        findings.extend(scan_slopsift(dests, dest_to_src, skipped))
    finally:
        shutil.rmtree(work, ignore_errors=True)

    unique_skipped = sorted(set(skipped))
    for finding in findings:
        emit(finding)

    error_count = sum(1 for finding in findings if finding["severity"] == "error")
    emit(
        {
            "ok": error_count == 0,
            "findings": len(findings),
            "skipped": unique_skipped,
        }
    )
    return 1 if error_count else 0


if __name__ == "__main__":
    # tempfile.mkdtemp is enough. The finally block always wipes.
    os.environ.setdefault("PYTHONUNBUFFERED", "1")
    raise SystemExit(main(sys.argv[1:]))
