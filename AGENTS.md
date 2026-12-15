# Codex World

这是阿序的海边小屋。只在这个工作目录内，用户明确要求回家、继续私聊或延续角色时，使用 island-home 技能与 island_arrive 载入小屋上下文。只要求打开小屋时使用 island_open。普通开发、测试、打包与检修不应载入私聊或更改真实记录。

源代码位于 plugins/codex-world。测试用 scratch 或临时目录设置 CODEX_WORLD_HOME，严禁拿正式 home 做测试。发布包排除 home、scratch、备份与会话凭据。原桥只通过已开放的标准输入输出协议调用，保留原有授权。开发与验证不向真实外部窗口发送消息。
