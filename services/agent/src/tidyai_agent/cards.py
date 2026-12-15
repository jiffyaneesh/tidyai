"""Flashcard extract + topic keys. No database. Scheduling stays in the API (fsrs)."""

from __future__ import annotations

import json
import re

from tidyai_agent.notes import _complete_json
from tidyai_agent.stream import ProviderError

MAX_CARDS = 3

CARD_SYSTEM = """You create short study flashcards from a tutor answer. Return JSON only.
Shape: {"cards":[{"topic":"...","front":"...","back":"..."}]}
Rules:
- At most 3 cards. One card per distinct topic the answer actually taught.
- front is a short question. back is a short answer (LaTeX ok, no HTML).
- topic is a short noun phrase used for dedupe (e.g. "torque").
- Skip greetings and filler. If nothing is worth a card, return {"cards":[]}.
"""


def topic_key(topic: str) -> str:
    cleaned = re.sub(r"[^a-z0-9]+", " ", (topic or "").lower())
    return re.sub(r"\s+", " ", cleaned).strip()[:120]


def parse_cards_payload(text: str) -> list[dict]:
    raw = text.strip()
    if raw.startswith("```"):
        raw = re.sub(r"^```(?:json)?\s*", "", raw)
        raw = re.sub(r"\s*```$", "", raw)
    data = json.loads(raw)
    if not isinstance(data, dict) or not isinstance(data.get("cards"), list):
        raise ValueError("cards missing")
    out: list[dict] = []
    for item in data["cards"][:MAX_CARDS]:
        if not isinstance(item, dict):
            continue
        key = topic_key(str(item.get("topic") or item.get("front") or ""))
        front = str(item.get("front") or "").strip()
        back = str(item.get("back") or "").strip()
        if not key or not front or not back:
            continue
        out.append({"topicKey": key, "front": front[:500], "back": back[:2000]})
    return out


def card_messages(*, answer: str, existing: list[str]) -> list[dict]:
    known = ", ".join(existing[:40]) or "(none)"
    return [
        {"role": "system", "content": CARD_SYSTEM},
        {
            "role": "user",
            "content": (
                f"Existing topics in this subject: {known}\n\n"
                f"Answer:\n{answer[:12_000]}\n\n"
                "Return JSON cards. Prefer new topics. If an existing topic needs a better "
                "front/back, still emit it with that topic so the server can update."
            ),
        },
    ]


async def cards_from_answer(*, answer: str, existing: list[str], **provider) -> list[dict]:
    """Return up to MAX_CARDS. Empty on soft failure — never fail the turn."""
    try:
        text = await _complete_json(card_messages(answer=answer, existing=existing), **provider)
        if not text.strip():
            return []
        return parse_cards_payload(text)
    except (ProviderError, ValueError, json.JSONDecodeError):
        return []
