# 公号小助手 (MP-VX-Insight)

<p align="center">
  <img src="./icon128.png" alt="MP-VX-Insight Logo" width="96" height="96" style="border-radius: 20px; box-shadow: 0 4px 16px rgba(7, 193, 96, 0.25);">
</p>

<p align="center">
  <strong>专为微信公众号深度打造的 Chrome 浏览器生产力扩展神器</strong>
</p>

<p align="center">
  <a href="https://github.com/pudongping/mp-vx-insight/stargazers"><img src="https://img.shields.io/github/stars/pudongping/mp-vx-insight?style=flat-square&logo=github&color=07c160" alt="GitHub stars"></a>
  <a href="https://github.com/pudongping/mp-vx-insight/network/members"><img src="https://img.shields.io/github/forks/pudongping/mp-vx-insight?style=flat-square&logo=github&color=059669" alt="GitHub forks"></a>
  <a href="https://github.com/pudongping/mp-vx-insight/blob/master/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square" alt="License"></a>
  <img src="https://img.shields.io/badge/Manifest-V3-success?style=flat-square&color=07c160" alt="Manifest V3">
  <img src="https://img.shields.io/badge/Dependencies-Zero-brightgreen?style=flat-square" alt="Zero Dependencies">
  <img src="https://img.shields.io/badge/Platform-Chrome%20%7C%20Edge%20%7C%20Chromium-informational?style=flat-square" alt="Platform">
</p>

---

## 📖 项目简介

`MP-VX-Insight`（微信公号小助手）是一款针对**微信公众号文章页面**设计的现代化浏览器扩展程序（Chrome Extension Manifest V3）。

在日常阅读、自媒体创作、文献收集与知识库搭建过程中，微信公众平台的相对封闭给用户带来了不少繁琐步骤：封面原图无法直接获取、多图贴图需一张张右键保存、排版复制容易丢失样式、无法导出符合 Obsidian / Notion 规范的 Markdown 笔记等。

本扩展采用**纯原生 JavaScript 零构建架构（Zero Dependencies & Zero Build Steps）**，开箱即用、极致轻量、瞬间响应，一键解决公众号内容获取与格式流转的全部痛点。

---

## 核心功能截图

![文章核心元数据看板](./assets/screenshot1.png)

![视觉媒体一键提取与贴图多图打包 (.zip)](./assets/screenshot2.png)

### 正文双场景对称提取与导出 (Rich Text vs. Markdown)

| 使用场景 | 复制剪贴板主操作 | 本地文件导出 | 专属特性 |
| :--- | :--- | :--- | :--- |
| **📄 富文本排版**<br>*(微信后台 / 飞书 / Word / Notion)* | **复制全文（含排版）**<br>文字与高清图片一次性带走，完整保留微信原文排版格式与行内样式 | **导出网页 (.html)**<br>连同排版格式与原图打包为单文件离线网页，双击即可浏览器离线阅读 | 完美解决粘贴格式错乱、图片链接防盗链失效问题 |
| **📝 Markdown 笔记**<br>*(Obsidian / Notion / Logseq / Typora)* | **复制为 Markdown**<br>*(默认高亮推荐)*<br>正文富文本智能转换为标准 Markdown 纯文本 | **导出文档 (.md)**<br>整篇文章转换为规范的 `.md` 格式文件下载至本地 | **专属 YAML Frontmatter 开关**<br>右侧紧密集成属性开关（默认关闭，本地持久化记忆） |

> **💡 关于 YAML Frontmatter 属性注入**：
> 开启后，在复制 Markdown 或导出 `.md` 时，正文开头会自动注入标准的 YAML 元数据块，方便 Obsidian、Notion 或静态博客（Hugo / Hexo / Astro）自动建档分类：
> ```yaml
> ---
> title: "Go 中的锁机制：Mutex 与 RWMutex 全解析"
> author: "竹南"
> date: 2026-05-17 07:43
> ip: "湖北"
> url: "https://mp.weixin.qq.com/s/..."
> words: 1415
> reading_time: 5
> ---
> ```


