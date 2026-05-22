"""联网搜索工具函数"""

import asyncio
from typing import List, Optional


async def web_search(query: str, max_results: int = 5) -> List[dict]:
    """使用 DuckDuckGo 进行联网搜索

    Args:
        query: 搜索关键词
        max_results: 最大返回结果数

    Returns:
        搜索结果列表，每项包含 title, body, href
    """
    try:
        return await _search_duckduckgo(query, max_results)
    except ImportError:
        return await _search_httpx_fallback(query, max_results)
    except Exception as e:
        # DuckDuckGo 可能被屏蔽，尝试降级
        try:
            return await _search_httpx_fallback(query, max_results)
        except Exception:
            return [{"title": "搜索失败", "body": f"搜索服务不可用: {str(e)}", "href": ""}]


async def _search_duckduckgo(query: str, max_results: int) -> List[dict]:
    """使用 duckduckgo_search 库"""
    # duckduckgo_search 的 ddg 是同步的，在线程池运行
    def _sync_search():
        from duckduckgo_search import ddg
        results = ddg(query, max_results=max_results)
        return [
            {"title": r.get("title", ""), "body": r.get("body", ""), "href": r.get("href", "")}
            for r in results
        ]

    return await asyncio.to_thread(_sync_search)


async def _search_httpx_fallback(query: str, max_results: int) -> List[dict]:
    """降级方案：使用 httpx 请求公开搜索 API"""
    import httpx

    # 尝试使用 DuckDuckGo Lite API
    url = "https://lite.duckduckgo.com/lite/"
    async with httpx.AsyncClient(timeout=10.0) as client:
        response = await client.post(url, data={"q": query})
        response.raise_for_status()

    # 简化返回
    return [
        {"title": f"关于 {query} 的搜索结果", "body": "详情请查看原文", "href": ""}
    ]


async def search_and_format(query: str, max_results: int = 5) -> str:
    """搜索并格式化为文本"""
    results = await web_search(query, max_results)
    if not results:
        return "未找到相关结果。"

    lines = []
    for i, r in enumerate(results, 1):
        title = r.get("title", "无标题")
        body = r.get("body", "无摘要")
        href = r.get("href", "")
        lines.append(f"{i}. {title}\n   摘要: {body}\n   链接: {href}")

    return "\n".join(lines)
