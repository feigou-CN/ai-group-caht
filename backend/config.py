"""默认配置"""

# 管理员 LLM 温度
ADMIN_TEMPERATURE = 0.7
# 群员 LLM 温度
MEMBER_TEMPERATURE = 0.8

# 搜索相关
SEARCH_MAX_RESULTS = 5

# 压缩总结 token 上限
SUMMARY_MAX_TOKENS = 200

# 会话文件目录
SESSION_DIR = "sessions"

# 定期总结间隔（发言条数）
SUMMARY_INTERVAL = 15

# 群员回复间隔（秒）
RESPONSE_GAP = 1.0
