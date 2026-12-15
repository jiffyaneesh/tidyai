"""Note prompts and block operations. No database.

ponytail: automatic page creates stop at depth 3. Lift that when a real subject
needs deeper auto-structure. History sent to the tutor is the last 20 messages,
and the current page text is capped at 12_000 characters.
"""

from __future__ import annotations

import json
import re
from collections.abc import Callable

from tidyai_agent.stream import ProviderError, complete_chat
from tidyai_agent.turn import BLOCK_TYPES, validate_note_op

MAX_OPS = 40
MAX_DEPTH = 3
_MAX_TEXT = 8_000
_PAGE_CAP = 12_000
# Soft target: note text should keep most of the tutor answer (filler/chatty bits can drop).
NOTE_COVERAGE_TARGET = 0.7

STUDY_SYSTEM = (
    "You are a study tutor. Explain clearly in markdown. "
    "Inline math uses $...$ (example: $E=mc^2$). "
    "Display math must sit alone on its own lines as a $$ block:\n$$\nE=mc^2\n$$\n"
    "Do not emit HTML. Prefer headings, short paragraphs, lists, and tables when they help study later."
)

NOTE_SYSTEM = """You update study notes after a tutor answer. Return JSON only, no markdown fence.
Shape: {"ops":[{"op":"insert"|"replace"|"delete", ...}]}
insert needs parentId (a page id), type, and payload.
replace needs blockId, type, payload, and seenVersion.
delete needs blockId.
Allowed types: paragraph, heading, bulleted_list_item, numbered_list_item, to_do, equation, table, callout, toggle, divider, child_page.
paragraph, callout, toggle, and list items use {"text":"..."}.
heading uses {"text":"...","level":1|2|3}.
to_do uses {"text":"...","checked":false}.
equation uses {"latex":"..."} (no $ delimiters inside).
table uses {"rows":[["cell"]]}.
child_page uses {"title":"..."} and creates a page. Do not invent page or block ids.

Coverage: keep at least ~70% of the answer's substance in notes. Drop only greetings, hedges, and "as I mentioned" filler.
Structure: start with a heading when the page is empty or the topic is new. Then short paragraphs, lists for steps/properties, equation blocks for formulas, tables when the answer has a grid.
Prefer replace when the answer corrects an existing block. Use at most 40 ops.
Split long prose into several paragraph/list blocks rather than one huge paragraph.
If the answer adds nothing worth keeping, return {"ops":[]}."""


def study_messages(history: list[dict], *, outline: str, page_text: str) -> list[dict]:
    system = (
        f"{STUDY_SYSTEM}\n\nProject outline:\n{outline[:_PAGE_CAP]}\n\n"
        f"Current page:\n{page_text[:_PAGE_CAP]}"
    )
    trimmed = history[-20:]
    return [{"role": "system", "content": system}, *trimmed]


def note_messages(*, outline: str, answer: str) -> list[dict]:
    return [
        {"role": "system", "content": NOTE_SYSTEM},
        {
            "role": "user",
            "content": (
                f"Outline:\n{outline[:_PAGE_CAP]}\n\nAnswer:\n{answer[:_PAGE_CAP]}\n\n"
                "Return JSON ops that capture ~70%+ of this answer as durable study notes."
            ),
        },
    ]


def repair_messages(bad: str) -> list[dict]:
    return [
        {"role": "system", "content": NOTE_SYSTEM},
        {
            "role": "user",
            "content": "That was not valid JSON. Return only the JSON object.\n\n" + bad[:4_000],
        },
    ]


def parse_ops_payload(text: str) -> list[dict]:
    raw = text.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    start = raw.find("{")
    end = raw.rfind("}")
    if start < 0 or end < start:
        raise ValueError("no json")
    data = json.loads(raw[start : end + 1])
    if not isinstance(data, dict) or not isinstance(data.get("ops"), list):
        raise ValueError("ops missing")
    return data["ops"]


def format_outline(pages: list[dict], blocks: list[dict]) -> str:
    by_page: dict[str, list[dict]] = {}
    for block in blocks:
        by_page.setdefault(block["page_id"], []).append(block)
    lines: list[str] = []
    for page in pages:
        lines.append(f'- page {page["id"]} depth {page["depth"]}: {page["title"]}')
        for block in by_page.get(page["id"], []):
            excerpt = _excerpt(block)[:160]
            lines.append(
                f'  - block {block["id"]} {block["type"]} v{block["version"]}: {excerpt}'
            )
    return "\n".join(lines)


def format_page(blocks: list[dict]) -> str:
    lines = []
    for block in blocks:
        lines.append(f'{block["type"]}: {_excerpt(block)}')
    return "\n".join(lines)


