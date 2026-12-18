# Global Move Studio

全球移民资讯海报生成器：自动聚合最新移民资讯，支持在线筛选、编辑、排版，并将预览画布原样导出为高清 PNG。

## 在线预览

### [立即打开 Global Move Studio →](https://global-move-poster-studio.garfield-wu.chatgpt.site)

![Global Move Studio](public/og.png)

## 功能

- 追踪美国、加拿大、英国、新西兰、澳大利亚、欧盟、希腊、中国香港、新加坡和巴拿马的已接入官方来源
- 按地区和永居、工作签、留学、家庭团聚、政策等主题筛选
- 每张海报最多选择 8 条资讯
- 在线修改标题、摘要、品牌署名、期号、字号和主题配色
- 调整资讯顺序，并保留官方原文入口
- 直接将预览画布原样导出为 2160 像素宽的高清 PNG
- 使用“高达出国”品牌 Logo 与墨绿色视觉主题

## 本地运行

需要 Node.js `>=22.13.0` 和 pnpm。

```bash
pnpm install
pnpm dev
```

打开 `http://localhost:3000`。

## 构建

```bash
pnpm build
```

## 技术栈

- React 19
- Next.js / vinext
- TypeScript
- Cloudflare Workers
- 官方 RSS、Atom、公告页与站点地图
- html-to-image 高清导出

## 说明

自动摘要仅用于资讯整理，不构成移民或法律建议。申请前请以各国移民主管部门发布的最新规则为准。

## 资讯更新

[查看最新数据](https://github.com/wanshiwuwu-design/Global-Move-Studio/blob/immigration-news/news.json) · [查看自动任务及各来源状态](https://github.com/wanshiwuwu-design/Global-Move-Studio/actions/workflows/immigration-news.yml)

- `main` 存放代码，`immigration-news` 存放自动生成的 `news.json`。检查是否更新请看数据分支的 `checkedAt`、各来源的 `lastSuccess` 和公告本身的日期。代码分支的提交时间不会随每次采集而改变。
- GitHub Actions 计划每 15 分钟采集一次，可能延迟或跳过。修改资讯模块并推送至 `main` 会触发采集，也可在 Actions 中手动运行。任务会输出每个来源的记录数、最近日期和失败警告。代码推送时还会对照上次发布的数据检查在线接口。
- 采集成功但没有新政策时，公告日期保持不变。单个来源失败时保留上次记录，素材库只显示最近 120 天的内容。美国签证公告按期号月份展示。国务院索引不可用时，从 USCIS 官方页面查找指向国务院原文的链接。
- 加拿大快速通道的轮次、链接、日期、邀请人数及分数通过格式和一致性检查后，生成中文卡片。美国签证公告只自动校验期号，英国移民规则变更文件只自动校验文件号和日期。这些卡片标为「官方数据自动校验」。其他采集内容保留原文并标为待核验。发布前请核对官方原文。
- 编辑核对的中文稿维护在 `app/api/news/verified-news.mjs`，同一原文链接优先使用编辑稿。增加官方来源时，在 `app/api/news/sources.mjs` 登记并为对应解析器增加测试。请勿直接编辑生成的 `news.json`。

### 站点与数据分开更新

现有网站通过 `/api/news` 读取数据分支。更新数据无需重新发布网站，改动页面或站点接口需要单独部署。使用旧版页面时，自动采集的原文在「官方待核验」中查看。

当前代码默认展示「最新动态」，按资讯日期降序排列。页面可见时每 5 分钟刷新，返回标签页后也会检查。手动刷新会重新读取数据分支，接口设置 10 秒冷却。快照超过 15 分钟时按需检查来源。未开始编辑的海报默认选取最近三条已核验资讯，编辑后保留当前选择、顺序和文案。

### 验证

使用 `node --test tests/official-news.test.mjs tests/news-board.test.mjs` 可离线检查采集逻辑、素材库排序和草稿保留。安装依赖后，`npm test` 会构建站点并运行全部测试，包括实际 Worker 的首页和资讯接口。
