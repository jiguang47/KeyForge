from fastapi import APIRouter, UploadFile, Query

from keyforge.app.dependencies import KnowledgeServiceDep, AdminDep, AdminServiceDep

router = APIRouter(prefix="/api/v1", tags=["KeyForge AI Operations"])


@router.get("/admin/metrics")
async def get_admin_metrics(admin_service: AdminServiceDep, _: AdminDep) -> dict:
    """返回管理员观测面板使用的 AI Run 汇总指标。"""
    return await admin_service.get_metrics()


@router.get("/runs")
async def list_runs(admin_service: AdminServiceDep, _: AdminDep, limit: int = 50) -> list[dict]:
    """返回最近的 AI Run 执行轨迹列表。"""
    return await admin_service.list_runs(limit)


@router.get("/runs/{run_id}")
async def get_run(run_id: str, admin_service: AdminServiceDep, _: AdminDep) -> dict:
    """返回单次 AI Run 详情及全部工具调用证据链。"""
    return await admin_service.get_run(run_id)


@router.get("/knowledge")
async def list_knowledge(knowledge_service: KnowledgeServiceDep, _: AdminDep) -> list[dict]:
    """返回已入库的全部知识切片列表。"""
    return await knowledge_service.list_chunks()


@router.get("/knowledge/search")
async def search_knowledge_preview(
    knowledge_service: KnowledgeServiceDep,
    _: AdminDep,
    q: str = Query(..., description="检索测试关键词"),
) -> list[dict]:
    """管理端实时测试知识库相关性检索与命中得分。"""
    return await knowledge_service.search(q, top_k=4)


@router.post("/knowledge/upload")
async def upload_knowledge(
    knowledge_service: KnowledgeServiceDep,
    _: AdminDep,
    file: UploadFile,
) -> dict:
    """上传 PDF/Markdown/TXT 规则文档，完成智能切片入库。"""
    raw_bytes = await file.read()
    count = await knowledge_service.upload_pdf(file.filename or "handbook.pdf", raw_bytes)
    return {"file_name": file.filename, "chunks": count}


@router.delete("/knowledge/{chunk_id}")
async def delete_knowledge_chunk(
    chunk_id: str,
    knowledge_service: KnowledgeServiceDep,
    _: AdminDep,
) -> dict:
    """删除指定知识切片。"""
    await knowledge_service.delete_chunk(chunk_id)
    return {"deleted": chunk_id}