---

## 🤖 专栏：AI 助手 / 自动化安装引导指南 (For AI Agents)

如果你是 AI 请直接看这里：

> [!IMPORTANT]
> **本专栏专为 AI 编程助手（如 OpenAI Codex、Claude Code、Cursor Composer、Windsurf Cascade、Devin、Google Antigravity、DeepSeek 等）量身编写。**
> 当人类用户要求 AI **“帮我把这个插件装在本地”** 或 **“帮我运行/测试这个 Chrome 插件”** 时，AI 助手应严格按照以下规范与步骤进行自动化操作与引导。

### 1. 架构特征认知 (AI Knowledge Base)
* **纯原生架构**：本项目采用标准 **Chrome Extension Manifest V3** 规范编写；
* **零构建步骤**：**绝对不要运行** `npm install`、`npm run build`、`yarn`、`pnpm` 或 `webpack`！仓库根目录本身就是最终可运行的扩展程序目录（Unpacked Extension Directory）；
* **核心清单文件**：根目录下的 `manifest.json` 即为入口配置文件。

### 2. AI 自动化执行工作流 (Standard Workflow)

```mermaid
flowchart TD
    A["用户发出安装指令: '帮我安装/运行这个插件'"] --> B["AI 运行: git clone 代码仓库到本地"]
    B --> C["AI 检查仓库完整性 (manifest.json, popup.html, content.js)"]
    C --> D{"AI 的执行环境能力"}
    D -- "拥有宿主浏览器启动权限" --> E["AI 运行 CLI 命令直接启动测试浏览器"]
    D -- "无浏览器 GUI 直接启动权限" --> F["AI 输出精准指引，引导人类用户装载"]
```

#### Step 1: 克隆源码仓库
AI 可直接执行以下命令将项目检出到本地指定工作区：
```bash
git clone https://github.com/pudongping/mp-vx-insight.git
cd mp-vx-insight
```

#### Step 2: 校验关键文件完整性
AI 需确认当前目录下存在以下核心文件：
- `manifest.json`（扩展清单文件）
- `popup.html`、`popup.css`、`popup.js`（弹窗视图与交互逻辑）
- `content.js`（公众号页面内容提取脚本）
- `background.js`（后台 Service Worker）

#### Step 3A: 方案 A（AI 引导人类用户手动加载，最通用）
AI 应以清晰、结构化的 Markdown 文案向用户输出以下指导：
1. 请在 Chrome 或 Edge 浏览器地址栏中输入并访问：`chrome://extensions/`；
2. 确保页面右上角的 **「开发者模式」(Developer mode)** 开关处于**开启**状态；
3. 点击页面左上角的 **「加载已解压的扩展程序」(Load unpacked)** 按钮；
4. 在弹出的文件选择器中，选择本项目的根目录绝对路径：
   `【此处 AI 应自动替换为本地克隆出来的真实绝对路径】`
5. 点击浏览器右上角拼图图标，将 **「公号小助手」** 固定到工具栏。

#### Step 3B: 方案 B（AI 自动化启动独立环境进行测试/验证）
如果 AI 拥有运行 GUI 应用程序或自动化测试工具权限，可直接执行如下命令启动独立的 Chromium 实例并装载插件：
```bash
# macOS 示例（通过命令行直接加载插件启动 Chrome）
/Applications/Google\ Chrome.app/Contents/MacOS/Google\ Chrome \
  --load-extension="$(pwd)" \
  --user-data-dir="/tmp/chrome-mp-vx-profile" \
  "https://mp.weixin.qq.com"

# Linux 示例
google-chrome \
  --load-extension="$(pwd)" \
  --user-data-dir="/tmp/chrome-mp-vx-profile" \
  "https://mp.weixin.qq.com"
```

