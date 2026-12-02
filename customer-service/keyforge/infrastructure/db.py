import logging
from collections.abc import AsyncGenerator

from sqlalchemy.ext.asyncio import create_async_engine, async_sessionmaker, AsyncSession

from keyforge.app.models.models import Base
from keyforge.common.event_loop import run_async
from keyforge.common.settings import get_settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async_engine = create_async_engine(get_settings().database_url, echo=False)
session_factory = async_sessionmaker(async_engine, expire_on_commit=False)


async def get_async_session() -> AsyncGenerator[AsyncSession, None]:
    async with session_factory() as session:
        try:
            yield session
        except Exception as exc:
            await session.rollback()
            raise exc


async def ensure_tables() -> None:
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)


async def init_db() -> None:
    async with async_engine.begin() as conn:
        logger.info("正在重置并初始化 KeyForge 会话服务数据表...")
        await conn.run_sync(Base.metadata.drop_all)
        await conn.run_sync(Base.metadata.create_all)
        logger.info("KeyForge 会话服务数据表初始化完成")


if __name__ == "__main__":
    run_async(init_db())