def _excerpt(block: dict) -> str:
    payload = block.get("payload") or {}
    if not isinstance(payload, dict):
        return ""
    if isinstance(payload.get("text"), str):
        return payload["text"]
    if isinstance(payload.get("latex"), str):
        return payload["latex"]
    if isinstance(payload.get("title"), str):
        return payload["title"]
    rows = payload.get("rows")
    if isinstance(rows, list):
        return " | ".join(str(cell) for row in rows[:2] if isinstance(row, list) for cell in row[:4])
    return ""


def clean_payload(block_type: str, payload: object) -> dict:
    if block_type not in BLOCK_TYPES:
        raise ValueError(f"unknown block type: {block_type!r}")
    if payload is None:
        payload = {}
    if not isinstance(payload, dict):
        raise ValueError("payload must be an object")
    if block_type == "divider":
        return {}
    if block_type == "equation":
        return {"latex": _text(payload.get("latex"))}
    if block_type == "table":
        return {"rows": _rows(payload.get("rows"))}
    if block_type == "child_page":
        title = _text(payload.get("title"))
        if not title:
            raise ValueError("child page needs a title")
        cleaned = {"title": title}
        page_id = payload.get("pageId")
        if isinstance(page_id, str) and page_id:
            cleaned["pageId"] = page_id
        return cleaned
    text = _text(payload.get("text"))
    if block_type == "heading":
        level = payload.get("level", 2)
        if not isinstance(level, int) or isinstance(level, bool) or level not in {1, 2, 3}:
            level = 2
        return {"text": text, "level": level}
    if block_type == "to_do":
        return {"text": text, "checked": payload.get("checked") is True}
    return {"text": text}


def _text(value: object) -> str:
    if not isinstance(value, str):
        return ""
    return value[:_MAX_TEXT]


def _rows(value: object) -> list[list[str]]:
    if not isinstance(value, list):
        raise ValueError("table rows must be a list")
    rows: list[list[str]] = []
    for row in value[:20]:
        if not isinstance(row, list):
            continue
        rows.append([_text(cell)[:500] for cell in row[:8]])
    if not rows:
        raise ValueError("table needs rows")
    return rows


def apply_note_ops(
    pages: list[dict],
    blocks: list[dict],
    ops: list[dict],
    *,
    project_id: str,
    new_id: Callable[[], str],
) -> dict:
    """Copy pages and blocks, apply up to MAX_OPS ops, skip the ones that do not fit."""
    next_pages = [dict(page) for page in pages]
    next_blocks = [dict(block) for block in blocks]
    pages_by_id = {page["id"]: page for page in next_pages}
    touched: list[str] = []
    skipped: list[str] = []

    def touch(page_id: str) -> None:
        if page_id not in touched:
            touched.append(page_id)

    for op in ops[:MAX_OPS]:
        if not isinstance(op, dict):
            skipped.append("ignored a note op that was not an object")
            continue
        try:
            validate_note_op(op)
            _apply_one(op, pages_by_id, next_pages, next_blocks, project_id, new_id, touch)
        except ValueError as exc:
            skipped.append(str(exc))
    if len(ops) > MAX_OPS:
        skipped.append(f"ignored note ops past the first {MAX_OPS}")
    return {
        "pages": next_pages,
        "blocks": next_blocks,
        "touchedPageIds": touched,
        "skipped": skipped,
    }


def ops_text_coverage(ops: list[dict], answer: str) -> float:
    """Rough substance share kept in note ops. Used by tests; not a gate at runtime."""
    answer_words = _words(answer)
    if not answer_words:
        return 1.0
    kept = " ".join(_op_text(op) for op in ops if isinstance(op, dict))
    kept_words = _words(kept)
    if not kept_words:
        return 0.0
    overlap = sum(1 for word in answer_words if word in kept_words)
    return overlap / len(answer_words)


def _words(text: str) -> set[str]:
    return {token for token in re.findall(r"[a-z0-9]+", text.lower()) if len(token) > 2}


def _op_text(op: dict) -> str:
    payload = op.get("payload")
    if not isinstance(payload, dict):
        return ""
    parts = [str(payload.get("text") or ""), str(payload.get("latex") or ""), str(payload.get("title") or "")]
    rows = payload.get("rows")
    if isinstance(rows, list):
        for row in rows:
            if isinstance(row, list):
                parts.extend(str(cell) for cell in row)
    return " ".join(parts)