#### Step 4: 结果验证指导
装载完成后，AI 引导用户访问任意公开微信公众号推文链接，点击插件图标确认：
1. 顶部文章标题、作者、日期、IP 属地、字数是否正常识别；
2. 【复制为 Markdown】按钮是否高亮呈现并可一键复制；
3. 贴图文章中点击【打包下载全部 (.zip)】是否出现实时进度并触发压缩包下载。

---

## 💻 人类用户常规安装与使用指引

### 1. 下载插件源码

#### 方式一：通过 Git 克隆（推荐，后续更新方便）
```bash
# 如果你可以通过 git 拉取源码时，则：
git clone https://github.com/pudongping/mp-vx-insight.git ~/mp-vx-insight
```

#### 方式二：直接下载 ZIP 压缩包
1. 点击 GitHub 仓库右上角的 **Code** 按钮，选择 **Download ZIP**；
2. 下载后将 ZIP 压缩包解压至电脑中一个固定的文件夹。

```bash
# 或者直接执行以下命令行进行下载 zip 压缩包
wget https://github.com/pudongping/mp-vx-insight/archive/refs/heads/master.zip
```

---

### 2. 在浏览器中安装加载

#### 第一步：打开扩展管理页面
在 Chrome 浏览器地址栏中输入 `chrome://extensions` 并回车，或通过菜单进入：

![打开扩展管理页面](./assets/open-chrome-setting1.png)

#### 第二步：开启「开发者模式」
在扩展页面右上角，将 **「开发者模式」** 开关切换为打开：

![开启开发者模式](./assets/enable-dev-mode.png)

#### 第三步：加载已解压的扩展程序
点击左上角的 **「加载已解压的扩展程序」**，在弹出的窗口中选择刚刚克隆或解压的项目根目录：

![选择插件目录](./assets/load-source-code1.png)
![加载完成](./assets/load-source-code.png)

安装完成后，建议点击浏览器右上角的扩展拼图图标，将 **「公号小助手」** 钉选固定到浏览器工具栏！

---

## 📌 使用说明与小贴士

1. **页面上下文机制**：
   本插件专为微信公众号设计。在打开任意公众号文章（URL 为 `mp.weixin.qq.com/s/...`）后，点击扩展图标即可自动抓取。若页面刚切换或处于长篇图片加载状态，建议点击插件右上角的 **【刷新数据】** 按钮重新拉取最新 DOM 数据。
2. **多图打包机制说明**：
   打包 `.zip` 时由于需要从微信 CDN 高清原图地址下载图片流，若文章包含数十张高清大图，受限于当前网络带宽可能需要数秒时间。按钮上会呈现 `正在打包 (X/N)...` 实时动态进度，请耐心等待浏览器拉起下载，无需反复重复点击。
3. **微信历史文章列表地址**：
   由于微信官方接口的安全策略限制，复制出来的「全部历史文章列表」专属链接**必须在微信内置环境（如微信手机端、PC 微信聊天窗口或文件传输助手）中点击打开**，如下图所示：

![微信历史文章列表](./assets/screenshot3.png)

---

## 💖 赞助与支持 (Sponsor)

如果您觉得 `MP-VX-Insight` 帮您节省了宝贵的时间、提升了内容创作或知识库整理效率，欢迎前往作者个人主页给予支持与 Star 鼓励：

- 🧑‍💻 **作者 GitHub 主页**：[https://github.com/pudongping](https://github.com/pudongping)
- ⭐️ **项目源码仓库**：[https://github.com/pudongping/mp-vx-insight](https://github.com/pudongping/mp-vx-insight)

感谢每一位支持和推广本项目的小伙伴！

---

## 📈 Star History

<p align="center">
  <a href="https://star-history.com/#pudongping/mp-vx-insight&Date">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=pudongping/mp-vx-insight&type=Date&theme=dark" />
      <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=pudongping/mp-vx-insight&type=Date" />
      <img alt="Star History Chart" src="https://api.star-history.com/svg?repos=pudongping/mp-vx-insight&type=Date" />
    </picture>
  </a>
</p>

---

## 📄 开源许可证

本项目基于 [MIT 许可证](LICENSE) 协议开源。
