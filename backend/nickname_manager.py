"""网名管理：缓存 + 爬取 + 随机生成不重名昵称"""

import json
import os
import random
import re
from datetime import datetime, timezone
from typing import List, Set

CACHE_FILE = os.path.join(os.path.dirname(__file__), "nickname_cache.json")

# 内置备选列表（缓存失败时使用）
FALLBACK_NICKNAMES = [
    "AAA建材王哥", "不吃香菜", "早起失败户", "深夜emo选手",
    "清风徐来", "深海里的星星", "熬夜冠军", "奶茶鉴定师",
    "逻辑鬼才", "杠精本精", "佛系青年", "摸鱼大师",
    "退堂鼓演奏家", "社恐本恐", "社牛症患者", "吃瓜一线",
    "互联网嘴替", "人间清醒", "摆烂王", "内卷之王",
    "龙王归来", "大佬带带我", "已黑化", "重生之我在群聊",
    "甲方爸爸", "打工人", "键盘侠", "围观群众",
    "今天吃什么", "明天再说", "无所谓我会出手", "你说的都对",
    "尊嘟假嘟", "阿巴阿巴", "精神状态良好", "绝绝子",
    "全网通缉犯", "冷场体质", "暴富锦鲤", "废话输出机",
    "睡觉第一名", "减肥失败专家", "朋友圈诗人", "人间凑数",
    "香菜请离开", "吃饺子不蘸醋", "北方人两米八", "南方人一米五",
    "云吸猫患者", "狗都不理", "喵星人", "汪星人驻华大使",
    "互联网街溜子", "赛博算命", "电子木鱼敲一下", "赛博财神",
    "古希腊掌管XX的神", "当代鲁迅", "野生程序员", "民间科学家",
    "群聊气氛组", "忧郁的莎士比亚", "快乐加倍", "悲伤减半",
    "天选打工人", "职场PUA免疫者", "躺平学教授", "奋斗逼",
    "代码敲出火星子", "Bug生产者", "需求变更恐惧症", "甲方说啥都对",
    "秃头程序员", "发际线保卫战", "头发管理大师", "植发候选人",
    "周末去哪玩", "加班到天明", "月薪三千", "年入百万不是梦",
]


def _load_cache() -> dict:
    """加载缓存"""
    if os.path.exists(CACHE_FILE):
        try:
            with open(CACHE_FILE, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {"nicknames": FALLBACK_NICKNAMES, "crawled_at": None}


def _save_cache(nicknames: List[str]):
    with open(CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump({
            "nicknames": nicknames,
            "crawled_at": datetime.now(timezone.utc).isoformat(),
        }, f, ensure_ascii=False, indent=2)


def _is_cache_stale(crawled_at: str | None) -> bool:
    """缓存超过 30 天则需要重新爬取"""
    if not crawled_at:
        return True
    try:
        dt = datetime.fromisoformat(crawled_at)
        return (datetime.now(timezone.utc) - dt).days > 30
    except Exception:
        return True


async def _scrape_nicknames() -> List[str]:
    """从网络爬取中文网名"""
    try:
        from search_tool import web_search

        nicknames: set[str] = set(FALLBACK_NICKNAMES)
        queries = [
            "中文网名大全 搞笑",
            "有趣的网络昵称 搞笑",
            "QQ搞笑网名 创意",
            "互联网抽象昵称 有个性的网名",
        ]

        for query in queries:
            try:
                results = await web_search(query, max_results=5)
                for r in results:
                    body = r.get("body", "") + r.get("title", "")
                    # 提取中文网名（2-12个字符）
                    found = re.findall(r"[一-鿿\w]{2,12}", body)
                    for n in found:
                        if 2 <= len(n) <= 12:
                            nicknames.add(n)
            except Exception:
                continue

        # 过滤过短/过长的
        result = [n for n in nicknames if 2 <= len(n) <= 12]
        if len(result) >= 30:
            return result
    except Exception:
        pass

    return FALLBACK_NICKNAMES[:]


def get_nickname_pool() -> list[str]:
    """同步获取当前可用的网名池"""
    cache = _load_cache()
    return cache.get("nicknames", FALLBACK_NICKNAMES)


def pick_nicknames(count: int, used: Set[str]) -> list[str]:
    """从池中选取 count 个未被 used 引用的网名"""
    pool = [n for n in get_nickname_pool() if n not in used]
    random.shuffle(pool)
    result: list[str] = []
    for name in pool:
        if len(result) >= count:
            break
        if name not in used:
            result.append(name)
            used.add(name)
    # 不够就用数字后缀
    i = 1
    while len(result) < count:
        fallback = f"群友{random.randint(10, 99)}号"
        if fallback not in used:
            result.append(fallback)
            used.add(fallback)
        i += 1
    return result


async def refresh_cache_if_stale():
    """检查并刷新缓存"""
    cache = _load_cache()
    if _is_cache_stale(cache.get("crawled_at")):
        nicknames = await _scrape_nicknames()
        _save_cache(nicknames)
