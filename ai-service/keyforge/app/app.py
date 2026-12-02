import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from keyforge.agent.agent import create_ai_agent
from keyforge.app.routers import run, admin
from keyforge.app.services.knowledge import KnowledgeService
from keyforge.infrastructure.db import ensure_tables, async_session_factory

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


async def lifespan(app: FastAPI):
    await ensure_tables()
    async with async_session_factory() as session:
        await KnowledgeService(session).seed_default_handbook()
    app.state.agent = create_ai_agent()  # type:ignore
    yield


app = FastAPI(
    title="KeyForge AI Harness Service",
    description="KeyForge 键造局 — 受控只读智能装备顾问与多层语义护栏服务",
    lifespan=lifespan,
)
app.include_router(run.router)
app.include_router(admin.router)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "keyforge-ai-service"}
