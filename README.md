# javasever · AuroraCraft Minecraft 26.3 服务器

基于 **Paper 26.3 (build 249)** 的 Minecraft Java 服务器，含 26 个插件、natnps 国内节点公网隧道、以及 Liquid Glass 风格单页官网。

## 连接信息

| 项目 | 值 |
|---|---|
| 服务器版本 | Paper 26.3（Java 25） |
| 游戏模式 | 离线登录（`online-mode=false`） |
| 公网地址（IP 直连，推荐） | `106.55.28.45:43307` |
| 公网地址（域名） | `ecade08d38.zj2.natnps.cn:43307` |
| 本地端口 | `25565` |

## 目录结构

- `paper-26.3-249.jar` — Paper 核心
- `plugins/` — 26 个插件；`plugins-manifest.csv` 记录版本、来源与兼容性
- `start.sh` — 启动 Paper 服务端
- `natnps/linux_amd64_client/npc` — natnps 客户端（NPS v0.26.19）
- `natnps-daemon.sh` — 隧道保活与断线自动重连
- `wake.sh` — 幂等唤醒脚本（拉起服务端 + 隧道），供网页「唤醒沙箱」调用
- `website/` — 官网源码（`app.py` / `index.html` / `script.js` / `plugins-data.js`）
- `TUNNEL_README.md` — 内网穿透方案演进记录（bore → pinggy → natnps）
- `server.properties` / `bukkit.yml` / `spigot.yml` / `eula.txt` — 服务端配置
- `server-icon.png` — 服务器头像
- `PAPER_README.md` — Paper 官方原版说明

## 快速启动

```bash
# 1. 需要 Java 25（如 /opt/java/jdk25/bin/java）
./start.sh

# 2. 启动公网隧道（natnps 国内节点 zj2，固定地址）
nohup bash natnps-daemon.sh > logs/natnps-daemon-nohup.log 2>&1 &

# 3. 启动官网（默认 3000 端口）
cd website && python3 app.py 3000
```

或直接执行 `./wake.sh` 一键补齐服务端与隧道。

## 说明

- 运行时生成物（`cache/`、`libraries/`、`versions/`、`world/`、日志等）已在 `.gitignore` 中排除，首次启动时 Paper 会自动重建。
- 端口 `43307` 对应 natnps 控制台配置的 TCP 隧道（公网 43307 → 内网 `127.0.0.1:25565`），只要不删除重建隧道，地址固定不变。
