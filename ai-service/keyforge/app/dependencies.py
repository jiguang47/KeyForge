from typing import Annotated

from fastapi import Depends, Header, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession

from keyforge.agent.agent import create_ai_agent
from keyforge.agent.harness.run.executor import AgentExecutor
from keyforge.app.schemas import CurrentUser
from keyforge.app.services.admin import AdminService
from keyforge.app.services.auth import get_authorized_user
from keyforge.app.services.knowledge import KnowledgeService
from keyforge.common.settings import get_settings
from keyforge.infrastructure.db import get_async_session

SessionDep = Annotated[AsyncSession, Depends(get_async_session)]


def require_user(authorization: Annotated[str | None, Header()] = None) -> CurrentUser:
    return get_authorized_user(authorization, "user")


def require_admin(authorization: Annotated[str | None, Header()] = None) -> CurrentUser:
    return get_authorized_user(authorization, "admin")


def require_internal_service(token: Annotated[str | None, Header(alias="X-Internal-Service-Token")] = None):
    """只允许 Customer Service 调用内部接口"""
    if token != get_settings().internal_service_token:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无效的内部访问令牌")


def get_agent_executor(session: SessionDep, request: Request) -> AgentExecutor:
    return AgentExecutor(session, agent=request.app.state.agent)


def get_admin_service(session: SessionDep) -> AdminService:
    return AdminService(session)


def get_knowledge_service(session: SessionDep) -> KnowledgeService:
    return KnowledgeService(session)


UserDep = Annotated[CurrentUser, Depends(require_user)]
AdminDep = Annotated[CurrentUser, Depends(require_admin)]
AgentExecutorDep = Annotated[AgentExecutor, Depends(get_agent_executor)]
AdminServiceDep = Annotated[AdminService, Depends(get_admin_service)]
KnowledgeServiceDep = Annotated[KnowledgeService, Depends(get_knowledge_service)]
