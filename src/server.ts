/**
 * 小红书自动发文系统 - 方案 B
 * 扩展现有 MCP Server 的版本
 * 
 * 新增工具：
 * - fetch_xhs_keywords: 爬取热搜关键词
 * - generate_posts: 为关键词生成文案
 * - batch_publish: 批量发布
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { chromium, BrowserContext } from "playwright";
import { v4 as uuidv4 } from "uuid";
import { z } from "zod";

// ============ 爬虫模块 ============

class XhsCrawler {
  private context: BrowserContext | null = null;
  private profilePath = "/Users/john/.openclaw/workspace/.xhs-profile";

  async initialize(): Promise<void> {
    this.context = await chromium.launchPersistentContext(this.profilePath, {
      headless: false,
    });
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
  }

  async fetchKeywords(): Promise<
    { name: string; category: string; hotness: number }[]
  > {
    if (!this.context) throw new Error("Crawler not initialized");

    const page = await this.context.newPage();

    try {
      // 爬取首页热搜
      await page.goto("https://www.xiaohongshu.com/", {
        waitUntil: "networkidle",
      });

      const keywords = await page.evaluate(() => {
        const items: { name: string; category?: string }[] = [];
        const elements = document.querySelectorAll(
          '[class*="hot"], [class*="trend"]'
        );

        elements.forEach((el) => {
          const text = el.textContent?.trim();
          if (text && text.length < 50) {
            items.push({ name: text });
          }
        });

        return items.slice(0, 20);
      });

      // 添加分类和热度
      return keywords.map((k, i) => ({
        name: k.name,
        category: this.categorize(k.name),
        hotness: 100 - i * 5,
      }));
    } finally {
      await page.close();
    }
  }

  private categorize(keyword: string): string {
    const categories: Record<string, string[]> = {
      护肤: ["护肤", "皮肤", "面膜"],
      生活: ["生活", "日常", "分享"],
      穿搭: ["穿搭", "服装", "风格"],
      就业: ["就业", "求职", "工作"],
      健康: ["健康", "保健", "运动"],
    };

    for (const [cat, keywords] of Object.entries(categories)) {
      if (keywords.some((k) => keyword.includes(k))) {
        return cat;
      }
    }
    return "综合";
  }
}

// ============ 文案生成器 ============

class PostGenerator {
  async generateVariants(
    keyword: string,
    category: string
  ): Promise<
    {
      variant: number;
      title: string;
      content: string;
      topics: string[];
    }[]
  > {
    const styles = [
      "专业知识分享",
      "生活方式分享",
      "情感观点输出",
      "实用建议",
      "故事叙述",
    ];

    return styles.map((style, i) => ({
      variant: i + 1,
      title: `${keyword}：关于${keyword}的${style}`,
      content: `分享我对${keyword}的认识和看法。这个话题很有意思，让我从几个方面来谈一下...`,
      topics: [keyword, category, "分享", "干货"],
    }));
  }
}

// ============ 发布管理器 ============

class Publisher {
  private context: BrowserContext | null = null;
  private profilePath = "/Users/john/.openclaw/workspace/.xhs-profile";

  async initialize(): Promise<void> {
    this.context = await chromium.launchPersistentContext(this.profilePath, {
      headless: false,
    });
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
  }

  async publishPost(
    title: string,
    content: string,
    topics: string[]
  ): Promise<boolean> {
    if (!this.context) throw new Error("Publisher not initialized");

    const page = await this.context.newPage();

    try {
      await page.goto("https://creator.xiaohongshu.com/creation/publish", {
        waitUntil: "networkidle",
      });

      await page.waitForTimeout(1000);

      // 填写标题
      try {
        await page.fill(
          'textarea[placeholder*="标题"], input[placeholder*="标题"]',
          title
        );
      } catch {
        // 忽略错误
      }

      // 填写正文
      try {
        await page.fill('textarea[placeholder*="正文"]', content);
      } catch {
        // 忽略错误
      }

      // 添加话题
      for (const topic of topics) {
        try {
          const topicInput = await page.$('input[placeholder*="话题"]');
          if (topicInput) {
            await topicInput.fill(topic);
            await page.keyboard.press("Enter");
            await page.waitForTimeout(200);
          }
        } catch {
          // 继续
        }
      }

      // 点击发布
      const button =
        (await page.$('button:has-text("发布")')) ||
        (await page.$('button:has-text("发 布")'));

      if (button) {
        await button.scrollIntoViewIfNeeded();
        await button.click();
        await page.waitForTimeout(2000);
        return true;
      }

      return false;
    } finally {
      await page.close();
    }
  }
}

// ============ 存储 ============

const keywordCache = new Map<string, any>();
const generatedPosts = new Map<string, any>();

// ============ MCP Server ============

async function main() {
  const server = new McpServer(
    {
      name: "xhs-auto-poster-scheme-b",
      version: "1.0.0",
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  // 工具 1：爬取关键词
  server.registerTool(
    "fetch_xhs_keywords",
    {
      description:
        "从小红书爬取首页热搜和发现页热门话题，返回 Top 20 关键词",
      inputSchema: z.object({
        limit: z
          .number()
          .optional()
          .default(20)
          .describe("返回的关键词数量"),
      }),
    },
    async (args) => {
      const crawler = new XhsCrawler();
      try {
        await crawler.initialize();
        const keywords = await crawler.fetchKeywords();

        // 存储到缓存
        keywords.forEach((k) => {
          keywordCache.set(k.name, k);
        });

        return {
          content: [
            {
              type: "text" as const,
              text: JSON.stringify(
                {
                  count: keywords.length,
                  keywords: keywords.slice(0, args.limit),
                  message: `已爬取 ${keywords.length} 个热门关键词`,
                },
                null,
                2
              ),
            },
          ],
        };
      } finally {
        await crawler.close();
      }
    }
  );

  // 工具 2：生成文案
  server.registerTool(
    "generate_posts",
    {
      description:
        "为给定的关键词生成 5 个不同风格的小红书文案，每个关键词生成一个帖子",
      inputSchema: z.object({
        keywords: z
          .array(z.string())
          .describe("要生成文案的关键词列表"),
        count: z
          .number()
          .optional()
          .default(5)
          .describe("每个关键词生成的文案数量"),
      }),
    },
    async (args) => {
      const generator = new PostGenerator();
      const allPosts: any[] = [];

      for (const keyword of args.keywords) {
        const cached = keywordCache.get(keyword);
        const category = cached?.category || "综合";

        const posts = await generator.generateVariants(keyword, category);
        allPosts.push(
          ...posts.map((p) => ({
            id: uuidv4(),
            keyword,
            ...p,
          }))
        );

        // 缓存
        posts.forEach((p) => {
          generatedPosts.set(`${keyword}-${p.variant}`, p);
        });
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                count: allPosts.length,
                posts: allPosts,
                message: `已为 ${args.keywords.length} 个关键词生成 ${allPosts.length} 篇文案`,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 工具 3：批量发布
  server.registerTool(
    "batch_publish",
    {
      description: "批量发布已生成的文案到小红书",
      inputSchema: z.object({
        postIds: z
          .array(z.string())
          .describe("要发布的文案 ID 列表"),
        autoClick: z
          .boolean()
          .optional()
          .default(true)
          .describe("是否自动点击发布按钮"),
      }),
    },
    async (args) => {
      const publisher = new Publisher();
      let successCount = 0;

      try {
        await publisher.initialize();

        for (const postId of args.postIds) {
          const post = Array.from(generatedPosts.values()).find(
            (p) => `${p.keyword}-${p.variant}` === postId
          );

          if (post) {
            const published = await publisher.publishPost(
              post.title,
              post.content,
              post.topics
            );
            if (published) {
              successCount++;
            }
            await new Promise((resolve) => setTimeout(resolve, 5000));
          }
        }
      } finally {
        await publisher.close();
      }

      return {
        content: [
          {
            type: "text" as const,
            text: JSON.stringify(
              {
                total: args.postIds.length,
                success: successCount,
                message: `批量发布完成：${successCount}/${args.postIds.length} 成功`,
              },
              null,
              2
            ),
          },
        ],
      };
    }
  );

  // 连接到 stdio
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error("🚀 小红书自动发文 MCP Server (方案 B) 启动成功");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
