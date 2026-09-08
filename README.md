# LexiScope

LexiScope 是一个面向数据科学、人工智能、计算机科学和应用数学学习者的个人英语词汇网站。它支持查询英语单词与短语、保存中文释义、添加自己的术语知识点，并通过复习和测试卡片巩固记忆。

线上站点：[LexiScope 专业英语随身词典](https://lexiscope-word-lab.ariana0926-liu.chatgpt.site)

## 核心功能

### 查询与中文释义

- 输入单词或完整短语，自动合并多余空格，并支持拉丁字母、空格、连字符和撇号。
- 查询顺序为：内置稳定词条 → 收藏夹快照 → 浏览器查询缓存 → LexiScope D1 后端词库。
- 后端词库当前包含 73,228 个英文词条和 89,630 个义项；开放词库通过 ILI 概念标识对齐，用 FreeDict 补充通用缺词，再从 ECDICT 批量加入 676 个经过质量过滤的计算机词头，并加入 55 条经过审核的数据库专业义项。网站搜索不再实时访问牛津、DictionaryAPI.dev 或 MyMemory。
- 对数据库中文字段进行中文字符、空值和纯标点校验，不把英文定义冒充中文释义。
- 针对 `atomicity`、`hierarchical`、`serializability`、`referential integrity`、`normalization`、`foreign key` 等数据库术语提供优先的专业义项，同时保留通用义项。
- 专业标签由英文释义中的领域关键词规则识别；它是可解释的启发式规则，并非机器学习分类器。

### 收藏、知识点与复习

- 收藏夹支持按照字母表顺序或添加顺序排序；点击任意收藏词会按当前顺序进入复习模式。
- 复习页并排显示两张同步翻转的卡片：第一张正面只有英文词，背面为用户选择的 1–3 条释义；第二张正面留白，背面为用户自己保存的知识点。
- 首次复习某个单词时选择释义，之后仍可调整。
- 单词详情页原有的绿色提示框已替换为知识点编辑入口；知识点随收藏词一起保存在浏览器中。
- 收藏卡支持触屏滑动、触控板/鼠标横向拖动和键盘方向键操作，左滑后可置顶或删除。

### 测试

- 从尚未掌握的收藏词中开始单词卡测试，翻面后选择“我记住了”“有几个意思还不熟悉”或“完全不记得”。
- 每个选项的累计次数都保存在收藏夹的内置测试记录中。
- “我记住了”累计达到 3 次后，单词显示绿色“已掌握”标记，并从后续测试集合中排除。

## 数据与产品边界

- 不包含 PDF 识别或 PDF 导入功能。
- 不包含发音功能，也不生成模板化的专业例句。
- 当前版本不调用牛津词典实时接口，也不复制牛津受许可保护的语料库。
- 后端词库使用 Princeton WordNet 3.0 / OMW English Wordnet 2.0、Chinese Open Wordnet 2.0、FreeDict English-Chinese 2025.11.23 和 ECDICT Computing Terms 2025；数据库专业义项参考 PostgreSQL 官方术语表审核。完整许可与署名见 [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md)。
- OMW 英文和中文义项通过 ILI 概念标识连接，避免 adjective satellite 的 `-s`/`-a` 后缀差异造成漏词；`db/curated_dictionary_entries*.json` 保存按版本追加、可审核的补充词条。
- 收藏、释义选择、知识点和测试次数均保存在浏览器 `localStorage` 中，不会自动跨设备同步；清除网站数据会删除记录。
- 应用没有设置收藏单词数量上限；实际容量由浏览器为该站点分配的本地存储额度决定，收藏夹中会显示当前占用量。

## 数据流

```text
用户输入单词或短语
        ↓
内置词条 / 收藏快照 / 本地缓存
        ↓（未命中时）
LexiScope /api/dictionary
        ↓
D1 后端词库（词条 + 别名 + 英汉义项 + 来源）
        ↓
专业领域规则标记与多义项展示
        ↓
收藏到浏览器本地存储
        ↓
释义选择 + 自定义知识点 + 复习卡 + 测试记录
```

## 技术栈

- React 19
- Next.js 16
- TypeScript
- vinext / Vite
- Cloudflare Workers 兼容构建
- OpenAI Sites 部署

## 本地运行与检查

需要 Node.js `>=22.13.0`。

```bash
npm install
npm run dev
```

生产检查：

```bash
npm run lint
npm test
```

## 主要文件

- `app/page.tsx`：词典查询、收藏夹、知识点、复习和测试交互。
- `app/api/dictionary/route.ts`：仅访问本站 D1 数据库的词典查询接口。
- `db/schema.ts`：词条、别名、义项和数据来源结构。
- `drizzle/`：数据库结构与 73,228 个词条的部署迁移。
- `scripts/build_lexicon_migration.py`：从匹配的 OMW 2.0 英文/中文 XML 按 ILI 重建词库迁移。
- `scripts/build_lexicon_delta_migration.py`：为既有 D1 数据库生成 ILI 对齐增量和审核词条迁移。
- `scripts/build_freedict_migration.py`：从 FreeDict eng-zho TEI 构建仅补缺词头的精简迁移，并过滤空值、超长值和高风险单字错配。
- `scripts/build_ecdict_computing_migration.py`：从 ECDICT CSV 选取带 `[计]` 标记、具有英文定义且有语料频次的缺失词头，并叠加审核后的数据库义项。
- `app/globals.css`：页面视觉设计、翻转卡片、响应式布局和交互状态。
- `app/layout.tsx`：网站标题、描述、字体和图标。
- `.openai/hosting.json`：OpenAI Sites 项目配置。
