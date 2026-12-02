import asyncio
import json
import logging

from redis import RedisError

from keyforge.app.models.models import RealtimeEvent
from keyforge.app.services.realtime import RealtimeService
from keyforge.common.event_loop import run_async
from keyforge.common.settings import get_settings
from keyforge.infrastructure.db import session_factory
from keyforge.infrastructure.redis import redis_client

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class RealtimeWorker:

    def __init__(self):
        self._settings = get_settings()
        self._session_factory = session_factory
        self._redis_client = redis_client

    async def start(self):
        logger.info("Realtime Worker 启动...")

        while True:
            try:
                claimed_event = await self._process_claim_event()
                if not claimed_event:
                    await asyncio.sleep(0.12)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Realtime Worker 发布事件异常，稍后继续重试")
                await asyncio.sleep(0.5)

    async def _process_claim_event(self) -> bool:
        """
        职责：处理领取到的事件
        :return:
        """

        async  with self._session_factory() as session:
            # 1. 实例化RealtimeService对象
            realtime_service = RealtimeService(session)

            # 2. 获取未发布的事件
            event = await realtime_service.get_unpublish_event()

            # 3. 未找到要发布的事件
            if event is None:
                return False

            # 4. 发布给Redis通道( 发送给哪个通道 给通道发送什么数据)
            try:
                await self._redis_client.publish(event.target, json.dumps(event.data, ensure_ascii=False))
            except  RedisError as exc:
                logger.exception("发送给Redis服务的%s失败,原因:%s", event.target, str(exc))
                return False

            # 5. 将该事件修改为已经发布
            await realtime_service.mark_published_event(event)

            # 6. 返回
            return True
