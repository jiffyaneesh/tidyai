"""HTTP boundary. Transactions live here. Provider keys are read and forgotten."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from typing import Literal
from uuid import uuid4

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import JSONResponse, StreamingResponse
from psycopg import OperationalError
from pydantic import BaseModel, Field
from starlette.middleware.sessions import SessionMiddleware

from tidyai_agent.cards import cards_from_answer
from tidyai_agent.notes import (
    apply_note_ops,
    clean_payload,
    format_outline,
    format_page,
    note_ops_from_answer,
    study_messages,
)
from tidyai_agent.retrieve import (
    SEARCH_TOOLS,
    TOOL_HINT,
    ToolAssembler,
    ToolCall,
    append_tool_results,
    format_hits,
)
from tidyai_agent.stream import (
    PROTOCOLS,
    ProviderError,
    check_base_url,
    check_model,
    configure_egress,
    embed_texts,
    stream_chat,
)
from tidyai_agent.turn import route_turn
from tidyai_agent.websearch import format_web_hits, native_web_search, rewrite_search_query, search_web
from tidyai_api import db, mailer
from tidyai_api.auth_routes import AuthError, current_user
from tidyai_api.auth_routes import router as auth_router
from tidyai_api.config import settings
from tidyai_api.security import HttpHardening, OriginGuard

configure_egress(allow_private=not settings.hosted)
log = logging.getLogger("tidyai.turn")
_schema_lock = asyncio.Lock()
_PURGE_INTERVAL = 3600.0


async def _ensure_schema(app: FastAPI) -> None:
    if app.state.schema_ready:
        return
    async with _schema_lock:
        if app.state.schema_ready:
            return
        await db.init_schema()
        app.state.schema_ready = True
        app.state.last_purge = time.monotonic()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.schema_ready = False
    app.state.last_purge = 0.0
    db.open_pool()
    try:
        await _ensure_schema(app)
    except OperationalError:
        log.warning("Database unavailable at startup; will initialize schema when it comes up.")
    yield
    await mailer.drain()
    await db.close_pool()


# contracts/openapi.yaml is the contract; the generated docs are only attack surface.
app = FastAPI(title="tidyai", version="0.1.0", lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
# The web app reaches the API same-origin through a proxy at /api, so there is no CORS.
# Holds only Google OAuth state + PKCE verifier between redirect and callback.
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.session_secret,
    session_cookie="tidyai_oauth",
    max_age=600,
    same_site="lax",
    https_only=settings.cookie_secure,
)
app.add_middleware(OriginGuard, allowed_origins=settings.app_origins)
app.add_middleware(HttpHardening, hsts=settings.cookie_secure)
app.include_router(auth_router)


@app.exception_handler(AuthError)
async def auth_error(_request: Request, exc: AuthError) -> JSONResponse:
    return JSONResponse(
        {"code": exc.code, "message": exc.message},
        status_code=exc.status,
        headers={"Cache-Control": "no-store"},
    )


@app.exception_handler(OperationalError)
async def db_error(_request: Request, _exc: OperationalError) -> JSONResponse:
    return db_down()


async def owned(user: str, kind: Literal["project", "chat", "block"], item_id: str) -> str:
    """Project id for a resource the user owns. Someone else's id is a 404, same as a missing one."""
    project_id = await db.owned_project(user, kind, item_id)
    if project_id is None:
        raise HTTPException(status_code=404, detail=f"{kind.capitalize()} not found.")
    return project_id


class ProjectIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)


class ChatIn(BaseModel):
    title: str = Field(default="Untitled chat", min_length=1, max_length=200)


