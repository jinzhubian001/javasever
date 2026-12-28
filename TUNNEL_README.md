# 公网访问说明（2026-12-06 更新）

## 当前状态
- MC 服务：`online-mode=false`，端口 25565，Paper 26.3（build 249），Java 25。
- 公网隧道：pinggy TCP 隧道（走 **443 端口**），由 `tunnel-daemon.py` 守护。
- 公网地址：**动态分配**，以网页状态面板为准。网页**优先显示 IP 直连地址**。
  - IP 直连：`logs/tunnel-ip.txt`（如 `210.16.121.207:33007`）— 手机填这个
  - 域名：`logs/tunnel-address.txt`（如 `xxx.run.pinggy-free.link:33007`）
- 网站：`https://abcca9d717e2b411e.app.workbuddy.host/?sharecode=BITAXGTANM`

## 为什么"无法解析域名"（2026-12-06 新增根因）
- 手机（国内运营商 DNS）**解析不了 pinggy 的 `*.run.pinggy-free.link` 域名**，
  报"无法解析域名"。验证：沙箱内所有公共 DNS（阿里/腾讯/114/Google）都能解析，
  但手机端失败——属国内 DNS 对该域名的解析问题。
- **解法：改用 IP 直连**。已验证 `IP:端口` 用真实 MC 协议握手成功。
  `tunnel-daemon.py` 在写域名地址的同时，把域名解析成 IP 写入 `logs/tunnel-ip.txt`；
  `/api/status` 返回 `ipAddress` 字段；网页优先显示 IP 直连地址。
- 注意：pinggy 节点 IP 随每次重连变化，IP 也要从网页实时获取（与之前换域名同样频率）。

## 为什么"老是连接超时"（根因）
1. 沙箱出站网络策略收紧：**只放行 80/443 等 Web 端口**，其余端口（含 bore 的 7835 控制端口）全部超时。
   - 证据：`/dev/tcp/1.1.1.1/7835` 等全部超时，但 `curl https://example.com` 正常。
   - 结论：原 `bore.pub:48931` 方案**已失效**，重启无效。
2. 已切换为走 443 的 pinggy TCP 隧道：`ssh -p 443 -R0:localhost:25565 tcp@free.pinggy.io`。

## pinggy 免费版的两个限制（必须知道）
1. **地址随机**：每次重连地址都会变（`xxx.pinggy-free.link:端口`），不是固定的 `bore.pub:48931`。
   - 加入前请到网页状态面板复制**当前最新地址**。
2. **60 分钟过期**：免费隧道约 60 分钟后过期，`tunnel-daemon.py` 会在 55 分钟时主动重连并刷新地址；过期瞬间在线玩家会掉线。
3. **建连限流**：短时间内频繁创建隧道会触发限流，表现为"地址分配了但连不通"。守护进程已保证同一时刻只有 1 条隧道，不要手动反复重启。

## 架构（自动化的部分）
- `wake.sh`：幂等唤醒，缺 Paper 就启动，缺隧道就拉起 `tunnel-daemon.py`。
- `tunnel-daemon.py`：维持单条 ssh 隧道、抓 `tcp://` 地址写入 `logs/tunnel-address.txt`、断开/过期自动重连、清理残留隧道进程。
- `website/app.py`：`/api/status` 实时读取地址文件；启动时 `auto_wake_on_boot` 自动补齐服务；网页"唤醒"按钮触发 `/api/wake`。
- 网页：地址与状态从 `/api/status` 动态渲染，不再写死。

## 想要稳定固定地址 / 7×24 在线
免费方案已全部验证完毕，均无法同时满足「固定地址 + 普通 MC 客户端直连 + 穿透本沙箱」：
- bore（7835 端口被封）❌
- playit.gg（5525 端口被封、无 IPv6，已授权但用不上）❌
- trycloudflare（仅 HTTP，MC 连不了）❌
- zrok（免费版不给公开 TCP 端口，玩家需装客户端）❌
- pinggy 免费（地址随机 + 60 分钟过期 + 国内 DNS 可能解析不了）⚠️ 当前方案

根治方案（任选其一，需要用户提供资源）：
1. **有公网 IP 的云主机**（腾讯云轻量 / 阿里云 ECS 等）：把这套 Paper 服务整体迁上去，`online-mode` 可改回正版验证，用 systemd 常驻，地址永久固定。最稳。
2. **pinggy Pro（$3/月，约 ¥22）**：`pro.pinggy.io` + token + dashboard 预留固定 TCP 端口，地址永久固定。已验证 `api-v2.zrok.io`/`pro.pinggy.io` 的 443 在沙箱可达。最省事。
3. **付费隧道 + 自有域名**：ngrok 付费 / Cloudflare Tunnel（named tunnel）。

## 手动操作
- 查看状态：`curl "https://abcca9d717e2b411e.app.workbuddy.host/api/status?sharecode=BITAXGTANM"`
- 看当前地址：`cat logs/tunnel-address.txt`
- 看隧道日志：`tail -f logs/tunnel-daemon.log`
- 强制重建隧道：`python3 tunnel-daemon.py --force`（注意会触发限流，非必要不要执行）
- 唤醒：`curl -X POST ".../api/wake?sharecode=BITAXGTANM"`

---

## 2026-12-16 最终方案：natnps（国内节点，当前在用）

经过多轮验证，bore / pinggy / playit / zrok / cloudflared 均因沙箱端口限制、境外节点国内超时或协议不匹配而不可靠。最终采用用户自行注册的 **natnps 云穿透（NPS 二次开发）**：

- **节点**：`zj2.natnps.cn:8024`（浙江，腾讯云 106.55.28.45，国内直连低延迟）
- **vkey**：`ecade08d38`
- **公网地址**：`ecade08d38.zj2.natnps.cn:43307`（域名）/ `106.55.28.45:43307`（IP 直连）
- **客户端**：`natnps/linux_amd64_client/npc`（v0.26.19）
- **守护**：`natnps-daemon.sh`（保活 + 断线自动重连），由 wake.sh / 服务自启动拉起
- **验证**：mcstatus.io 与 mcsrvstat 第三方探测均 online，返回 AuroraCraft 26.3

固定端口 43307 是控制台里配置的 TCP 隧道（公网 43307 → 内网 127.0.0.1:25565），只要不删除隧道，地址不变。若地址变更，只需改 `logs/tunnel-address.txt` 与 `logs/tunnel-ip.txt` 两个文件，网页自动读取。

旧 pinggy 相关文件（tunnel-daemon.py / start-tunnel.sh / tunnel-keeper.sh / tunnel.exp）已停用，保留仅作历史记录。
