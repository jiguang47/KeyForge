import math
import re
from collections import Counter
from io import BytesIO
from typing import Any

from pypdf import PdfReader
from sqlalchemy import select, delete
from sqlalchemy.ext.asyncio import AsyncSession

from keyforge.app.models.enums import ToolResultCode
from keyforge.app.models.models import KnowledgeChunk
from keyforge.infrastructure.db import async_session_factory

TOKEN_RE = re.compile(r"[a-zA-Z0-9_+-]+|[\u4e00-\u9fff]")

DEFAULT_HANDBOOK_NAME = "KeyForge_键造局_团购与售后规则及固件排障手册_v2.4.pdf"

DEFAULT_HANDBOOK_SECTIONS = [
    (
        "【一、现货（In-Stock）与团购（Group Buy）发货及取消规则】\n"
        "1. 现货商品（标注为现货直发）：下单支付后 24 小时内由深圳精密仓顺丰保价发出；处于「待发货（pending_shipment）」状态时，买家可在订单详情页自助修改收货地址或申请取消订单。\n"
        "2. 团购预售套件（Group Buy / GB）：截团前处于「已支付（paid）」或「待发货」阶段支持自助改址；一旦进入 CNC 工厂排产锁单或「已发货（shipped）」、「已完成（completed）」状态，系统不再支持直接取消订单，严禁客服口头承诺退定金。\n"
        "3. 已签收（delivered / completed）、已取消（cancelled）、已退款（refunded）属于终态订单，不支持取消订单或修改收货地址。"
    ),
    (
        "【二、七天无理由退换货与客制化防损边界】\n"
        "1. 客制化套件（铝坨坨套件 / Gasket 套件）：签收次日起 7 日内，在塑封防伪贴完好、未组装、PCB 未上锡焊接、阳极/电泳外壳无划痕磕碰的前提下支持七天无理由退货。\n"
        "2. 重要除外条款：买家收到套件后请务必先用镊子短接 PCB 测试全部键位触发正常后再组装。一旦 PCB 经过焊接上锡、撕毁定位板保护膜、私自刷写非官方固件导致变砖，均不支持七天无理由退货，仅享受保修与技师排障服务。\n"
        "3. 机械轴体与键帽：罐装机械轴体拆封防伪封条后、PBT/GMK 键帽上机拔插产生十字菊花撑大痕迹后，不支持无理由退货；若存在出厂弹簧音异常或错发漏发，可在签收 72 小时内凭开箱视频发起售后换新。"
    ),
    (
        "【三、外观 QC 标准（阳极氧化 / 电泳工艺说明）】\n"
        "1. KeyForge 全部 CNC 铝合金套件均执行严格 A 面（正面、侧面可见区）零明显划痕与沙眼出厂标准。\n"
        "2. 内部不可见区域（底壳内腔、挂具导电接触点、铜配重内部螺丝孔边缘）可能存在小于 1.5mm 的正常阳极挂点或刀纹，组装后完全不可见，不属于质量瑕疵范围。\n"
        "3. 如签收开箱发现外露 A 面存在磕碰掉漆，请保留顺丰原箱与一镜到底开箱视频，在订单页点击「申请售后」提交换壳或退换工单。"
    ),
    (
        "【四、顺丰保价物流与签收验货规范】\n"
        "1. 全站满 299 元包邮，所有 CNC 键盘套件默认采用顺丰特快全额保价配送，轴体、键帽及航插线配件采用顺丰标快或京东快递发出。\n"
        "2. 签收提醒：由于铝合金套件单重通常在 1.8kg 至 2.6kg 之间，签收时若发现外包装箱严重变形破损，请当面拒收或拍照留证并立即联系人工装机技师协助顺丰定损理赔。"
    ),
    (
        "【五、VIA / QMK 改键指南与常见硬件排障】\n"
        "1. KeyForge 全系三模/单模热插拔 PCB 原生支持 VIA 网页端免驱改键（访问 usevia.app，插上有线模式并导入商品详情页提供的 JSON 配置文件即可实时映射键值与宏）。\n"
        "2. 某颗按键不触发排查：先拔下该位置机械轴，检查轴体两根金属针脚是否在插拔时弯折；若针脚笔直仍不触发，可尝试更换备用轴体或转接人工客制化技师远程指导镊子短接排查。\n"
        "3. 无线 2.4G/蓝牙连接唤醒：Fn + R 长按 3 秒进入 2.4G 配对，Fn + Q/W/E 切换三组蓝牙设备；固件刷写异常（刷砖）切勿反复插拔，请直接转接人工装机技师获取救砖固件包。"
    ),
    (
        "【六、质保期限与退款时效说明】\n"
        "1. PCB 电路板、三模子板及锂电池享受自签收之日起 365 天非人为故障免费保修；航插螺旋线享受 180 天质保。\n"
        "2. 售后审核与退款时效：提交售后申请后 24 小时内由技师完成初审；退货包裹寄回仓库验收无误后，退款将于 1~3 个工作日原路退回原支付账户。"
    ),
]


