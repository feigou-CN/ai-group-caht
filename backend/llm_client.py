"""异步 LLM 调用封装"""

import json
import re
from typing import List, Optional

from openai import AsyncOpenAI

from models import LLMConfig


async def call_llm(
    config: LLMConfig,
    system_prompt: str,
    messages: List[dict],
    temperature: float = 0.7,
    json_mode: bool = False,
    max_tokens: Optional[int] = None,
) -> str:
    """调用 LLM 并返回文本结果

    Args:
        config: LLM 连接配置
        system_prompt: 系统提示词
        messages: 历史消息列表 [{"role": "user"/"assistant", "content": "..."}]
        temperature: 温度参数
        json_mode: 是否要求 JSON 格式输出
        max_tokens: 最大输出 token 数

    Returns:
        模型返回的文本
    """
    if not config.api_key:
        raise ValueError("API Key 未配置，请在会话设置中填写 LLM 配置")

    client = AsyncOpenAI(api_key=config.api_key, base_url=config.base_url)
    kwargs = {
        "model": config.model_name,
        "messages": [{"role": "system", "content": system_prompt}] + messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }

    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}

    try:
        response = await client.chat.completions.create(**kwargs)
        content = response.choices[0].message.content or ""

        # JSON 模式下如果返回被 markdown 包裹，尝试提取
        if json_mode:
            json_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", content)
            if json_match:
                content = json_match.group(1).strip()

        return content
    except Exception as e:
        raise RuntimeError(f"LLM 调用失败: {str(e)}") from e


async def call_llm_json(
    config: LLMConfig,
    system_prompt: str,
    messages: List[dict],
    temperature: float = 0.7,
) -> dict:
    """调用 LLM 并解析 JSON 返回"""
    content = await call_llm(
        config=config,
        system_prompt=system_prompt,
        messages=messages,
        temperature=temperature,
        json_mode=True,
    )
    return json.loads(content)


async def parse_json_from_text(text: str) -> dict:
    """从文本中提取并解析 JSON 对象"""
    # 尝试直接解析
    text = text.strip()
    if text.startswith("{"):
        return json.loads(text)

    # 尝试从 markdown 代码块提取
    json_match = re.search(r"```(?:json)?\s*(\{[\s\S]*?\})\s*```", text)
    if json_match:
        return json.loads(json_match.group(1))

    # 尝试查找第一个 { 到最后一个 }
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end != -1:
        return json.loads(text[start : end + 1])

    raise ValueError(f"无法从文本中解析 JSON: {text[:200]}")
