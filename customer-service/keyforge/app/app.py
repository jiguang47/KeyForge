import asyncio

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from keyforge.app.routers import chat, admin, realtime
from keyforge.app.workers.ai import AIWorker
from keyforge.app.workers.realtime import RealtimeWorker
from keyforge.common.settings import get_settings
from keyforge.infrastructure.db import ensure_tables


async def lifespan(_: FastAPI):
    await ensure_tables()
    ai_task = asyncio.create_task(AIWorker().start())
    rt_task = asyncio.create_task(RealtimeWorker().start())
    try:
        yield
    finally:
        ai_task.cancel()
        rt_task.cancel()


app = FastAPI(
    title="KeyForge Customer & Handoff Service",
    description="KeyForge 键造局 — 会话防抖、实时消息网关与客制化技师协同服务",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "keyforge-customer-service"}


app.include_router(chat.router)
app.include_router(admin.router)
app.include_router(realtime.router)