def _tokenize(text: str) -> list[str]:
    raw_tokens = TOKEN_RE.findall(text.lower())
    features: list[str] = []
    cjk_buffer: list[str] = []
    for tok in raw_tokens:
        if len(tok) == 1 and "\u4e00" <= tok <= "\u9fff":
            features.append(tok)
            cjk_buffer.append(tok)
        else:
            if len(cjk_buffer) >= 2:
                features.extend(
                    cjk_buffer[i] + cjk_buffer[i + 1] for i in range(len(cjk_buffer) - 1)
                )
            cjk_buffer.clear()
            features.append(tok)
    if len(cjk_buffer) >= 2:
        features.extend(cjk_buffer[i] + cjk_buffer[i + 1] for i in range(len(cjk_buffer) - 1))
    return features


def split_into_chunks(text: str, max_chars: int = 420, overlap: int = 60) -> list[str]:
    """按章节标题与自然段智能切分文档切片，保留语义完整性。"""
    normalized = re.sub(r"\r\n?", "\n", text).strip()
    if not normalized:
        return []

    paragraphs = [p.strip() for p in re.split(r"\n{2,}|(?=【)", normalized) if p.strip()]
    chunks: list[str] = []
    current = ""

    for para in paragraphs:
        if len(para) > max_chars:
            if current:
                chunks.append(current.strip())
                current = ""
            start = 0
            while start < len(para):
                piece = para[start : start + max_chars].strip()
                if piece:
                    chunks.append(piece)
                if start + max_chars >= len(para):
                    break
                start += max_chars - overlap
            continue

        candidate = f"{current}\n{para}".strip() if current else para
        if len(candidate) <= max_chars:
            current = candidate
        else:
            chunks.append(current.strip())
            current = para

    if current:
        chunks.append(current.strip())

    return chunks


def rank_chunks(query: str, records: list[KnowledgeChunk], top_k: int = 4) -> list[dict[str, Any]]:
    """使用 BM25 风格的词元 + 中文双字 Bigram 相关性打分返回 Top-K 知识切片。"""
    if not records:
        return []

    query_tokens = _tokenize(query)
    if not query_tokens:
        return [
            {
                "id": item.id,
                "file_name": item.file_name,
                "content": item.content,
                "score": 1.0,
            }
            for item in records[:top_k]
        ]

    doc_tokens = [_tokenize(item.content) for item in records]
    doc_count = len(records)
    avg_dl = max(sum(len(dt) for dt in doc_tokens) / doc_count, 1.0)

    df: Counter[str] = Counter()
    for dt in doc_tokens:
        for term in set(dt):
            df[term] += 1

    k1 = 1.5
    b = 0.75
    scored: list[tuple[float, KnowledgeChunk]] = []

    for idx, item in enumerate(records):
        tf = Counter(doc_tokens[idx])
        dl = len(doc_tokens[idx]) or 1
        score = 0.0
        for q_term in query_tokens:
            term_freq = tf.get(q_term, 0)
            if term_freq == 0:
                continue
            idf = math.log(1.0 + (doc_count - df[q_term] + 0.5) / (df[q_term] + 0.5))
            denom = term_freq + k1 * (1.0 - b + b * (dl / avg_dl))
            score += idf * ((term_freq * (k1 + 1.0)) / denom)
        scored.append((round(score, 4), item))

    scored.sort(key=lambda pair: pair[0], reverse=True)
    positive = [pair for pair in scored if pair[0] > 0]
    chosen = positive[:top_k] if positive else scored[: min(2, len(scored))]

    return [
        {
            "id": item.id,
            "file_name": item.file_name,
            "content": item.content,
            "score": score,
        }
        for score, item in chosen
    ]


