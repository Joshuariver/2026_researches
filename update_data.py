"""Regenerate app/data.js from research_report_*.md files in the parent folder.
Run from this directory or the project root:
  python app/update_data.py
"""
from __future__ import annotations

import datetime as dt
import json
import pathlib
import re

APP_DIR = pathlib.Path(__file__).resolve().parent
ROOT = APP_DIR.parent


def parse_report(path: pathlib.Path) -> dict:
    text = path.read_text(encoding="utf-8")
    title = re.search(r"^#\s+(.+)", text, re.M)
    meta = re.search(r"^>\s*(.+)", text, re.M)
    date = re.search(r"작성일:\s*([0-9-]+)", text)
    summary_match = re.search(r"## Executive Summary\s+(.+?)(?=\n---|\n##\s)", text, re.S)
    summary = re.sub(r"\s+", " ", summary_match.group(1)).strip() if summary_match else ""

    questions = []
    q_match = re.search(r"핵심 질문은 다음과 같다\.\s*(.+?)(?=\n---|\n##\s)", text, re.S)
    if q_match:
        questions = [
            re.sub(r"^\d+\.\s*", "", line.strip())
            for line in q_match.group(1).splitlines()
            if re.match(r"\d+\.", line.strip())
        ]

    findings = []
    for heading in re.finditer(r"^###\s+(.+)$", text, re.M):
        value = heading.group(1).strip()
        if not value.startswith(("출처", "참고")):
            findings.append(value)

    links = sorted(set(re.findall(r"https?://[^\s)\]>]+", text)))
    tags = []
    for tag in ["AI", "제조", "워크플로우", "인간", "에이전트", "품질", "공정", "물류", "거버넌스", "자동화", "RACI"]:
        if tag.lower() in text.lower() or tag in text:
            tags.append(tag)

    rel = path.relative_to(ROOT).as_posix()
    return {
        "id": path.stem,
        "file": "../" + rel,
        "title": title.group(1).strip() if title else path.stem,
        "date": date.group(1) if date else "",
        "meta": meta.group(1).strip() if meta else "",
        "summary": summary,
        "questions": questions,
        "findings": findings[:24],
        "links": links,
        "wordCount": len(re.findall(r"\S+", text)),
        "charCount": len(text),
        "confidence": {key: text.count(f"[{key}]") for key in ["고신뢰", "중신뢰", "미검증"]},
        "tags": tags,
        "content": text,
    }


def main() -> None:
    reports = [parse_report(path) for path in sorted(ROOT.glob("research_report_*.md"))]
    workspaces = []
    for directory in sorted(path for path in ROOT.glob("_workspace*") if path.is_dir()):
        files = []
        for file_path in sorted(directory.glob("*.md")):
            text = file_path.read_text(encoding="utf-8")
            heading = re.search(r"^#\s+(.+)", text, re.M)
            files.append({
                "file": "../" + file_path.relative_to(ROOT).as_posix(),
                "name": file_path.name,
                "title": heading.group(1).strip() if heading else file_path.stem,
                "chars": len(text),
            })
        workspaces.append({"dir": directory.name, "files": files})

    payload = {"generatedAt": dt.datetime.now().isoformat(timespec="seconds"), "reports": reports, "workspaces": workspaces}
    (APP_DIR / "data.js").write_text(
        "window.RESEARCH_DATA = " + json.dumps(payload, ensure_ascii=True, indent=2) + ";\n",
        encoding="utf-8",
    )
    print(f"Indexed {len(reports)} reports into {APP_DIR / 'data.js'}")


if __name__ == "__main__":
    main()
