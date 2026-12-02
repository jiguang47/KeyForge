import re

from keyforge.agent.harness.validator import ValidateAgentOutError
from keyforge.app.models.models import AgentToolCall
from keyforge.common.utils import normalized_resource_id

RESOURCE_ID_RE = re.compile(
    r"\b(?:ORDER|PRODUCT|AS)[_-][A-Z0-9_-]+\b",
    re.IGNORECASE,
)

NUMBER_RE = re.compile(r"(\d+(?:\.\d+)?)\s*(?:元|块|件|台|套|笔|单|把|颗|罐|根)")
EMBEDDED_NUMBER_RE = re.compile(r"\d+(?:\.\d+)?")
NEGATED_POLICY_STATUS_RE = re.compile(
    r"(?:不支持|无法|不能|不可|严禁|不得|处于|属于|已完成[、/或及]*)[^。！？\n]{0,24}?(?:已取消|已退款|已签收|待发货)"
)

STATUS_CODE_MAP = {
    "已支付": "paid",
    "待发货": "pending_shipment",
    "已发货": "shipped",
    "已完成": "completed",
    "已取消": "cancelled",
    "已退款": "refunded",
    "运输中": "in_transit",
    "已签收": "delivered",
    "待处理": "pending",
    "已通过": "approved",
    "处理中": "processing",
    "已拒绝": "rejected",
}


def validate_answer(
    reply_text: str,
    successful_tool_calls: list[AgentToolCall],
):
    """确定性事实护栏：核验回复中的资源编号、金额数量量词与状态词是否均有工具返回证据支撑。"""
    unsupported_facts: list[str] = []
    evidence_text, evidence_number = _collect_fact_evidence(successful_tool_calls)

    for raw_id in set(re.findall(RESOURCE_ID_RE, reply_text)):
        normalize_resource_id = normalized_resource_id(raw_id)
        if normalize_resource_id not in evidence_text:
            unsupported_facts.append(normalize_resource_id)

    for number_str in set(re.findall(NUMBER_RE, reply_text)):
        if float(number_str) not in evidence_number:
            unsupported_facts.append(number_str)

    cleaned_status_text = NEGATED_POLICY_STATUS_RE.sub("", reply_text)
    for label, code in STATUS_CODE_MAP.items():
        if (label in cleaned_status_text or code in cleaned_status_text) and code not in evidence_text:
            unsupported_facts.append(code)

    if unsupported_facts:
        values = "、".join(unsupported_facts)
        raise ValidateAgentOutError(
            f"回复中的业务事实缺少工具证据支持：{values}，请严格仅根据工具返回的数据回答"
        )


def _collect_fact_evidence(successful_tool_calls: list[AgentToolCall]) -> tuple[set[str], set[float]]:
    """从成功执行的业务工具入参及返回载荷中提取所有合法的编号、文本、状态码与数值（含规格文本内嵌数值）。"""
    evidence_text: set[str] = set()
    evidence_number: set[float] = {float(n) for n in range(11)}

    def collect(value: object):
        if isinstance(value, dict):
            for v in value.values():
                collect(v)
        elif isinstance(value, list):
            evidence_number.add(float(len(value)))
            for item in value:
                collect(item)
        elif isinstance(value, str):
            evidence_text.add(value)
            evidence_text.add(normalized_resource_id(value))
            for num_match in EMBEDDED_NUMBER_RE.findall(value):
                try:
                    evidence_number.add(float(num_match))
                except ValueError:
                    pass
        elif isinstance(value, (int, float)) and not isinstance(value, bool):
            evidence_number.add(float(value))

    for stc in successful_tool_calls:
        collect(stc.arguments)
        if stc.result and "data" in stc.result:
            collect(stc.result["data"])

    if "completed" in evidence_text:
        evidence_text.add("delivered")

    return evidence_text, evidence_number
