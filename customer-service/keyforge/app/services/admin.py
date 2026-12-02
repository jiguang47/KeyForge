from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from fastapi import HTTPException

from keyforge.app.models.enums import HandoffStatus, ConversationMode, MessageRole
from keyforge.app.models.models import Handoff, Message, Conversation
from keyforge.app.schemas import ReplyRequest
from keyforge.app.services.realtime import RealtimeService
from keyforge.common.settings import get_settings
from keyforge.common.utils import get_uid, get_utcnow


class AdminService:
    def __init__(self, session: AsyncSession):
        self._session = session
        self._settings = get_settings()
        self._realtime_service = RealtimeService(session)

    def create_handoff(
        self,
        conversation: Conversation,
        *,
        summary: str,
    ):
        handoff = Handoff(
            conversation_id=conversation.id,
            user_id=conversation.user_id,
            summary=summary,
            status=HandoffStatus.WAITING,
        )
        self._session.add(handoff)

    async def get_handoffs(self) -> list[dict[str, Any]]:
        stmt = (
            select(Handoff)
            .where(Handoff.status.in_([HandoffStatus.WAITING, HandoffStatus.ACTIVE]))
            .order_by(Handoff.created_at.desc())
        )
        records = (await self._session.scalars(stmt)).all()
        return [
            {
                "id": item.id,
                "conversation_id": item.conversation_id,
                "user_id": item.user_id,
                "summary": item.summary,
                "status": item.status,
                "staff_id": item.staff_id,
                "created_at": item.created_at,
            }
            for item in records
        ]

    async def accept_handoff(self, handoff_id: str, staff_id: str):
        handoff, conversation = await self._get_handoff_conversation(handoff_id)

        if handoff.status == HandoffStatus.ACTIVE:
            raise HTTPException(status_code=409, detail="该工单已被其他技师接入，请勿重复抢单")

        handoff.status = HandoffStatus.ACTIVE
        handoff.staff_id = staff_id
        conversation.mode = ConversationMode.HUMAN

        self._save_human_reply(
            conversation,
            reply_text=f"您好，我是装机技师陈工（工号 {staff_id}），已看到您刚刚反馈的情况，请发一下具体现象我帮您排查。",
        )
        await self._session.commit()

    async def reply_messages(self, handoff_id: str, payload: ReplyRequest):
        _, conversation = await self._get_handoff_conversation(handoff_id)
        self._save_human_reply(conversation, reply_text=payload.text)
        await self._session.commit()

    async def resolve_handoff(self, handoff_id: str):
        handoff, conversation = await self._get_handoff_conversation(handoff_id)
        handoff.status = HandoffStatus.RESOLVED
        conversation.mode = ConversationMode.AI

        self._save_human_reply(
            conversation,
            reply_text="本次人工服务已完成，后续如有订单、物流或配件疑问，随时可以在此继续留言。",
        )
        await self._session.commit()

    async def get_handoff_messages(self, handoff_id: str) -> dict[str, Any]:
        handoff = await self._session.get(Handoff, handoff_id)
        if handoff is None:
            raise HTTPException(status_code=404, detail="工单不存在")

        stmt = (
            select(Message)
            .where(Message.conversation_id == handoff.conversation_id)
            .order_by(Message.id)
        )
        conversation_messages = (await self._session.scalars(stmt)).all()
        return {
            "handoff": {
                "id": handoff.id,
                "conversation_id": handoff.conversation_id,
                "user_id": handoff.user_id,
                "summary": handoff.summary,
                "status": handoff.status,
                "staff_id": handoff.staff_id,
                "created_at": handoff.created_at,
            },
            "messages": [
                {
                    "message_id": msg.message_id,
                    "conversation_id": msg.conversation_id,
                    "role": msg.role,
                    "type": msg.message_type,
                    "content": msg.content,
                    "created_at": msg.created_at,
                }
                for msg in conversation_messages
            ],
        }

    async def get_metrics(self) -> dict[str, Any]:
        return {
            "conversations": await self._get_count(Conversation.id) or 0,
            "handoffs": await self._get_count(Handoff.id) or 0,
            "queued": await self._get_count(Conversation.id, Conversation.mode == ConversationMode.QUEUED) or 0,
            "human": await self._get_count(Conversation.id, Conversation.mode == ConversationMode.HUMAN) or 0,
        }

    async def _get_handoff_conversation(self, handoff_id: str) -> tuple[Handoff, Conversation]:
        handoff = await self._session.scalar(select(Handoff).where(Handoff.id == handoff_id).with_for_update())
        if handoff is None:
            raise HTTPException(status_code=404, detail="工单不存在")

        conversation = await self._session.scalar(
            select(Conversation).where(Conversation.id == handoff.conversation_id).with_for_update()
        )
        return handoff, conversation

    async def _get_count(self, col, *condition_expr) -> int:
        return await self._session.scalar(select(func.count(col)).where(*condition_expr)) or 0

    def _save_human_reply(
        self,
        conversation: Conversation,
        reply_text: str,
    ):
        message = Message(
            message_id=get_uid("msg"),
            conversation_id=conversation.id,
            role=MessageRole.HUMAN,
            message_type="text",
            content={"text": reply_text},
        )
        self._session.add(message)
        conversation.last_active_at = get_utcnow()
        self._realtime_service.add_event(message, conversation, notify_user=True, notify_staff=True)
