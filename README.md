# Codex World　海边小屋

一个在本机运行的中文桌面伙伴。坐在窗边和阿序聊天，陪橘白猫豆包晒太阳，在小岛上慢慢收集两个人的故事。可以单独打开，也可以作为 Codex 插件使用。

![海边小屋与阿序](plugins/codex-world/public/azure-day.png)

## 初次见面

- 点头像，选择白发蓝角的海龙或戴圆眼镜的书生。两个外观共用一份人物设定和记忆。名字、性格、说话习惯和对你的称呼可以随时改。
- 点画面上的眼睛查看互动点。可以浇水、摸猫、听海浪、折纸船、拍一张房间照片。书房会按电脑时间切换白天、夕照和星夜。
- 去 **小岛** 选一处地方，再点 **一起去**。风车坡、白塔岬、月牙潮池、南风港、松间泉各有四页故事，每处每天收一页。
- 聊天会在本机保存。想长期记住的事可以手动记下，也可以确认聊天中提出的建议。可以搜索、修改、置顶或删除。
- **手记** 会整理过去有活动的日子。可自行撰写，也能请阿序根据某一天的聊天与足迹写一版草稿。采纳并保存才会写入。
- **相册** 可收藏房间场景和导入的照片。**联络** 支持本机联系人，可选接入已有的 DSH Bridge。

| 绿衫书生 | 岛屿地图 |
| --- | --- |
| ![绿衫书生](plugins/codex-world/public/dusk.png) | ![岛屿地图](plugins/codex-world/public/islet.png) |

## 在 Codex 右侧打开

用 Codex 打开本仓库根目录，在这个项目里说「在右侧打开小屋」，或使用 `$island-panel`。右侧出现小屋后点 **进屋**。若提示排队，切回提出请求的对话，展开右侧面板。页面确认按钮已显示后才会提示可以点击。

入口只能用一次，约十五分钟内有效。过期后可以重新打开，已进屋的会话不受这个时限影响。加载入口不会读取聊天。项目还提供「回家」环境操作，能否在菜单中找到取决于桌面版本和项目视图。

## 运行

推荐 Windows x64、Node.js 24 或更新版本。无需安装 npm 依赖。文字对话需要已经登录、支持 `codex exec` 和结构化输出的 Codex。没有模型连接时，手写、回看、房间互动与散步仍可使用。

```powershell
git clone https://github.com/zhangshengzhi125-web/CodexWorld.git
Set-Location .\CodexWorld
node .\plugins\codex-world\server.mjs --open
```

程序只监听本机，默认端口 43873。它会在可用时打开独立的 Edge 窗口。请使用启动入口获取临时门票。Windows 用户也可以用系统 .NET Framework 编译桌面入口，并创建快捷方式。

```powershell
.\tools\build.ps1
.\tools\shortcut.ps1
.\CodexWorld.exe
```

### 可选的 Codex 插件

在安装了兼容的 Codex 桌面或命令行工具的 Windows 电脑上运行下面的命令。注册后请保留这个项目目录。

```powershell
.\tools\enable.ps1
node .\tools\verify-codex.mjs
```

然后在新对话中说「打开海边小屋」或「阿序，回家，接着上次的话题聊」。后者会把人物和允许回忆的相关资料带入当前 Codex 对话。普通工作对话不会自动写回小屋。只有明确要求传递摘要时，插件才会写入一张接续明信片。

## 数据与隐私

| 选项 | 用途 |
| --- | --- |
| `CODEX_WORLD_HOME` | Windows 默认 `%LOCALAPPDATA%\CodexWorld\home`，其他系统默认 `~/.codex-world`。自定义时使用绝对路径。 |
| `CODEX_WORLD_PORT` | 设为当前用户可用的本机端口。 |
| `CODEX_WORLD_BRIDGE` | 可选，指向兼容的 `DshBridge.exe`。不需要联络其他会话时可省略。 |

- 本地数据库为 `world.sqlite3`，没有另加密。照片可能含元数据。请保护账户、照片、备份和导出文件。不要输入密码或令牌。
- 私聊、模型手记和主动来信通过 Codex 处理，相关文字会交给模型服务并可能消耗账号额度。日常聊天可在设置中暂停记忆召回。相册图片、联络簿和桥中的消息不会自动传入。
- 主动来信默认关闭，开启后只在小屋首页可见、超过半小时没有对话且不在安静时段时尝试，每天至多一封。默认安静时段从晚上十点到早上八点。角色的生活和情绪是模拟的。关闭界面后不会自行与外界交流。
- 联络功能只发送你核对并确认的原文。选择 DSH 窗口会更改桥的共享目标，原会话可能沿用自己的工具权限。投递结果不明确时请到原窗口检查。
- 进入 **设置 → 存储、模型与隐私** 创建快照、恢复或导出。迁移时把可信的快照放到新目录下的 `backups`，保留原文件名再恢复。聊天、手记、记忆和导出的副本各自保留，删除一处不会删除其他副本。

## 开发

```powershell
node --test tests/*.test.mjs
node .\tools\doctor.mjs
```

测试使用临时档案和替身，不向真实会话投递。运行 `.\tools\build.ps1` 后可用 `.\tools\pack.ps1` 生成 Windows 压缩包。打包采用文件清单并逐个校验哈希。

[插画说明](docs/illustration.md) · [验证说明](docs/verification.md) · [Codex 插件文档](https://developers.openai.com/plugins/build/plugins) · [非交互模式](https://learn.chatgpt.com/docs/non-interactive-mode)
