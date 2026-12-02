from functools import lru_cache
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    database_url: str = Field(
        "postgresql+psycopg://keyforge:keyforge@127.0.0.1:5432/keyforge_cs",
        description="KeyForge 会话服务 PostgreSQL 数据库地址",
    )
    jwt_secret: str = Field("keyforge-enterprise-jwt-secret-key-2026", description="JWT 签名密钥")
    jwt_algorithm: str = Field("HS256", description="JWT 签名算法")
    api_host: str = Field("0.0.0.0", description="服务监听地址")
    api_port: int = Field(8003, description="服务监听端口")
    cors_origins: list[str] = Field(
        [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:5174",
            "http://127.0.0.1:5174",
            "http://localhost:4173",
            "http://127.0.0.1:4173",
        ],
        description="允许跨域访问的前端源",
    )
    conversation_idle_timeout_minutes: int = Field(30, description="AI 模式下会话空闲超时时间（分钟）")
    message_merge_delay_ms: int = Field(120, description="AI 模式下连续短消息防抖聚合时间窗口（毫秒）")
    internal_service_token: str = Field("customer-internal-token", description="微服务内部访问令牌")
    ai_worker_poll_interval_ms: int = Field(100, description="AI Worker 轮询领取 Turn 间隔（毫秒）")
    ai_timeout_seconds: int = Field(45, description="请求 AI Service 超时秒数")
    ai_service_url: str = Field("http://127.0.0.1:8002", description="AI Service 服务地址")
    ai_worker_max_attempts: int = Field(3, description="单轮次调用 AI Service 最大尝试次数")
    ai_worker_retry_delay_seconds: int = Field(2, description="失败重试退避延时（秒）")
    redis_host: str = Field("127.0.0.1", description="Redis 服务地址")
    redis_port: int = Field(6380, description="Redis 服务端口")

    model_config = SettingsConfigDict(env_file=ENV_FILE, extra="ignore")


@lru_cache
def get_settings() -> Settings:
    return Settings()
