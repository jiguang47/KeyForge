import asyncio
import selectors
from functools import lru_cache
from pathlib import Path
from typing import Coroutine

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[1] / ".env"


class Settings(BaseSettings):
    commerce_database_url: str = Field(
        "postgresql+psycopg://keyforge:keyforge@127.0.0.1:5432/keyforge_commerce",
        description="KeyForge 商城业务 PostgreSQL 地址",
    )
    jwt_secret: str = Field("keyforge-enterprise-jwt-secret-key-2026", description="JWT 签名密钥")
    jwt_algorithm: str = Field("HS256", description="JWT 签名算法")
    api_host: str = Field("0.0.0.0", description="监听地址")
    api_port: int = Field(8001, description="监听端口")

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()


def run_async(coro: Coroutine):
    asyncio.run(coro, loop_factory=lambda: asyncio.SelectorEventLoop(selectors.SelectSelector()))
