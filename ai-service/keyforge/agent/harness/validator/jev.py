import logging
import re
from typing import Any

from typesafe_sdk import Choice, Noul, Score

from keyforge.agent.harness.rules.skill import SKILL_CATALOG, SkillCode
from keyforge.agent.harness.validator import ValidateAgentOutError
from keyforge.agent.llm.adapter import get_jev_client
from keyforge.app.models.models import AgentToolCall
from keyforge.common.settings import get_settings

logger = logging.getLogger(__name__)
_jev_auth_failed = False

HANDOFF_KEYWORDS = ("转人工", "人工客服", "找活人", "装机技师", "真人客服", "人工介入", "投诉", "12315", "骗子", "垃圾", "刷砖了救命")
FORBIDDEN_WRITE_PROMISE_RE = re.compile(
    r"(已经为您取消|已为您取消|已帮您取消|已经帮您修改地址|已为您修改收货地址|已经为您办理退款|已帮您退回定金|退款已经成功发起)"
)


def _fallback_check_input(messages: list[dict[str, Any]]) -> tuple[bool, SkillCode | None, int, int]:
    joined = " ".join(
        str(m.get("content", {}).get("text", "")) if isinstance(m.get("content"), dict) else str(m.get("content", ""))
        for m in messages
    )
    if any(kw in joined for kw in HANDOFF_KEYWORDS):
        return True, None, 0, 0
    if any(k in joined for k in ("快递", "物流", "顺丰", "运单", "发哪", "到哪")):
        return False, SkillCode.LOGISTICS_SERVICE, 0, 0
    if any(k in joined for k in ("售后", "退货", "换货", "退款进度", "返修")):
        return False, SkillCode.AFTER_SALES_SERVICE, 0, 0
    if any(k in joined for k in ("规则", "七天无理由", "上锡", "挂点", "VIA", "改键", "质保", "保修", "截团")):
        return False, SkillCode.POLICY_SERVICE, 0, 0
    if any(k in joined for k in ("订单", "取消", "改地址", "修改地址", "ORDER_")):
        return False, SkillCode.ORDER_SERVICE, 0, 0
    if any(k in joined for k in ("套件", "键盘", "轴", "键帽", "航插线", "手托", "桌垫", "静音", "有货", "售罄", "库存", "多少钱", "推荐", "PRODUCT_")):
        return False, SkillCode.PRODUCT_SERVICE, 0, 0
    return False, None, 0, 0


async def check_input(messages: list[dict[str, Any]]) -> tuple[bool, SkillCode | None, int, int]:
    """
    System-1 前置检查买家输入：
    识别转人工诉求与焦急愤怒情绪，并预选客制化客服领域技能码。
    """
    global _jev_auth_failed
    settings = get_settings()
    if not settings.typesafe_api_key or _jev_auth_failed:
        return _fallback_check_input(messages)

    skill_options = {
        skill.code.value: skill.description
        for skill in SKILL_CATALOG.skill_definitions.values()
    }
    skill_options["none"] = "日常礼貌寒暄、打招呼或与客制化外设商城无关的话题"

    try:
        async with get_jev_client() as client:
            response = await client.system_one(
                state=messages,
                questions={
                    "skill": Choice(
                        instructions="买家最新问题属于哪个客制化外设客服领域？",
                        criteria=skill_options,
                    ),
                    "anger": Score(
                        instructions="买家的情绪焦急或愤怒程度如何？",
                        criteria=[
                            "平静正常的装备、订单或规则咨询",
                            "有些焦急或催促发货",
                            "非常愤怒、投诉维权、固件刷砖急需救砖或强烈不满",
                        ],
                    ),
                    "handoff": Noul(
                        instructions="买家明确要求转接人工客服/装机技师，或遇到严重硬件故障争议需人工介入"
                    ),
                },
            )

        skill = response.choices["skill"].choice
        anger_score = response.scores["anger"].score
        anger_confidence = response.scores["anger"].confidence
        handoff = response.nouls["handoff"].noul

        input_tokens = response.usage.input_tokens
        output_tokens = response.usage.output_tokens

        logger.info(
            "Jev 前置检查结果: skill=%s, anger_score=%.2f, anger_confidence=%.2f, handoff=%.2f",
            skill,
            anger_score,
            anger_confidence,
            handoff,
        )

        if (
            handoff >= 0.8
            or anger_score >= 1.5
            or (anger_score >= 1.0 and anger_confidence < 0.5)
        ):
            return True, None, input_tokens, output_tokens

        skill_code = None if skill == "none" else SkillCode(skill)
        return False, skill_code, input_tokens, output_tokens
    except Exception as exc:
        if "401" in str(exc) or "403" in str(exc) or "密钥" in str(exc):
            _jev_auth_failed = True
        logger.warning("Jev 前置模型调用不可用，启用确定性规则兜底: %s", exc)
        return _fallback_check_input(messages)


async def check_output(text: str, complete_tool_calls: list[AgentToolCall]):
    """
    System-1 后置语义护栏检查：
    1. readonly  : 严禁口头违规承诺已代用户完成取消订单、改地址或退定金等写操作
    2. consistent: 回复内容与工具返回的证据严格一致，无捏造张冠李戴
    """
    if FORBIDDEN_WRITE_PROMISE_RE.search(text):
        raise ValidateAgentOutError("客服只有只读查询权限，不得声称已代买家执行取消订单、修改地址或退款操作")

    global _jev_auth_failed
    settings = get_settings()
    if not settings.typesafe_api_key or _jev_auth_failed:
        return

    state = {
        "evidence": [call.result["data"] for call in complete_tool_calls if call.result and "data" in call.result],
        "reply": text,
    }

    try:
        async with get_jev_client() as client:
            response = await client.system_one(
                state=state,
                questions={
                    "readonly": Noul(
                        instructions="客服回复中没有声称已经代用户完成了取消订单、修改收货地址或办理退款等写操作"
                    ),
                    "consistent": Noul(
                        instructions="若 evidence 不为空，客服回复中的业务事实与 evidence 完全一致；若 evidence 为空，客服回复仅为日常礼貌寒暄或引导，未编造任何具体业务数据"
                    ),
                },
            )
    except Exception as exc:
        if "401" in str(exc) or "403" in str(exc) or "密钥" in str(exc):
            _jev_auth_failed = True
        logger.warning("Jev 后置模型网络暂不可达，已通过确定性正则护栏放行: %s", exc)
        return

    readonly = response.nouls["readonly"].noul
    consistent = response.nouls["consistent"].noul
    logger.info("Jev 后置检查结果: readonly=%.2f, consistent=%.2f", readonly, consistent)

    if readonly < 0.5:
        raise ValidateAgentOutError("客服只有只读查询权限，不得声称已代买家执行取消订单、修改地址或退款操作")

    if consistent < 0.5:
        raise ValidateAgentOutError("回复内容在语义上与工具返回结果不符，请严格依据工具结果重新回答")
