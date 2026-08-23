# Voxel Soccer 1v1（体素足球对战）

一个基于 **Three.js + TypeScript + Vite + Rapier3D** 的浏览器足球小游戏，支持「人机对战」和「本地双人键盘对战」两种模式。顶视角、体素美术、带物理碰撞、蓄力踢球、加速冲刺、轨迹预测、计分排行榜等完整 Demo 功能。

> 开源目的：方便朋友/协作者直接克隆、部署到自己服务器或静态托管平台，本地双人开一把。

---

## 一、功能特性

- **两种模式**
  - 人机对战（单人 vs AI，AI 难度可选：简单 / 普通 / 困难）
  - 本地双人键盘对战（1v1，两名玩家同一键盘）
- **完整 Demo 流程**：开始界面 → 选择界面（模式 / 难度 / 阵营）→ 比赛 → 结算 → 记录榜（localStorage 本地保存）
- **操作手感**
  - 蓄力踢球：按住蓄力键，松开出球，力度由蓄力时长决定
  - 踢人（抢断）：靠近对手时踢击，把对手弹开
  - 加速冲刺：玩家1 按住 Shift 加速，能量耗尽会过热锁定，需冷却
  - 带球：沿移动方向自动把球控制在身前
  - 轨迹预测：可开关（T 键或 HUD 按钮），显示球的预估运行轨迹
- **物理与表现**：Rapier3D 刚体物理，围栏/门柱碰撞反弹，相机跟随 + 冲刺 FOV 拉扯，WebAudio 合成音效（踢球/进球/哨声/UI）

---

## 二、本地运行（开发模式）

### 环境要求
- **Node.js** 18+（推荐 20+）
- 一个现代浏览器（Chrome / Edge / Firefox）

### 步骤
```bash
# 1. 克隆仓库
git clone https://github.com/tza0907/voxel-soccer-1v1.git
cd voxel-soccer-1v1

#  〔或你自己的 fork 地址〕

# 2. 安装依赖
npm install

# 3. 启动开发服务器（自带热更新）
npm run dev
```
启动后终端会显示本地地址，通常是：
```
  ➜  Local:   http://localhost:5173/
```
在浏览器打开该地址即可游玩。`server.host` 已设为 `true`，同一局域网内其它设备也能通过你的内网 IP（如 `http://192.168.x.x:5173/`）访问。

> 修改源码后页面会自动刷新，无需重启。

---

## 三、构建生产版本（用于部署）

```bash
# 构建到 dist/ 目录
npm run build

# 本地预览构建产物（可选，默认也会起一个本地服务）
npm run preview
```
构建完成后，`dist/` 目录里就是可直接托管的前端静态文件。

---

## 四、部署到服务器 / 静态托管平台

这是一个**纯前端项目**（所有逻辑在浏览器运行，没有后端服务器），部署就是把 `dist/` 的内容托管到一个能返回静态文件的 Web 服务器。下面给出几种常见方案。

### 方案 A：GitHub Pages（免费，推荐）
1. 在仓库 **Settings → Pages**，Source 选择 `GitHub Actions`。
2. 在仓库新建文件 `.github/workflows/deploy.yml`，内容如下（复制即用）：

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

3. 推送后 GitHub Actions 会自动构建并发布。访问地址为：
   `https://<你的用户名>.github.io/voxel-soccer-1v1/`

> ⚠️ GitHub Pages 在子路径下访问时，Vite 默认的绝对资源路径（`/assets/...`）会 404。
> 请在本仓库的 `vite.config.ts` 里把 `base` 改为 `'./'`（相对路径）后再构建：
> ```ts
> export default defineConfig({
>   base: './',
>   server: { host: true, port: 5173 },
>   build: { target: 'es2020' },
> });
> ```
> 若部署到自定义域名根目录则无需改动。

### 方案 B：任意静态托管（Vercel / Netlify / Cloudflare Pages）
- **构建命令**：`npm run build`
- **输出目录**：`dist`
- 在平台「导入仓库」即可，平台会自动配置域名与 HTTPS。无需改 `base`。

