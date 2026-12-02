from typing import Annotated, Any

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from keyforge_commerce.config import get_settings
from keyforge_commerce.models import (
    AfterSaleRecord,
    LogisticsRecord,
    Order,
    Product,
    ensure_tables,
    get_session,
    get_utcnow,
    session_factory,
)
from keyforge_commerce.seed import DEMO_PERSONAS, seed_commerce_data

SessionDep = Annotated[AsyncSession, Depends(get_session)]


class CurrentActor(BaseModel):
    user_id: str
    role: str = "user"


class SwitchPersonaRequest(BaseModel):
    persona_id: str


class CreateOrderItem(BaseModel):
    product_id: str
    quantity: int = Field(default=1, ge=1, le=20)


class CreateOrderRequest(BaseModel):
    items: list[CreateOrderItem]
    receiver_name: str = "林深"
    receiver_phone: str = "13800138624"
    shipping_address: str = "广东省深圳市南山区粤海街道科苑南路 3099 号中国储能大厦 18F"
    note: str | None = None


class CancelOrderRequest(BaseModel):
    reason: str = "拍错配列/轴体规格，重新选购"


class UpdateAddressRequest(BaseModel):
    receiver_name: str
    receiver_phone: str
    shipping_address: str


class CreateAfterSaleRequest(BaseModel):
    order_id: str
    service_type: str = "退货退款"
    reason: str
    refund_amount: float | None = None


def encode_token(user_id: str, role: str) -> str:
    settings = get_settings()
    return jwt.encode({"user_id": user_id, "role": role}, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def get_actor(authorization: Annotated[str | None, Header()] = None) -> CurrentActor:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="缺少 Bearer Token")
    token = authorization.split(" ", 1)[1]
    settings = get_settings()
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    return CurrentActor(user_id=payload["user_id"], role=payload.get("role", "user"))


ActorDep = Annotated[CurrentActor, Depends(get_actor)]


def serialize_product(p: Product) -> dict[str, Any]:
    return {
        "id": p.id,
        "name": p.name,
        "category": p.category,
        "sale_mode": p.sale_mode,
        "sale_mode_label": p.sale_mode_label,
        "price": p.price,
        "stock": p.stock,
        "status": p.status,
        "badge_tone": p.badge_tone,
        "tagline": p.tagline,
        "description": p.description,
        "specs": p.specs,
    }


def serialize_order(o: Order) -> dict[str, Any]:
    return {
        "id": o.id,
        "user_id": o.user_id,
        "status": o.status,
        "status_label": o.status_label,
        "total_amount": o.total_amount,
        "receiver_name": o.receiver_name,
        "receiver_phone": o.receiver_phone,
        "shipping_address": o.shipping_address,
        "note": o.note,
        "items": o.items,
        "created_at": o.created_at.isoformat() if o.created_at else None,
    }


def serialize_after_sale(a: AfterSaleRecord) -> dict[str, Any]:
    return {
        "id": a.id,
        "order_id": a.order_id,
        "user_id": a.user_id,
        "service_type": a.service_type,
        "status": a.status,
        "status_label": a.status_label,
        "reason": a.reason,
        "refund_amount": a.refund_amount,
        "resolution_note": a.resolution_note,
        "created_at": a.created_at.isoformat() if a.created_at else None,
    }


async def lifespan(_: FastAPI):
    await ensure_tables()
    async with session_factory() as session:
        await seed_commerce_data(session)
    yield


