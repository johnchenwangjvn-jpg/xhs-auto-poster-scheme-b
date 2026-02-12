# 🌐 小红书自动发文系统 - 方案 B：扩展 MCP Server

> **特点**：与 OpenClaw 集成，通过 MCP 协议调用工具

## 架构

```
OpenClaw (GPT-5.1)
    ⬇️
MCP Server (方案 B)
    ├─ fetch_xhs_keywords (爬虫)
    ├─ generate_posts (AI生成)
    └─ batch_publish (发布)
```

## 快速开始

### 1. 安装依赖

```bash
cd /Users/john/.openclaw/workspace/xhs-auto-poster-scheme-b
npm install
npm run playwright:install
```

### 2. 启动 MCP Server

```bash
npm run dev
```

输出应显示：
```
🚀 小红书自动发文 MCP Server (方案 B) 启动成功
```

### 3. 在 OpenClaw 中使用

配置 OpenClaw 连接到本 MCP Server（参考 openclaw-integration.md），然后可以在 OpenClaw 中调用：

```
帮我自动发布 10 篇关于"护肤"的小红书笔记
```

OpenClaw 将：
1. 调用 `fetch_xhs_keywords` 爬取热搜关键词
2. 调用 `generate_posts` 为关键词生成文案
3. 调用 `batch_publish` 自动发布

## MCP 工具定义

### 1. `fetch_xhs_keywords`

爬取小红书热搜和话题

**输入**：
- `limit` (number, 可选): 返回关键词数量，默认 20

**输出**：
```json
{
  "count": 20,
  "keywords": [
    {
      "name": "护肤秘诀",
      "category": "护肤",
      "hotness": 95
    }
  ]
}
```

### 2. `generate_posts`

为关键词生成文案

**输入**：
- `keywords` (array): 关键词列表，如 ["护肤", "就业"]
- `count` (number, 可选): 每个关键词生成的变体数量，默认 5

**输出**：
```json
{
  "count": 10,
  "posts": [
    {
      "id": "uuid",
      "keyword": "护肤",
      "variant": 1,
      "title": "护肤秘诀：关于护肤的专业知识分享",
      "content": "...",
      "topics": ["护肤", "护肤", "分享", "干货"]
    }
  ]
}
```

### 3. `batch_publish`

批量发布文案

**输入**：
- `postIds` (array): 要发布的文案 ID 列表
- `autoClick` (boolean, 可选): 是否自动点击发布，默认 true

**输出**：
```json
{
  "total": 10,
  "success": 9,
  "message": "批量发布完成：9/10 成功"
}
```

## 优势

✅ 无需单独启动 CLI，直接在 OpenClaw 中操作
✅ 可以让 AI 智能决策，更灵活
✅ 完整的 MCP 协议支持
✅ 易于集成到现有 OpenClaw 工作流

## 劣势

❌ 依赖 OpenClaw 环境
❌ 不适合完全自动化的定时任务

## 配置 OpenClaw 集成

编辑 `~/.openclaw/openclaw.json`：

```json
{
  "agents": {
    "defaults": {
      "mcpServers": {
        "xhs-auto-poster-b": {
          "command": "npm",
          "args": ["run", "dev"],
          "cwd": "/Users/john/.openclaw/workspace/xhs-auto-poster-scheme-b"
        }
      }
    }
  }
}
```

或使用 CLI：

```bash
openclaw add-mcp-server xhs-auto-poster-b npm run dev --cwd /Users/john/.openclaw/workspace/xhs-auto-poster-scheme-b
```

## 许可证

MIT