### 方案 C：自己的服务器（Nginx 示例）
```bash
# 把 dist/ 上传到服务器，例如 /var/www/voxel-soccer
# Nginx 配置示例：
server {
    listen 80;
    server_name yourdomain.com;
    root /var/www/voxel-soccer;
    index index.html;
    location / {
        try_files $uri $uri/ /index.html;
    }
}
```
重启 Nginx 后访问域名即可。（部署到子路径时同样建议把 `base` 改成 `'./'`。）

---

## 五、操作说明

### 人机对战（单人）
| 操作 | 按键 |
|------|------|
| 移动 | `W` `A` `S` `D` |
| 朝向（瞄准） | 鼠标移动 |
| 蓄力踢球 / 踢人 | `空格`（按住蓄力，松开出球） |
| 加速冲刺 | `Shift`（左/右 Shift 均可，消耗能量） |
| 轨迹开关 | `T` 键 或 HUD 右上角按钮 |
| 难度切换 | HUD 左上角按钮（简单/普通/困难） |
| 重开本回合 | `R` |
| 暂停 | `Esc` 或 HUD 按钮 |

### 本地双人键盘对战（1v1）
| 操作 | 玩家1（蓝队·左） | 玩家2（红队·右） |
|------|------------------|------------------|
| 移动 | `W` `A` `S` `D` | `↑` `←` `↓` `→` 方向键 |
| 蓄力踢球 / 踢人 | `空格` | `1`（主键盘数字键） |
| 加速冲刺 | `Shift`（有加速） | **无**（按需求未设加速键） |
| 朝向 | 按移动方向自动转向 | 按移动方向自动转向 |

> 双人模式下鼠标不参与操作；两名玩家共用一个键盘，请避免按键抢占（如同时按太多键某些键盘会限制）。

---

## 六、项目结构

```
.
├── index.html          # 入口 HTML（含各屏幕 DOM 与样式）
├── vite.config.ts
├── tsconfig.json
├── package.json
├── src/
│   ├── main.ts         # 启动入口（RAPIER 初始化 → Game → UI）
│   ├── Game.ts         # 核心：物理、球员/球逻辑、比赛流程、计分
│   ├── constants.ts    # 所有可调参数（场地/球员/球/难度/相机）
│   ├── Input.ts        # 键盘/鼠标输入
│   ├── HUD.ts          # 比赛内 HUD（比分/能量/倒计时/提示）
│   ├── UI.ts           # 屏幕管理（标题/选择/结算/暂停）+ 记录榜
│   ├── Sfx.ts          # WebAudio 合成音效
│   ├── CameraRig.ts    # 相机跟随与冲刺 FOV 效果
│   ├── Field.ts        # 场地、围栏、门柱、地面构建
│   └── Voxel.ts        # 体素角色/物体建模辅助
└── dist/               # 构建产物（部署用，已 gitignore）
```

---

## 七、常见问题

- **打开页面全黑**：通常是构建/初始化问题。开发模式请确认 `npm run dev` 成功且浏览器控制台无报错；生产模式确认 `dist/index.html` 与 `dist/assets/*` 一同上传。本项目已在 `main.ts` 中确保 `await RAPIER.init()` 后再创建场景。
- **进球计分错位**：已修复为「按进球门判定」（进 +X 门=蓝队，进 -X 门=红队），与所选阵营无关。
- **两人都加速不了**：已修复为每名球员独立能量状态；玩家2 按需求无加速键。
- **音效没声音**：浏览器策略要求首次交互后才允许音频，进入比赛或点击任意按钮即可激活。
- **本地双人按键冲突**：部分廉价键盘有「按键冲突 / N-key rollover」限制，同时按太多键会丢键，建议使用机械键盘或分开设备。
- **GitHub Pages 资源 404**：见上方「方案 A」关于 `base: './'` 的说明。

---

## 八、后续可扩展方向（TODO）

- 联机 1v1 同步（WebSocket / WebRTC，输入指令预测回放）
- 体素资产升级（导入 `.vox` 模型）
- 半场 / 换人 / 比赛时长等更完整赛制
- 音效与表现进一步打磨

---

## 技术栈

- Three.js（渲染）
- Rapier3D（物理，`@dimforge/rapier3d-compat`）
- TypeScript + Vite（构建）
- WebAudio（音效合成）

## License

MIT（可自由用于学习与二次开发）。
