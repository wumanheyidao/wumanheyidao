# wumanheyidao · 现代科技暗夜风 GitHub 主页生成器

这是一套**零依赖（无需 `npm install`）**的 GitHub 个人主页自动渲染工程，已为你内置：

- **4 套自适应视图**：桌面深色（`dark`）、桌面浅色（`light`）、手机深色（`narrow-dark`）、手机浅色（`narrow-light`）
- **实时数据拉取**：自动从 GitHub 同步仓库 Star、语言、更新时间、最新在改项目、年度贡献热力图与连续打卡天数
- **默认高颜值矢量占位图**：照片墙自带 4 张现代科技风矢量插画，放入真实照片后自动替换嵌入
- **每 6 小时自动刷新**：通过 GitHub Actions 自动重绘并把 `README.md` 指向最新 commit，彻底避开 CDN 缓存

---

## 1. 本地预览效果

直接双击打开根目录的 **`preview.html`**，顶部按钮可一键切换：
- 桌面 · 深色 / 浅色
- 手机（400px 窄屏）· 深色 / 浅色

---

## 2. 自定义内容（只需改 `data/config.json`）

| 配置项 | 作用 |
| --- | --- |
| `name` / `taglineZh` / `taglineEn` | 顶部名片昵称与中英文简介 |
| `showHeader` / `showFooter` | 开关顶部名片或底部落款（`true` / `false`） |
| `works` | 精选项目卡片（填入 `owner/repo` 即可自动拉取 Star、语言和更新时间） |
| `photos` | 照片墙 4 个格子的标题、角标与文件名 |
| `footer` | 底部座右铭与说明文案 |

### 替换照片墙图片

把你的图片（`.jpg` / `.png` / `.webp`，建议单张 `< 800 KB`）放进 `data/photos/`，命名为 `01.jpg`–`04.jpg`（若用 `.png` 或 `.webp`，同步改 `data/config.json` 里的 `"file"` 字段）。

改完后本地重新生成：

```powershell
# 拉取最新 GitHub 数据（Windows 代理环境下若报证书错误可加 --use-system-ca）
node --use-system-ca scripts/fetch.mjs

# 重新渲染 SVG 和 README.md
npm run render
```

---

## 3. 发布到你的 GitHub 主页（只需做一次）

1. 登录 GitHub，新建一个与用户名**完全同名**的**公开仓库**：
   - Repository name: **`wumanheyidao`**（最终地址：`https://github.com/wumanheyidao/wumanheyidao`）
   - 不要勾选 `Add a README file` / `.gitignore` / License（保持空仓库）。

2. 在本目录打开 PowerShell，初始化并推送：

```powershell
cd "C:\Users\20470\.gemini\antigravity\scratch\wumanheyidao"
git init -b main
git add .
git commit -m "feat: initial modern tech night profile"
git remote add origin https://github.com/wumanheyidao/wumanheyidao.git
git push -u origin main
```

3. **开启 Actions 写入权限**（否则定时刷新无法自动提交）：
   - 进入仓库 **`Settings › Actions › General › Workflow permissions`**
   - 选中 **`Read and write permissions`** → 点击 **Save**

4. 手动触发一次验证：
   - 打开仓库 **`Actions › Refresh profile › Run workflow`**
   - 跑完后回到 `https://github.com/wumanheyidao` 就能看到你的定制主页，并且之后每 6 小时自动刷新！

> 提示：如果后续新增了精选项目，记得同步把 `preview.html` 里的 `groups` 数组也加上对应项目名（不影响 GitHub 上的 `README.md`，因为 `README.md` 是自动生成的）。
