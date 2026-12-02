from typing import Any

from fastapi import HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from keyforge.app.models.enums import AgentTraceStatus
from keyforge.app.models.models import AgentTrace, AgentToolCall


class AdminService:
    """提供管理员观测 Agent 执行轨迹（AgentTrace）与护栏统计的查询能力。"""

    def __init__(self, session: AsyncSession):
        self.session = session

    async def get_metrics(self) -> dict[str, Any]:
        total_runs = await self._scalar(func.count(AgentTrace.id)) or 0
        failed_runs = (
            await self._scalar(
                func.count(AgentTrace.id),
                AgentTrace.status == AgentTraceStatus.FAILED,
            )
            or 0
        )
        avg_latency = await self._scalar(func.avg(AgentTrace.latency_ms))
        input_tokens = await self._scalar(func.sum(AgentTrace.input_tokens)) or 0
        output_tokens = await self._scalar(func.sum(AgentTrace.output_tokens)) or 0
        total_tool_calls = await self._scalar(func.count(AgentToolCall.id)) or 0

        return {
            "agent_runs": total_runs,
            "failed_runs": failed_runs,
            "total_tool_calls": total_tool_calls,
            "average_latency_ms": round(float(avg_latency), 1) if avg_latency is not None else 0,
            "input_tokens": int(input_tokens),
            "output_tokens": int(output_tokens),
        }

    async def list_runs(self, limit: int) -> list[dict[str, Any]]:
        traces = (
            await self.session.scalars(
                select(AgentTrace).order_by(AgentTrace.created_at.desc()).limit(limit)
            )
        ).all()
        return [
            {
                "id": trace.id,
                "conversation_id": trace.conversation_id,
                "status": trace.status,
                "state": (trace.result or {}).get("reply_type") or trace.status,
                "model_name": trace.model_name,
                "prompt_version": trace.prompt_version,
                "latency_ms": trace.latency_ms,
                "input_tokens": trace.input_tokens,
                "output_tokens": trace.output_tokens,
                "preview": ((trace.result or {}).get("text") or "")[:90],
                "created_at": trace.created_at,
            }
            for trace in traces
        ]

    async def get_run(self, trace_id: str) -> dict[str, Any]:
        trace = await self.session.get(AgentTrace, trace_id)
        if trace is None:
            raise HTTPException(status_code=404, detail="Agent 执行轨迹不存在")

        tool_calls = (
            await self.session.scalars(
                select(AgentToolCall)
                .where(AgentToolCall.trace_id == trace_id)
                .order_by(AgentToolCall.created_at)
            )
        ).all()
        return {
            "run": {
                "id": trace.id,
                "conversation_id": trace.conversation_id,
                "status": trace.status,
                "state": (trace.result or {}).get("reply_type") or trace.status,
                "model_name": trace.model_name,
                "prompt_version": trace.prompt_version,
                "outcome": trace.result,
                "latency_ms": trace.latency_ms,
                "input_tokens": trace.input_tokens,
                "output_tokens": trace.output_tokens,
                "created_at": trace.created_at,
            },
            "tool_calls": [
                {
                    "id": call.id,
                    "tool_call_id": call.tool_call_id,
                    "tool_name": call.tool_name,
                    "arguments": call.arguments,
                    "result": call.result,
                    "success": call.success,
                    "latency_ms": call.latency_ms,
                    "created_at": call.created_at,
                }
                for call in tool_calls
            ],
        }

    async def _scalar(self, expr, *where_clauses):
        stmt = select(expr)
        if where_clauses:
            stmt = stmt.where(*where_clauses)
        return await self.session.scalar(stmt)
