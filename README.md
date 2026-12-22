![言脉 YANMAI · AI 辅助定性研究工作台，引号中延伸出交织的编码分支](media/yanmai.png)

[**打开在线演示 ↗**](https://songzeyu23.github.io/yanmai/)　 ·　 [观看 2 分 30 秒视频](https://github.com/songzeyu23/yanmai/releases/download/v1.0.0/yanmai-demo.mp4)　 ·　 [下载源代码](https://github.com/songzeyu23/yanmai/archive/refs/tags/v1.0.0.zip)　 ·　 [查看 Excel 样例](media/example.xlsx)

**言脉用 AI 帮用户研究者从多份访谈中提炼主题，让每一条编码都能追溯到受访者的原话。** 研究者选定分析框架后，AI 找出相关片段并建议归类，研究者逐条复核后即可导出编码本。

## 为什么做言脉

**受访者说「我没点进去」，这算一次「查看原文」吗？**

在一次模拟访谈测试中，AI 把这句话归到了「查看原文」下，因为它是个反例。如果想了解用户如何核实 AI 搜索结果，这句话值得保留。可要统计有多少人点开过原文，直接按标签计数就可能多算一人。

逐段查找原话很耗时，判断一句话能证明什么又离不开研究问题。言脉让研究者在同一屏对照原文、分类路径和 AI 的理由，只有确认接受的标注才进入统计。

## 产品演示

[![播放产品演示，含中文字幕、配乐和操作音效，时长 02:30](media/video.png)](https://github.com/songzeyu23/yanmai/releases/download/v1.0.0/yanmai-demo.mp4)

**试试「AI 搜索用户信任研究」**　[免 Key 体验](https://songzeyu23.github.io/yanmai/)使用三份虚构访谈和 DeepSeek 预生成的结果，无需注册或安装。建议使用桌面浏览器。

1. 点「对比三棵树」，对照每棵树的核心问题、关注点和可能弱化的内容。
2. 点「开始复核」，进入第二棵树「核实操作与采用决策」的 10 条建议。
3. 选择 P03，找到第 09 条。读完拍照、删除和检查结果的原话，再判断「小范围试验」这个编码是否合适。

在线版不调用模型。刷新或重新体验会重置判断，需要保留结果请先导出。自有材料分析与编码树编辑请使用本地完整版。

## 核心功能

### 从研究问题建立编码框架

一次导入多份 TXT 访谈稿，选择材料范围、编码粒度和分析视角。并排对比三棵候选树，展开分支，修改名称、父子关系和顺序，也可以基于一棵树继续生成候选。

![三棵候选树并排对照，分别关注判断条件、核实过程和支持需求](media/comparison.png)

### 逐条回到原文复核

切换建议时，左侧高亮对应原文，下方定位编码路径。展开解释后，可以接受、拒绝或推迟判断。待定条目可集中回看，整体进度和每篇材料的进度分别显示。

![P03 的受访者用一张照片测试删除操作，研究者可核对完整引文和 AI 解释](media/review.png)

### 导出层级编码本

Excel 沿用树的层级，列出编码频次和涉及人数。只统计已接受的建议，未命中节点保留为 0。每份文稿按一位受访者计，同一人多次提到同一主题时，涉及人数只计一次。

## 工作流与技术实现

```text
研究问题 + 访谈稿 → 三棵候选树 → 研究者编辑、保存
                                    ↓
Excel 层级编码本 ← 逐条复核 ← AI 按篇编码
```

| 模块 | 实现 |
| --- | --- |
| 工作台 | React、TypeScript、Vite，使用 SVG 绘制编码树 |
| 模型接入 | Node.js 本地服务调用 DeepSeek，校验结构、节点编号和引文范围 |
| 引文定位 | 模型返回同一轮回答内的连续片段编号，应用从原稿截取引文 |
| 保存与导出 | IndexedDB 保存本地项目，ExcelJS 生成工作簿 |

## 本地运行

需要 Node.js 24。下载源码并解压，仓库已包含前端构建文件，直接启动即可。

1. 在项目根目录新建 `.env.local`，按 `.env.example` 填写 `DEEPSEEK_API_KEY=你的密钥`。仅实时生成需要密钥。
2. 在项目根目录运行 `node server.mjs`。Windows 也可双击「启动言脉.cmd」。
3. 打开 [本地工作台](http://127.0.0.1:5198/)，新建项目或打开示例。首次运行没有本地缓存，使用「自动」模式可能产生 API 费用。

每份 TXT 采用 UTF-8 编码，文件名作为受访者编号。建议每次发言另起一行。

```text
访谈员：你是怎么验证的？
受访者：我先挑了一张照片试试，确认备份能打开才继续。
```

### 开发与测试

使用 pnpm 11。两套前端共用画布、复核与导出组件。开发测试使用本地样例或模拟响应，浏览器测试需要安装 Microsoft Edge。

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm build:demo
pnpm test
pnpm e2e
pnpm test:demo
```

`dist/` 供本地服务使用，`docs/` 为可独立部署的静态演示。在线示例数据位于 `src/showcase/results.json`，只包含虚构材料对应的候选树和建议。

## 数据与使用边界

- **在线演示**只读取内置样例，不能上传自己的材料。复核判断仅保留在当前页面。
- **本地完整版**将项目保存在当前浏览器。实时生成会将研究信息、选定材料及调整要求发送给 DeepSeek，正式编码会逐篇发送全文、研究问题与编码路径。请先脱敏，只提交获准处理的材料。
- **本地缓存**位于 `.cache/deepseek/`。删除浏览器中的项目不会同时删除磁盘缓存。请勿分享缓存或密钥文件。
- 当前版本面向短篇中文访谈。模型可能漏掉上下文或过度推断，建议逐条核实，导出统计仅反映已接受的编码。

*YANMAI helps researchers compare AI-generated coding frameworks, check each suggested code against the interview transcript, and export a reviewed codebook.*

## 作者与许可

作者 [@songzeyu23](https://github.com/songzeyu23)　·　代码采用 [MIT License](LICENSE)　·　标识、演示视频和第三方素材见 [使用说明](NOTICE.md)