class TurnIn(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    protocol: Literal["openai_chat", "gemini"]
    baseUrl: str
    model: str
    patchModel: str | None = None
    pageId: str | None = None
    embeddingModel: str | None = None
    embeddingBaseUrl: str | None = None
    mode: Literal["notes", "web", "practice"] = "web"


class BlockIn(BaseModel):
    version: int
    payload: dict


class PageBlockIn(BaseModel):
    id: str = Field(min_length=1, max_length=80)
    type: str = Field(min_length=1, max_length=64)
    payload: dict = Field(default_factory=dict)


class PageBlocksIn(BaseModel):
    blocks: list[PageBlockIn] = Field(default_factory=list, max_length=500)


def sse(event: str, data: str) -> str:
    lines = "".join(f"data: {line}\n" for line in data.split("\n"))
    return f"event: {event}\n{lines}\n"


def block_out(row: dict) -> dict:
    return {
        "id": row["id"],
        "pageId": row["page_id"],
        "position": row["position"],
        "type": row["type"],
        "payload": row["payload"],
        "version": row["version"],
    }


def page_out(row: dict, blocks: list[dict] | None = None) -> dict:
    data = {
        "id": row["id"],
        "parentId": row["parent_id"],
        "title": row["title"],
        "depth": row["depth"],
        "position": row["position"],
    }
    if blocks is not None:
        data["blocks"] = [block_out(block) for block in blocks]
    return data


def db_down() -> JSONResponse:
    return JSONResponse(
        {"code": "db_down", "message": "Database is not running."},
        status_code=503,
    )


@app.get("/health")
async def health():
    try:
        await _ensure_schema(app)
        async with await db.connect() as conn:
            await conn.execute("SELECT 1")
            if time.monotonic() - getattr(app.state, "last_purge", 0.0) > _PURGE_INTERVAL:
                await db.purge_expired(conn)
                await conn.commit()
                app.state.last_purge = time.monotonic()
        return {"status": "ok", "db": "ok"}
    except OperationalError:
        return JSONResponse({"status": "degraded", "db": "down"}, status_code=503)


@app.get("/v1/projects")
async def projects(user: str = Depends(current_user)):
    try:
        return await db.list_projects(user)
    except OperationalError:
        return db_down()


@app.post("/v1/projects", status_code=201)
async def create_project(body: ProjectIn, user: str = Depends(current_user)):
    try:
        return await db.create_project(user, body.title.strip())
    except OperationalError:
        return db_down()


@app.get("/v1/projects/{project_id}/chats")
async def chats(project_id: str, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        rows = await db.list_chats(project_id)
    except OperationalError:
        return db_down()
    return rows


@app.post("/v1/projects/{project_id}/chats", status_code=201)
async def create_chat(project_id: str, body: ChatIn, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        chat = await db.create_chat(project_id, body.title.strip())
    except OperationalError:
        return db_down()
    if chat is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return chat


@app.patch("/v1/chats/{chat_id}")
async def patch_chat(chat_id: str, body: ChatIn, user: str = Depends(current_user)):
    title = body.title.strip()
    if not title:
        raise HTTPException(status_code=422, detail="Title cannot be empty.")
    await owned(user, "chat", chat_id)
    try:
        chat = await db.update_chat_title(chat_id, title)
    except OperationalError:
        return db_down()
    if chat is None:
        raise HTTPException(status_code=404, detail="Chat not found.")
    return chat


@app.get("/v1/chats/{chat_id}/messages")
async def messages(chat_id: str, user: str = Depends(current_user)):
    await owned(user, "chat", chat_id)
    try:
        rows = await db.list_messages(chat_id)
    except OperationalError:
        return db_down()
    if rows is None:
        raise HTTPException(status_code=404, detail="Chat not found.")
    return rows


@app.get("/v1/projects/{project_id}/pages")
async def pages(project_id: str, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        rows = await db.list_pages(project_id)
    except OperationalError:
        return db_down()
    if rows is None:
        raise HTTPException(status_code=404, detail="Project not found.")
    return [page_out(row) for row in rows]


@app.post("/v1/projects/{project_id}/notes/undo")
async def undo_notes(project_id: str, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        touched = await db.undo_note_revision(project_id)
        if touched is None:
            raise HTTPException(status_code=404, detail="Nothing to undo.")
        await db.sync_project_chunks(project_id)
    except OperationalError:
        return db_down()
    return {"touchedPageIds": touched}


class ReviewIn(BaseModel):
    rating: int = Field(ge=1, le=4)


@app.get("/v1/projects/{project_id}/cards/due")
async def due_cards(project_id: str, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        rows = await db.list_due_cards(project_id)
        return {"cards": rows, "dueCount": await db.count_due_cards(project_id)}
    except OperationalError:
        return db_down()


@app.post("/v1/cards/{card_id}/review")
async def review_card(card_id: str, body: ReviewIn, user: str = Depends(current_user)):
    # Scope through the card's project ownership.
    try:
        async with await db.connect() as conn:
            row = await (
                await conn.execute(
                    """
                    SELECT c.id FROM cards c
                    JOIN projects p ON p.id = c.project_id
                    WHERE c.id = %s AND p.owner_id = %s
                    """,
                    (card_id, user),
                )
            ).fetchone()
        if row is None:
            raise HTTPException(status_code=404, detail="Card not found.")
        updated = await db.review_card(card_id, body.rating)
    except OperationalError:
        return db_down()
    except ValueError as exc:
        return JSONResponse({"code": "bad_rating", "message": str(exc)}, status_code=400)
    if updated is None:
        raise HTTPException(status_code=404, detail="Card not found.")
    return updated


@app.get("/v1/projects/{project_id}/pages/{page_id}")
async def page(project_id: str, page_id: str, user: str = Depends(current_user)):
    await owned(user, "project", project_id)
    try:
        row = await db.get_page(project_id, page_id)
    except OperationalError:
        return db_down()
    if row is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    return page_out(row, row["blocks"])


@app.patch("/v1/blocks/{block_id}")
async def patch_block(block_id: str, body: BlockIn, user: str = Depends(current_user)):
    await owned(user, "block", block_id)
    try:
        async with await db.connect() as conn:
            cur = await conn.execute("SELECT type FROM blocks WHERE id = %s", (block_id,))
            row = await cur.fetchone()
    except OperationalError:
        return db_down()
    if row is None:
        raise HTTPException(status_code=404, detail="Block not found.")
    try:
        payload = clean_payload(row["type"], body.payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None
    try:
        saved = await db.update_block(block_id, body.version, payload)
    except OperationalError:
        return db_down()
    if saved is None:
        raise HTTPException(status_code=404, detail="Block not found.")
    if saved == "conflict":
        return JSONResponse(
            {"code": "conflict", "message": "This block changed. Reload it."},
            status_code=409,
        )
    return block_out(saved)


@app.put("/v1/projects/{project_id}/pages/{page_id}/blocks")
async def put_page_blocks(
    project_id: str, page_id: str, body: PageBlocksIn, user: str = Depends(current_user)
):
    await owned(user, "project", project_id)
    cleaned: list[dict] = []
    seen: set[str] = set()
    for item in body.blocks:
        if item.id in seen:
            raise HTTPException(status_code=400, detail="Duplicate block id.")
        seen.add(item.id)
        try:
            payload = clean_payload(item.type, item.payload)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from None
        cleaned.append({"id": item.id, "type": item.type, "payload": payload})
    try:
        saved = await db.replace_page_blocks(project_id, page_id, cleaned)
        if isinstance(saved, list):
            await db.sync_project_chunks(project_id)
    except OperationalError:
        return db_down()
    if saved is None:
        raise HTTPException(status_code=404, detail="Page not found.")
    if saved == "conflict":
        return JSONResponse(
            {"code": "conflict", "message": "A block id is already in use. Reload the page."},
            status_code=409,
        )
    return [block_out(row) for row in saved]


@app.post("/v1/chats/{chat_id}/turns")
async def create_turn(
    chat_id: str,
    body: TurnIn,
    request: Request,
    x_provider_key: str | None = Header(default=None, alias="X-Provider-Key"),
    x_embedding_key: str | None = Header(default=None, alias="X-Embedding-Key"),
    user: str = Depends(current_user),
):
    await owned(user, "chat", chat_id)
    if body.protocol not in PROTOCOLS:
        return JSONResponse(
            {"code": "bad_protocol", "message": "Protocol must be openai_chat or gemini."},
            status_code=400,
        )
    if not x_provider_key or not x_provider_key.strip():
        return JSONResponse(
            {"code": "missing_key", "message": "Add a provider key in settings."},
            status_code=401,
        )
    try:
        base = check_base_url(body.baseUrl)
        model = check_model(body.model)
        patch_model = check_model(body.patchModel) if body.patchModel else model
    except ProviderError as exc:
        return JSONResponse({"code": exc.code, "message": exc.message}, status_code=400)
    try:
        prepared = await db.prepare_turn(chat_id, body.text, body.pageId)
    except OperationalError:
        return db_down()
    if prepared is None:
        raise HTTPException(status_code=404, detail="Chat not found.")

    provider = {
        "protocol": body.protocol,
        "base_url": base,
        "api_key": x_provider_key.strip(),
        "model": model,
    }
    history = [{"role": row["role"], "content": row["content"]} for row in prepared["history"]]
    outline = format_outline(prepared["pages"], prepared["blocks"])
    page_text = format_page(prepared["pageBlocks"])
    messages = study_messages(history, outline=outline, page_text=page_text)
    mode = body.mode
    use_native_web = mode == "web" and native_web_search(body.protocol, base)
    if messages and messages[0].get("role") == "system":
        if mode == "notes":
            messages[0] = {
                **messages[0],
                "content": messages[0]["content"]
                + TOOL_HINT
                + "\n\nMode: notes. Answer only from the outline, current page, and search_notes. Do not invent outside facts. Do not propose note edits.",
            }
        elif mode == "practice":
            messages[0] = {
                **messages[0],
                "content": messages[0]["content"]
                + TOOL_HINT
                + "\n\nMode: practice. Quiz the student from the outline, current page, and search_notes only. "
                "Ask one clear question at a time (or a short set if they ask). Wait for their answer before "
                "revealing. Give brief feedback, then another question. Do not invent outside facts. Do not write notes.",
            }
        elif use_native_web:
            messages[0] = {
                **messages[0],
                "content": messages[0]["content"]
                + "\n\nMode: web. Use provider web search when the question needs current or outside facts. The session will update study notes after your answer.",
            }
        else:
            # Groq and other openai_chat hosts: server searches, then the model answers.
            messages[0] = {
                **messages[0],
                "content": messages[0]["content"]
                + "\n\nMode: web. Web search results are attached as tool output. Prefer those facts when present. The session will update study notes after your answer.",
            }
    embed = _embedding_config(body, base, provider["api_key"], x_embedding_key)

    async def events():
        try:
            await db.sync_project_chunks(prepared["projectId"])
            if embed:
                await _embed_pending(prepared["projectId"], embed)
        except (OperationalError, ProviderError):
            pass

        chunks: list[str] = []
        disconnected = False
        live = messages
        if mode == "web":
            try:
                if use_native_web:
                    async for piece in stream_chat(
                        messages=live,
                        tools=None,
                        web_search=True,
                        **provider,
                    ):
                        if await request.is_disconnected():
                            disconnected = True
                            break
                        chunks.append(piece)
                        yield sse("text", piece)
                else:
                    # Any openai_chat host (Groq, local, …): search here, then stream.
                    yield sse("status", "Searching the web")
                    web_query = rewrite_search_query(body.text) or body.text
                    web_text, web_citations = await _run_web_search(web_query)
                    if web_citations:
                        yield sse("citations", json.dumps(web_citations))
                    forced = ToolCall(
                        id="forced_web",
                        name="search_web",
                        arguments=json.dumps({"query": web_query}),
                    )
                    live = append_tool_results(live, [forced], [web_text])
                    async for piece in stream_chat(
                        messages=live,
                        tools=None,
                        web_search=False,
                        **provider,
                    ):
                        if await request.is_disconnected():
                            disconnected = True
                            break
                        chunks.append(piece)
                        yield sse("text", piece)
            except ProviderError as exc:
                text = "".join(chunks)
                if text:
                    await _save_quiet(chat_id, text)
                yield sse("error", json.dumps({"code": exc.code, "message": exc.message}))
                yield sse("done", "{}")
                return
        else:
            route = route_turn(
                body.text,
                project_has_notes=bool(prepared["blocks"]),
            )
            # P3: memory / multi-note cues force one search before the model speaks.
            if route.name in {"retrieve", "agentic"}:
                yield sse("status", "Searching notes")
                forced = ToolCall(
                    id="forced_search",
                    name="search_notes",
                    arguments=json.dumps({"query": body.text}),
                )
                result, citations = await _run_search(prepared["projectId"], forced.arguments, embed)
                if citations:
                    yield sse("citations", json.dumps(citations))
                live = append_tool_results(live, [forced], [result])
            for round_index in range(3):
                assembler = ToolAssembler()
                use_tools = round_index < 2
                try:
                    async for piece in stream_chat(
                        messages=live,
                        tools=SEARCH_TOOLS if use_tools else None,
                        assembler=assembler,
                        **provider,
                    ):
                        if await request.is_disconnected():
                            disconnected = True
                            break
                        chunks.append(piece)
                        yield sse("text", piece)
                except ProviderError as exc:
                    text = "".join(chunks)
                    if text:
                        await _save_quiet(chat_id, text)
                    yield sse("error", json.dumps({"code": exc.code, "message": exc.message}))
                    yield sse("done", "{}")
                    return
                if disconnected:
                    break
                calls = [call for call in assembler.calls() if call.name == "search_notes"][:1]
                if not calls or not use_tools:
                    break
                yield sse("status", "Searching notes")
                packed = [await _run_search(prepared["projectId"], call.arguments, embed) for call in calls]
                results = [item[0] for item in packed]
                citations = [hit for item in packed for hit in item[1]]
                if citations:
                    yield sse("citations", json.dumps(citations))
                live = append_tool_results(live, calls, results)

        text = "".join(chunks)
        if disconnected:
            if text:
                await _save_quiet(chat_id, text)
            yield sse("done", "{}")
            return
        message_id = ""
        if text:
            try:
                message_id = await db.save_assistant(chat_id, text)
            except OperationalError:
                yield sse("error", json.dumps({"code": "db_down", "message": "Database is not running."}))
                yield sse("done", "{}")
                return
        if not text:
            yield sse(
                "error",
                json.dumps({"code": "empty", "message": "Provider returned an empty answer."}),
            )
            yield sse("done", "{}")
            return

        # B1: notes and practice are pure Q&A — never mutate the block tree.
        if mode in {"notes", "practice"}:
            yield sse("done", "{}")
            return

        # Web mode always attempts note ops after a non-empty answer.
        yield sse("status", "Updating notes")
        try:
            ops, failure = await note_ops_from_answer(
                outline=outline,
                answer=text,
                protocol=body.protocol,
                base_url=base,
                api_key=provider["api_key"],
                model=patch_model,
            )
        except ProviderError as exc:
            await _keep_answer(prepared["projectId"], message_id, text)
            log.warning("Note ops provider failure: %s", exc.message)
            yield sse("status", f"Notes not updated. {exc.message}")
            yield sse("done", "{}")
            return
        if failure:
            await _keep_answer(prepared["projectId"], message_id, text)
            log.warning("Note ops parse failure: %s", failure)
            yield sse("status", failure)
            yield sse("done", "{}")
            return
        if not ops:
            # Pipeline ran; model chose no edits. Still emit notes so the UI refreshes.
            yield sse("notes", "[]")
            yield sse("status", "No new notes from this answer.")
            yield sse("done", "{}")
            return
        result = apply_note_ops(
            prepared["pages"],
            prepared["blocks"],
            ops,
            project_id=prepared["projectId"],
            new_id=lambda: str(uuid4()),
        )
        try:
            await db.save_note_revision(prepared["projectId"], prepared["pages"], prepared["blocks"])
            await db.store_apply(prepared["projectId"], result)
            await db.sync_project_chunks(prepared["projectId"])
        except OperationalError:
            await _keep_answer(prepared["projectId"], message_id, text)
            yield sse("status", "Notes not updated. Database is not running.")
            yield sse("done", "{}")
            return
        yield sse("notes", json.dumps(result["touchedPageIds"]))
        if result["skipped"]:
            yield sse("status", "Some note updates were skipped.")
        elif not result["touchedPageIds"]:
            yield sse("status", "No new notes from this answer.")
        # Flashcards: at most 3, exact topic_key dedupe. Cosine judge waits on embeddings.
        try:
            existing = await db.list_card_topics(prepared["projectId"])
            proposals = await cards_from_answer(
                answer=text,
                existing=existing,
                protocol=body.protocol,
                base_url=base,
                api_key=provider["api_key"],
                model=patch_model,
            )
            made = 0
            for card in proposals:
                await db.upsert_card(
                    prepared["projectId"],
                    card["topicKey"],
                    card["front"],
                    card["back"],
                )
                made += 1
            if made:
                yield sse("status", f"Saved {made} flashcard{'s' if made != 1 else ''}.")
                yield sse("cards", json.dumps({"count": made}))
        except (OperationalError, ProviderError) as exc:
            log.warning("Flashcard update skipped: %s", getattr(exc, "message", exc))
        yield sse("done", "{}")

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _embedding_config(body: TurnIn, chat_base: str, chat_key: str, embedding_key: str | None) -> dict | None:
    model = (body.embeddingModel or "").strip()
    if not model:
        return None
    try:
        model = check_model(model)
        raw_base = (body.embeddingBaseUrl or "").strip()
        base = check_base_url(raw_base) if raw_base else chat_base
    except ProviderError:
        return None
    return {
        "protocol": body.protocol,
        "base_url": base,
        "api_key": (embedding_key or "").strip() or chat_key,
        "model": model,
    }


async def _embed_pending(project_id: str, embed: dict) -> None:
    pending = await db.pending_embeddings(project_id, limit=32)
    if not pending:
        return
    vectors = await embed_texts(texts=[row["content"] for row in pending], **embed)
    pairs = [
        (row["id"], row["content_hash"], vector)
        for row, vector in zip(pending, vectors)
        if vector
    ]
    if pairs:
        await db.write_embeddings(pairs)


async def _run_web_search(query: str) -> tuple[str, list[dict]]:
    try:
        hits = await search_web(query)
    except ProviderError as exc:
        return f"Web search failed. {exc.message}", []
    citations = [
        {
            "sourceType": "web",
            "sourceId": hit.get("url"),
            "snippet": str(hit.get("snippet") or hit.get("title") or "").replace("\n", " ")[:140],
        }
        for hit in hits
    ]
    return format_web_hits(hits), citations


async def _run_search(
    project_id: str, arguments: str, embed: dict | None
) -> tuple[str, list[dict]]:
    try:
        payload = json.loads(arguments) if arguments else {}
    except json.JSONDecodeError:
        payload = {"query": arguments}
    if not isinstance(payload, dict):
        payload = {"query": str(payload)}
    query = str(payload.get("query") or "").strip()
    if not query:
        return "No query.", []
    vector = None
    if embed:
        try:
            vectors = await embed_texts(texts=[query], **embed)
            vector = vectors[0] if vectors else None
        except ProviderError:
            vector = None
    try:
        hits = await db.search_chunks(project_id, query, vector)
    except OperationalError:
        return "Search failed because the database is not running.", []
    citations = [
        {
            "sourceType": hit.get("source_type"),
            "sourceId": hit.get("source_id"),
            "snippet": str(hit.get("content") or "").replace("\n", " ")[:140],
        }
        for hit in hits
    ]
    return format_hits(hits), citations


async def _keep_answer(project_id: str, message_id: str, text: str) -> None:
    if not message_id:
        return
    try:
        await db.sync_project_chunks(project_id, extras=[("assistant_message", message_id, text)])
    except OperationalError:
        return


async def _save_quiet(chat_id: str, text: str) -> None:
    try:
        await db.save_assistant(chat_id, text)
    except OperationalError:
        return