app = FastAPI(
    title="KeyForge Commerce Service",
    description="KeyForge 键造局 — 客制化机械键盘商品、订单履约、顺丰保价物流与售后核心服务",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
        "http://localhost:4173",
        "http://127.0.0.1:4173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health_check():
    return {"status": "ok", "service": "keyforge-commerce-service"}


# -------------------- 演示角色与鉴权签发 --------------------
@app.get("/api/v1/auth/personas")
async def list_personas():
    return {
        "personas": [
            {
                **p,
                "access_token": encode_token(p["id"], p["role"]),
            }
            for p in DEMO_PERSONAS
        ]
    }


@app.post("/api/v1/auth/reset-demo")
async def reset_demo_data(session: SessionDep):
    await seed_commerce_data(session, force_reset=True)
    return {"success": True, "message": "已重置 KeyForge 商城演示种子数据"}


# -------------------- 商品公开与 AI 工具接口 --------------------
@app.get("/api/v1/catalog/products")
async def list_catalog_products(
    session: SessionDep,
    category: str | None = None,
    q: str | None = None,
):
    stmt = select(Product).order_by(Product.created_at.desc(), Product.id)
    if category and category != "全部":
        stmt = stmt.where(Product.category == category)
    records = list((await session.scalars(stmt)).all())
    if q and q.strip():
        kw = q.strip().lower()
        records = [
            p
            for p in records
            if kw in p.name.lower()
            or kw in p.category.lower()
            or kw in p.tagline.lower()
            or kw in p.description.lower()
            or kw in str(p.specs).lower()
        ]
    return {"items": [serialize_product(p) for p in records]}


@app.get("/api/v1/products")
async def ai_search_products(
    session: SessionDep,
    _: ActorDep,
    query: str = Query(default="", description="搜索关键词"),
):
    all_products = list(
        (await session.scalars(select(Product).order_by(Product.created_at.desc(), Product.id))).all()
    )
    kw = query.strip().lower()
    if not kw or kw in ("全部", "所有", "推荐", "商品", "外设", "客制化", "器材"):
        matched = all_products[:10]
    else:
        tokens = [t for t in kw.replace("％", "%").split() if t]
        scored: list[tuple[int, Product]] = []
        for p in all_products:
            primary_text = f"{p.id} {p.name} {p.category} {p.sale_mode_label} {p.tagline}".lower()
            secondary_text = f"{p.description} {p.specs}".lower()
            score = 0
            if kw in primary_text:
                score += 6
            elif kw in secondary_text:
                score += 3
            for tok in tokens:
                if tok in primary_text:
                    score += 4
                elif tok in secondary_text:
                    score += 1
            if score > 0:
                scored.append((score, p))

        if scored:
            scored.sort(key=lambda pair: pair[0], reverse=True)
            matched = [p for _, p in scored[:8]]
        else:
            fuzzy_scored = []
            for p in all_products:
                primary_text = p.name + p.category + p.tagline
                secondary_text = p.description + str(p.specs)
                cjk_hits = sum(
                    (2 if ch in primary_text else 1)
                    for ch in set(kw)
                    if "\u4e00" <= ch <= "\u9fff" and ch in (primary_text + secondary_text)
                )
                if cjk_hits >= 2:
                    fuzzy_scored.append((cjk_hits, p))
            fuzzy_scored.sort(key=lambda pair: pair[0], reverse=True)
            matched = [p for _, p in fuzzy_scored[:8]]

    return {
        "success": True,
        "code": "PRODUCTS_FOUND" if matched else "PRODUCTS_EMPTY",
        "message": f"共检索到 {len(matched)} 款匹配的在售器材" if matched else f"未找到与「{query}」直接匹配的在售商品",
        "data": [serialize_product(p) for p in matched],
    }


@app.get("/api/v1/products/{product_id}")
async def get_product_detail(product_id: str, session: SessionDep):
    normalized = product_id.strip().upper().replace("-", "_")
    product = await session.get(Product, normalized)
    if product is None:
        return {
            "success": False,
            "code": "PRODUCT_NOT_FOUND",
            "message": f"未找到商品编号为 {normalized} 的装备信息",
            "data": None,
        }
    return {
        "success": True,
        "code": "PRODUCT_FOUND",
        "message": "成功获取装备详情与规格参数",
        "data": serialize_product(product),
    }


# -------------------- 买家订单与履约接口 --------------------
@app.get("/api/v1/orders")
async def list_user_orders(actor: ActorDep, session: SessionDep):
    stmt = select(Order).where(Order.user_id == actor.user_id).order_by(Order.created_at.desc())
    orders = list((await session.scalars(stmt)).all())
    return {
        "success": True,
        "code": "ORDERS_FOUND",
        "message": f"当前买家共有 {len(orders)} 笔订单",
        "data": [serialize_order(o) for o in orders],
    }


@app.get("/api/v1/orders/{order_id}")
async def get_order_detail(order_id: str, actor: ActorDep, session: SessionDep):
    normalized = order_id.strip().upper().replace("-", "_")
    order = await session.get(Order, normalized)
    if order is None or (actor.role == "user" and order.user_id != actor.user_id):
        return {
            "success": False,
            "code": "ORDER_NOT_FOUND",
            "message": f"未在您的账户下找到编号为 {normalized} 的订单记录",
            "data": None,
        }
    return {
        "success": True,
        "code": "ORDER_FOUND",
        "message": "成功获取订单详情",
        "data": serialize_order(order),
    }


@app.get("/api/v1/orders/{order_id}/logistics")
async def get_order_logistics(order_id: str, actor: ActorDep, session: SessionDep):
    normalized = order_id.strip().upper().replace("-", "_")
    order = await session.get(Order, normalized)
    if order is None or (actor.role == "user" and order.user_id != actor.user_id):
        return {
            "success": False,
            "code": "ORDER_NOT_FOUND",
            "message": f"未在您的账户下找到订单 {normalized} 的物流信息",
            "data": None,
        }
    record = await session.get(LogisticsRecord, normalized)
    if record is None:
        return {
            "success": True,
            "code": "LOGISTICS_PENDING",
            "message": "该订单暂未生成快递揽收轨迹",
            "data": {
                "order_id": normalized,
                "carrier": "顺丰速运（待分配）",
                "tracking_no": "暂未出单",
                "status": "pending_shipment",
                "status_label": "待发货",
                "insured_amount": order.total_amount,
                "timeline": [],
            },
        }
    return {
        "success": True,
        "code": "LOGISTICS_FOUND",
        "message": "成功获取顺丰保价物流轨迹",
        "data": {
            "order_id": record.order_id,
            "carrier": record.carrier,
            "tracking_no": record.tracking_no,
            "status": record.status,
            "status_label": record.status_label,
            "insured_amount": record.insured_amount,
            "timeline": record.timeline,
        },
    }


@app.post("/api/v1/orders")
async def create_order(payload: CreateOrderRequest, actor: ActorDep, session: SessionDep):
    if not payload.items:
        raise HTTPException(status_code=400, detail="至少需要选择一件商品")

    order_items: list[dict[str, Any]] = []
    total_amount = 0.0
    has_group_buy = False

    for req_item in payload.items:
        prod = await session.get(Product, req_item.product_id)
        if prod is None:
            raise HTTPException(status_code=404, detail=f"商品 {req_item.product_id} 不存在")
        if prod.stock < req_item.quantity:
            raise HTTPException(status_code=400, detail=f"商品 {prod.name} 库存不足（剩余 {prod.stock}）")
        prod.stock -= req_item.quantity
        if prod.sale_mode == "group_buy":
            has_group_buy = True
        line_total = round(prod.price * req_item.quantity, 2)
        total_amount = round(total_amount + line_total, 2)
        order_items.append(
            {
                "product_id": prod.id,
                "product_name": prod.name,
                "spec_label": f"{prod.sale_mode_label} · 官方标配",
                "quantity": req_item.quantity,
                "unit_price": prod.price,
            }
        )

    count = (await session.scalar(select(func.count(Order.id)))) or 0
    new_order_id = f"ORDER_{count + 1:03d}"
    while await session.get(Order, new_order_id) is not None:
        count += 1
        new_order_id = f"ORDER_{count + 1:03d}"

    init_status = "paid" if has_group_buy else "pending_shipment"
    init_label = "已支付" if has_group_buy else "待发货"

    new_order = Order(
        id=new_order_id,
        user_id=actor.user_id,
        status=init_status,
        status_label=init_label,
        total_amount=total_amount,
        receiver_name=payload.receiver_name,
        receiver_phone=payload.receiver_phone,
        shipping_address=payload.shipping_address,
        note=payload.note,
        items=order_items,
    )
    session.add(new_order)
    await session.flush()

    session.add(
        LogisticsRecord(
            order_id=new_order_id,
            carrier="顺丰速运（特快全额保价）",
            tracking_no="待仓库复核出单",
            status="pending_shipment",
            status_label="待发货",
            insured_amount=total_amount,
            timeline=[
                {
                    "time": get_utcnow().strftime("%Y-%m-%d %H:%M"),
                    "title": "订单支付成功，已推送精密外设仓",
                    "detail": "正在安排 QC 复检与防震珍珠棉打包。",
                }
            ],
        )
    )
    await session.commit()
    return {"success": True, "data": serialize_order(new_order)}


@app.post("/api/v1/orders/{order_id}/cancel")
async def cancel_user_order(
    order_id: str,
    payload: CancelOrderRequest,
    actor: ActorDep,
    session: SessionDep,
):
    normalized = order_id.strip().upper().replace("-", "_")
    order = await session.get(Order, normalized)
    if order is None or order.user_id != actor.user_id:
        raise HTTPException(status_code=404, detail="订单不存在")
    if order.status in ("completed", "cancelled", "refunded", "shipped"):
        raise HTTPException(
            status_code=400,
            detail=f"当前订单处于「{order.status_label}」状态，不支持直接取消订单，如需帮助请申请售后或联系装机技师",
        )

    order.status = "cancelled"
    order.status_label = "已取消"
    order.note = f"买家自助取消：{payload.reason}"
    for item in order.items:
        prod = await session.get(Product, item["product_id"])
        if prod is not None:
            prod.stock += int(item.get("quantity", 1))
    await session.commit()
    return {"success": True, "data": serialize_order(order)}


@app.patch("/api/v1/orders/{order_id}/address")
async def update_order_address(
    order_id: str,
    payload: UpdateAddressRequest,
    actor: ActorDep,
    session: SessionDep,
):
    normalized = order_id.strip().upper().replace("-", "_")
    order = await session.get(Order, normalized)
    if order is None or order.user_id != actor.user_id:
        raise HTTPException(status_code=404, detail="订单不存在")
    if order.status in ("completed", "cancelled", "refunded"):
        raise HTTPException(status_code=400, detail=f"订单已处于「{order.status_label}」终态，无法修改收货地址")

    order.receiver_name = payload.receiver_name.strip()
    order.receiver_phone = payload.receiver_phone.strip()
    order.shipping_address = payload.shipping_address.strip()
    await session.commit()
    return {"success": True, "data": serialize_order(order)}


# -------------------- 售后查询与提交接口 --------------------
@app.get("/api/v1/after-sales")
async def list_user_after_sales(
    actor: ActorDep,
    session: SessionDep,
    order_id: str | None = None,
):
    stmt = select(AfterSaleRecord).where(AfterSaleRecord.user_id == actor.user_id).order_by(
        AfterSaleRecord.created_at.desc()
    )
    if order_id:
        normalized = order_id.strip().upper().replace("-", "_")
        stmt = stmt.where(AfterSaleRecord.order_id == normalized)
    records = list((await session.scalars(stmt)).all())
    return {
        "success": True,
        "code": "AFTER_SALES_FOUND",
        "message": f"共查询到 {len(records)} 条售后工单记录",
        "data": [serialize_after_sale(r) for r in records],
    }


@app.post("/api/v1/after-sales")
async def create_after_sale(
    payload: CreateAfterSaleRequest,
    actor: ActorDep,
    session: SessionDep,
):
    normalized = payload.order_id.strip().upper().replace("-", "_")
    order = await session.get(Order, normalized)
    if order is None or order.user_id != actor.user_id:
        raise HTTPException(status_code=404, detail="关联订单不存在")

    count = (await session.scalar(select(func.count(AfterSaleRecord.id)))) or 0
    new_as_id = f"AS_{count + 1:03d}"
    while await session.get(AfterSaleRecord, new_as_id) is not None:
        count += 1
        new_as_id = f"AS_{count + 1:03d}"

    record = AfterSaleRecord(
        id=new_as_id,
        order_id=normalized,
        user_id=actor.user_id,
        service_type=payload.service_type,
        status="pending",
        status_label="待处理",
        reason=payload.reason.strip(),
        refund_amount=payload.refund_amount if payload.refund_amount is not None else order.total_amount,
        resolution_note="已收到您的售后申请，KeyForge 客制化质检技师将在 24 小时内结合开箱记录完成审核。",
    )
    session.add(record)
    await session.commit()
    return {"success": True, "data": serialize_after_sale(record)}


# -------------------- 人工技师工作台侧栏买家全景快照 --------------------
@app.get("/api/v1/staff/users/{target_user_id}/overview")
async def get_customer_overview(
    target_user_id: str,
    actor: ActorDep,
    session: SessionDep,
):
    if actor.role not in ("staff", "admin"):
        raise HTTPException(status_code=403, detail="仅限技师或管理员查询买家全景档案")

    orders = list(
        (
            await session.scalars(
                select(Order).where(Order.user_id == target_user_id).order_by(Order.created_at.desc())
            )
        ).all()
    )
    after_sales = list(
        (
            await session.scalars(
                select(AfterSaleRecord)
                .where(AfterSaleRecord.user_id == target_user_id)
                .order_by(AfterSaleRecord.created_at.desc())
            )
        ).all()
    )
    persona_meta = next((p for p in DEMO_PERSONAS if p["id"] == target_user_id), None)
    return {
        "user": persona_meta or {"id": target_user_id, "name": target_user_id, "badge": "注册买家"},
        "orders": [serialize_order(o) for o in orders],
        "after_sales": [serialize_after_sale(a) for a in after_sales],
    }
