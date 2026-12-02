from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from keyforge.app.models.models import Message, Conversation, RealtimeEvent
from keyforge.common.utils import get_utcnow


class RealtimeService:

    def __init__(self, session: AsyncSession):
        self._session = session

    def add_event(self,
                  message: Message,
                  conversation: Conversation,
                  *,
                  notify_user: bool = False,
                  notify_staff: bool = False
                  ):
        """
        职责：供需要发送事件的调用方调用
        :return:
        """

        # 1. 确定目标通道
        target_channels = []
        if notify_user:
            target_channels.append(conversation.user_id)
        if notify_staff:
            target_channels.append("staff")

        # 2. 构建事件通道的数据结构
        event_data = {
            "message_id": message.message_id,
            "conversation_id": conversation.id,
            "role": message.role,
            "type": message.message_type,
            "content": message.content,
            "conversation_mode": conversation.mode,
            "created_at": message.created_at.isoformat() if message.created_at else None,
        }

        # 3. 遍历通道
        for target_channel in target_channels:
            self._session.add(
                RealtimeEvent(target=target_channel, data=event_data))  # 不会利用event_data，客服端只是作为一次信号，调用刷新工单列表接口

    async def get_unpublish_event(self) -> RealtimeEvent:
        """
        职责：获取未发布的事件(单条)
        :return:
        """
        stmt = select(RealtimeEvent).where(RealtimeEvent.published_at.is_(None)).order_by(RealtimeEvent.id).limit(1)

        return await self._session.scalar(stmt)

    async def mark_published_event(self, event: RealtimeEvent):
        """
        职责：修改事件的发布时间
        :param event:
        :return:
        """
        event.published_at = get_utcnow()
        await self._session.commit()
