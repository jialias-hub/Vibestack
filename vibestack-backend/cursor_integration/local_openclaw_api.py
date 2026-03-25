"""
本地 OpenClaw API 适配器（供 Cursor 调用）
需配合 OpenClaw 的 GitHub 搜索插件使用
"""

import requests
import json

def vibestack_search(requirement: str):
    """
    调用本地 OpenClaw 服务获取 VibeStack 推荐结果
    """
    # OpenClaw 默认运行在 localhost:3000
    url = "http://localhost:3000/api/v1/tool-exec"
    
    payload = {
        "tool": "github_search",
        "params": {
            "query": requirement,
            "min_stars": 300,
            "days_active": 30,
            "licenses": ["mit", "apache-2.0"]
        }
    }
    
    try:
        response = requests.post(url, json=payload)
        return response.json()
    except Exception as e:
        return {"error": f"OpenClaw 服务未启动: {str(e)}"}

# 测试用例
if __name__ == "__main__":
    result = vibestack_search("分析 TikTok 视频热门标签")
    print(json.dumps(result, indent=2, ensure_ascii=False))