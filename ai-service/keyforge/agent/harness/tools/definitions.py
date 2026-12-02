from typing import Annotated

from langchain.tools import ToolRuntime
from langchain_core.messages import ToolMessage
from langchain_core.tools import tool
from langgraph.types import Command

from keyforge.agent.harness.rules.skill import SKILL_CATALOG
from keyforge.agent.harness.run.context import AgentRunContext
from keyforge.agent.harness.tools.executor import tool_executor
from keyforge.app.services.knowledge import search_kb
from keyforge.common.utils import normalized_resource_id
from keyforge.infrastructure.client import EcommerceClient


@tool
async def search_products(
    query: Annotated[str, "套件型号、轴体类型、配列（如 65%/75%/80%）、键帽或用户描述的选购需求"],
    runtime: ToolRuntime[AgentRunContext],
) -> str:
    """
    根据买家需求搜索 KeyForge 键造局当前在售与团购中的客制化键盘套件、轴体、键帽及配件。
    用户询问某类装备、配列、手感需求但未提供明确商品编号时调用。
    返回匹配商品的编号、名称、类别、价格、实时库存、发售模式、描述与硬件参数。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    tool_arguments = {"query": query.strip()}
    return await tool_executor.execute_tool(
        runtime,
        "search_products",
        tool_arguments,
        operator=lambda: ecommerce_client.get_json("/products", query_params=tool_arguments),
    )


@tool
async def get_product(
    product_id: Annotated[str, "明确的商品编号或搜索结果返回的商品编号，例如 PRODUCT_001"],
    runtime: ToolRuntime[AgentRunContext],
) -> str:
    """
    查询单个客制化套件、轴体或配件的名称、价格、实时库存、发售状态（现货/团购）与完整工程规格参数。
    用户已明确商品编号并询问详情、触发克数、配列或库存时调用。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    normalized_product_id = normalized_resource_id(product_id)
    tool_arguments = {"product_id": normalized_product_id}
    return await tool_executor.execute_tool(
        runtime,
        "get_product",
        tool_arguments,
        operator=lambda: ecommerce_client.get_json(f"/products/{normalized_product_id}"),
    )


@tool
async def list_orders(runtime: ToolRuntime[AgentRunContext]) -> str:
    """
    查询当前登录买家的全部订单列表。
    用户询问自己的套件/轴体订单但未明确指出订单编号时调用。
    只读取订单编号、状态、金额、下单时间与商品明细，不执行取消、退款或改地址写操作。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    return await tool_executor.execute_tool(
        runtime,
        "list_orders",
        {},
        operator=lambda: ecommerce_client.get_json("/orders"),
    )


@tool
async def get_order(
    order_id: Annotated[str, "明确的订单编号或订单列表返回的订单编号，例如 ORDER_001"],
    runtime: ToolRuntime[AgentRunContext],
) -> str:
    """
    查询当前买家的单笔订单详情（含收货地址、套件商品明细、金额与履约状态）。
    用户已明确订单编号，或准备生成取消订单/修改地址/申请售后页面跳转卡片前必须先调用确认。
    只读取数据，不直接修改订单。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    normalized_order_id = normalized_resource_id(order_id)
    tool_arguments = {"order_id": normalized_order_id}
    return await tool_executor.execute_tool(
        runtime,
        "get_order",
        tool_arguments,
        operator=lambda: ecommerce_client.get_json(f"/orders/{normalized_order_id}"),
    )


@tool
async def get_logistics(
    order_id: Annotated[str, "明确的订单编号或订单列表返回的订单编号，例如 ORDER_001"],
    runtime: ToolRuntime[AgentRunContext],
) -> str:
    """
    查询订单的顺丰保价/承运快递公司、运单号、配送状态与实时物流轨迹节点。
    用户询问具体订单发没发货、到哪了、顺丰单号是多少时调用。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    normalized_order_id = normalized_resource_id(order_id)
    tool_arguments = {"order_id": normalized_order_id}
    return await tool_executor.execute_tool(
        runtime,
        "get_logistics",
        tool_arguments,
        operator=lambda: ecommerce_client.get_json(f"/orders/{normalized_order_id}/logistics"),
    )


@tool
async def list_after_sales(
    runtime: ToolRuntime[AgentRunContext],
    order_id: Annotated[str | None, "可选的订单编号；提供后仅查询该笔订单关联的售后工单记录"] = None,
) -> str:
    """
    查询当前买家的售后申请记录（退货退款、换轴/换壳、PCB 检修进度）。
    用户询问自己提交的售后审核或退款处理进度时调用。
    """
    ecommerce_client = EcommerceClient(runtime.context.access_token)
    normalized_order_id = normalized_resource_id(order_id) if order_id is not None else None
    query_params = {"order_id": normalized_order_id} if normalized_order_id is not None else None
    return await tool_executor.execute_tool(
        runtime,
        "list_after_sales",
        query_params or {},
        operator=lambda: ecommerce_client.get_json("/after-sales", query_params=query_params),
    )


@tool
async def load_skill(
    runtime: ToolRuntime[AgentRunContext],
    skill_code: Annotated[str, "与买家当前诉求最匹配的客服领域技能编码"],
) -> Command:
    """加载 KeyForge 客服领域技能并动态解锁该领域的专属查询工具。"""
    skill_definition = SKILL_CATALOG.get_skill_definition(skill_code)
    skill_guidance = "\n".join(
        f"{index}. {guidance}" for index, guidance in enumerate(skill_definition.guidance, start=1)
    )
    return Command(
        update={
            "skill_code": skill_code,
            "messages": [
                ToolMessage(
                    content=f"已加载领域技能 {skill_code}，请严格遵循以下指引：\n{skill_guidance}",
                    tool_call_id=runtime.tool_call_id,
                )
            ],
        }
    )


@tool
async def search_knowledge(
    query: Annotated[str, "需要检索的键造局团购规则、七天无理由细则、阳极 QC 标准或 VIA 改键排障说明"],
    runtime: ToolRuntime[AgentRunContext],
) -> str:
    """
    检索 KeyForge 键造局官方规则手册与技术知识库。
    用户询问团购截团锁单政策、PCB 上锡退换边界、阳极挂点 QC 标准、顺丰保价说明或 VIA 改键/按键失灵排查时调用。
    该工具不用于查询买家个人订单、实时库存或具体物流轨迹。
    """
    clean_query = query.strip()
    return await tool_executor.execute_tool(
        runtime=runtime,
        tool_name="search_knowledge",
        arguments={"query": clean_query},
        operator=lambda: search_kb(clean_query),
    )