class KnowledgeService:
    """提供 PDF / 文本规则手册切片入库、列表管理与混合相关性检索。"""

    def __init__(self, session: AsyncSession | None = None):
        self.session = session

    async def seed_default_handbook(self) -> int:
        stmt = select(KnowledgeChunk.id).limit(1)
        existing = await self.session.scalar(stmt)
        if existing is not None:
            return 0

        for section_text in DEFAULT_HANDBOOK_SECTIONS:
            self.session.add(
                KnowledgeChunk(
                    file_name=DEFAULT_HANDBOOK_NAME,
                    content=section_text,
                )
            )
        await self.session.commit()
        return len(DEFAULT_HANDBOOK_SECTIONS)

    async def upload_pdf(self, file_name: str, raw_bytes: bytes) -> int:
        """解析上传的 PDF（或 UTF-8 Markdown/TXT）文件，智能切片后入库。"""
        if file_name.lower().endswith((".md", ".txt")):
            full_text = raw_bytes.decode("utf-8", errors="ignore").strip()
        else:
            reader = PdfReader(BytesIO(raw_bytes))
            full_text = "\n\n".join((page.extract_text() or "") for page in reader.pages).strip()

        chunks = split_into_chunks(full_text)
        if not chunks:
            return 0

        for chunk in chunks:
            self.session.add(
                KnowledgeChunk(
                    file_name=file_name,
                    content=chunk,
                )
            )
        await self.session.commit()
        return len(chunks)

    async def list_chunks(self) -> list[dict[str, Any]]:
        stmt = select(KnowledgeChunk).order_by(KnowledgeChunk.created_at.desc())
        records = (await self.session.scalars(stmt)).all()
        return [
            {
                "id": item.id,
                "file_name": item.file_name,
                "content": item.content,
                "created_at": item.created_at,
            }
            for item in records
        ]

    async def search(self, query: str, top_k: int = 4) -> list[dict[str, Any]]:
        stmt = select(KnowledgeChunk).order_by(KnowledgeChunk.created_at.asc())
        records = list((await self.session.scalars(stmt)).all())
        return rank_chunks(query, records, top_k=top_k)

    async def delete_chunk(self, chunk_id: str) -> None:
        await self.session.execute(delete(KnowledgeChunk).where(KnowledgeChunk.id == chunk_id))
        await self.session.commit()


async def search_kb(query: str = "") -> dict[str, Any]:
    """供 Agent 工具调用的知识库 Top-K 切片检索接口。"""
    async with async_session_factory() as session:
        records = list(
            (await session.scalars(select(KnowledgeChunk).order_by(KnowledgeChunk.created_at.asc()))).all()
        )
    matched = rank_chunks(query, records, top_k=4)
    return {
        "success": True,
        "code": ToolResultCode.KNOWLEDGE_SEARCH_COMPLETED,
        "message": f"已检索到 {len(matched)} 条与「{query}」最相关的平台规则与技术说明",
        "data": [item["content"] for item in matched],
    }
