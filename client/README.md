# 宁大课程攻略 · 跨平台阅读客户端（NBU Icicles Reader）

基于 **Tauri v2 + React + Vite** 构建的极简学术纸感跨平台客户端，通过系统 WebView 原生兼容 **Windows / macOS / Android**，内置完整离线快照并支持直接同步原仓库 [`NBUComputerRepairClub/nbu-icicles`](https://github.com/NBUComputerRepairClub/nbu-icicles) 最新内容。

## 核心特性

- **极简学术纸感阅读**：默认「宣纸护眼」主题，支持切换「素白明亮」「墨夜深色」、思源宋体/无衬线字体、字号/行距/版心宽度调节及专注阅读模式。
- **结构化课程检索**：自动解析 `docs/课程/*.md` 的 YAML front matter 与 `config/course-majors.json`，支持按学院、专业、学期、分类与必修/选修多维筛选。
- **完整兼容原站 Markdown 扩展**：支持教师分栏标签页（`=== "教师"`）、提示与折叠块（`!!!` / `???`）、KaTeX 数学公式、代码高亮与一键复制、表格横向滚动、图片灯箱与附件下载。
- **离线可用 + 在线同步**：构建时自动从仓库生成离线快照；运行时可通过 jsDelivr CDN（国内推荐）、GitHub 官方源或自定义镜像直接拉取原仓库最新文档并缓存至本地 IndexedDB。
- **本地学习工具**：支持全站 `Cmd/Ctrl + K` 即时检索、本地收藏夹与最近阅读记录。

## 本地开发与构建

```bash
cd client
npm install

# 1. 仅在浏览器中预览（自动执行 snapshot 生成离线快照）
npm run dev

# 2. 运行前端单元测试与生产构建
npm test
npm run build

# 3. 桌面端（Windows / macOS / Linux）本地打包
npm run tauri -- build

# 4. Android 本地打包（需已配置 Android SDK / NDK 与 Rust Android targets）
npm run tauri -- android init
npm run tauri -- android build --apk
```

## 自动多端打包（GitHub Actions）

仓库已包含 [`.github/workflows/client-release.yml`](../.github/workflows/client-release.yml)：
- 在 GitHub 仓库的 **Actions → Build & Release Client** 中可随时手动触发（`workflow_dispatch`）；
- 或推送 `client-v*` 标签（如 `git tag client-v0.1.0 && git push origin client-v0.1.0`），将自动构建 Windows（`.exe`/`.msi`）、macOS（`.dmg`）与 Android（`.apk`）安装包并上传至 Artifacts / Release。