def _apply_one(op, pages_by_id, pages, blocks, project_id, new_id, touch) -> None:
    kind = op["op"]
    if kind == "delete":
        block = _find(blocks, op["blockId"])
        if block is None:
            raise ValueError("delete missed the block")
        blocks.remove(block)
        touch(block["page_id"])
        return
    payload = clean_payload(op["type"], op.get("payload"))
    if kind == "replace":
        block = _find(blocks, op["blockId"])
        if block is None:
            raise ValueError("replace missed the block")
        seen = op.get("seenVersion")
        if isinstance(seen, int) and not isinstance(seen, bool) and seen != block["version"]:
            raise ValueError("block changed since the outline was read")
        if op["type"] == "child_page" and block["type"] != "child_page":
            raise ValueError("cannot turn a block into a page reference")
        block["type"] = op["type"]
        block["payload"] = payload
        block["version"] = block["version"] + 1
        touch(block["page_id"])
        return
    parent = pages_by_id.get(op["parentId"])
    if parent is None:
        raise ValueError("insert parent is not a page")
    if op["type"] == "child_page":
        if parent["depth"] + 1 > MAX_DEPTH:
            raise ValueError("page is already nested 3 deep")
        page_id = payload.get("pageId")
        if page_id is None:
            page_id = new_id()
            position = _next_position(pages, parent["id"])
            page = {
                "id": page_id,
                "project_id": project_id,
                "parent_id": parent["id"],
                "title": payload["title"],
                "depth": parent["depth"] + 1,
                "position": position,
            }
            pages.append(page)
            pages_by_id[page_id] = page
            touch(page_id)
        elif page_id not in pages_by_id:
            raise ValueError("child page does not exist")
        payload = {"title": payload["title"], "pageId": page_id}
    block_id = new_id()
    position = _next_position(blocks, parent["id"], page_key="page_id")
    blocks.append(
        {
            "id": block_id,
            "page_id": parent["id"],
            "position": position,
            "type": op["type"],
            "payload": payload,
            "version": 1,
        }
    )
    touch(parent["id"])


def _find(blocks: list[dict], block_id: str) -> dict | None:
    for block in blocks:
        if block["id"] == block_id:
            return block
    return None


def _next_position(rows: list[dict], parent_id: str, page_key: str = "parent_id") -> int:
    positions = [row["position"] for row in rows if row.get(page_key) == parent_id]
    return (max(positions) + 1) if positions else 0


async def _complete_json(messages: list[dict], **provider) -> str:
    """Prefer json_object on openai_chat; fall back when the host rejects the field."""
    if provider.get("protocol") == "openai_chat":
        try:
            return await complete_chat(messages=messages, json_object=True, **provider)
        except ProviderError as exc:
            # Groq and others sometimes 400 on response_format for a given model.
            if "400" not in exc.message and "response_format" not in exc.message.lower():
                raise
    return await complete_chat(messages=messages, **provider)


def dense_retry_messages(*, outline: str, answer: str, ops: list[dict], coverage: float) -> list[dict]:
    return [
        {"role": "system", "content": NOTE_SYSTEM},
        {
            "role": "user",
            "content": (
                f"Outline:\n{outline[:_PAGE_CAP]}\n\nAnswer:\n{answer[:_PAGE_CAP]}\n\n"
                f"Prior ops covered only ~{int(coverage * 100)}% of the answer (target "
                f"~{int(NOTE_COVERAGE_TARGET * 100)}%). Return a fuller JSON ops patch that "
                "keeps more substance. Prefer more short blocks over one thin summary.\n\n"
                f"Prior ops:\n{json.dumps({'ops': ops})[:4_000]}"
            ),
        },
    ]


async def note_ops_from_answer(*, outline: str, answer: str, **provider) -> tuple[list[dict], str | None]:
    """Return ops. The second value is a safe status when parsing fails."""
    text = await _complete_json(note_messages(outline=outline, answer=answer), **provider)
    if not text.strip():
        return [], "Notes not updated. The provider returned an empty note patch."
    try:
        ops = parse_ops_payload(text)
    except (ValueError, json.JSONDecodeError):
        repaired = await _complete_json(repair_messages(text), **provider)
        try:
            ops = parse_ops_payload(repaired)
        except (ValueError, json.JSONDecodeError):
            return [], "Notes not updated. The provider did not return valid note JSON."
    if not ops:
        return ops, None
    coverage = ops_text_coverage(ops, answer)
    if coverage >= NOTE_COVERAGE_TARGET:
        return ops, None
    # One denser retry. Keep the better of the two; never fail the turn on coverage alone.
    try:
        denser = await _complete_json(
            dense_retry_messages(outline=outline, answer=answer, ops=ops, coverage=coverage),
            **provider,
        )
        retry_ops = parse_ops_payload(denser)
    except (ProviderError, ValueError, json.JSONDecodeError):
        return ops, None
    if ops_text_coverage(retry_ops, answer) > coverage:
        return retry_ops, None
    return ops, None
