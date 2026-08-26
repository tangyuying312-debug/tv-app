# 🎬 随机电视剧挑选器（共享版）

一个支持**多端数据同步**的随机剧集挑选器。后台添加/修改剧集后，所有访问者（同局域网或公网）的前台网页都会看到最新数据。

## 文件说明

| 文件 | 作用 |
|---|---|
| `start.bat` | 双击启动本地共享服务（必开） |
| `go_public.bat` | 双击开启公网隧道（可选，见下） |
| `server.js` | Node 共享后端（纯内置模块，无需装依赖） |
| `tv.html` | 前台 + 后台页面（已改造为接口读写 + 15 秒自动同步） |
| `db.json` | 片库数据（所有端共享的唯一数据源，当前含 74 部） |
| `cloudflared.exe` | 公网隧道工具（Cloudflare 官方，免账号） |

## 一、本机 / 局域网使用

1. 双击 `start.bat`，看到 "服务已启动" 即可。
2. 本机访问：`http://localhost:3000`
3. 同一 WiFi 下其他设备访问：`http://<电脑IP>:3000`
   （IP 可在命令行 `ipconfig` 查看，形如 192.168.x.x）

## 二、公网访问（临时网址，免账号）

1. 确保 `start.bat` 的服务在运行。
2. 双击 `go_public.bat`，窗口会显示一行
   `https://xxxx.trycloudflare.com` 网址。
3. 把该网址发给任何人即可公网访问。
   ⚠️ 该网址**每次启动都会变**，且关闭窗口即失效（临时方案）。

## 三、公网访问（固定网址，推荐正式使用）

临时隧道每次重启会换网址，若要长期固定公网地址，二选一：

**方案 A：Cloudflare 命名隧道（有自己域名时）**
1. 注册 Cloudflare 账号（免费），把域名接入 Cloudflare DNS。
2. `cloudflared.exe tunnel login` 授权 → `tunnel create tv-app`
3. 配置固定 hostname（如 `tv.你的域名.com`）指向本机 3000 端口。
4. 之后启动时指定 `--name tv-app`，网址永久不变。
   详见 https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/

**方案 B：部署到免费云托管（不需要一直开着电脑）**
把本目录上传到免费 Node 托管平台（如 Render / Railway / Fly.io），
`npm start`（即 `node server.js`）即可获得固定公网网址。

## 四、数据持久化（接数据库，推荐）

免费托管平台的磁盘是临时的，重启后 `db.json` 里新加的数据会丢。
`server.js` 已内置数据库适配：**设置了 `DATABASE_URL` 环境变量就用数据库（持久化），没设置就自动退回本地 `db.json`**。

以 **Supabase**（免费 Postgres，500MB）为例：

1. 注册 https://supabase.com → 新建项目（地区选 Singapore/日本等靠近国内的，密码自己记好）。
2. 项目建好后，左侧 **Project Settings → Database → Connection string**，复制 **URI** 连接串
   （形如 `postgresql://postgres.xxxx:密码@aws-0-xxx.pooler.supabase.com:6543/postgres`）。
3. 到 Render 的服务页面 → **Environment**（环境变量）→ 新增：
   - **Key**: `DATABASE_URL`
   - **Value**: 粘贴第 2 步的 URI
   - 点 Save Changes，Render 会自动重新部署。
4. 部署完成后数据即写入数据库，**重启/休眠都不会丢**。
5. 首次连接数据库时，服务会自动把现有片库（74 部）同步进数据库。

> 说明：`server.js` 依赖 `pg`，已在 `package.json` 声明，Render 部署时会自动安装。
> 若不用数据库，不设 `DATABASE_URL` 即可，功能与之前完全一致。

## 后台使用

前台右上角点「进入后台」，密码 `123456`。
可新增/编辑/删除剧集、批量粘贴 JSON 导入、导出备份。
右上角状态显示「● 已连接共享服务端」表示同步模式生效。
