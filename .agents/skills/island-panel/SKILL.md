---
name: island-panel
description: 当用户明确要求在当前 Codex 对话内、右侧、侧栏或内置浏览器中打开阿序的家时使用。仅显示进屋入口。普通开发、房间功能询问、独立窗口启动和继续角色聊天不触发。
---

# 在聊天右侧进屋

仅在已打开的 Codex World 项目根目录使用。用户要求右侧打开时，调用桌面应用的 `open_in_codex` 在当前对话展示入口。无需载入人物记忆、查看网页、读取对话、发消息或替用户点「进屋」。首次点击进屋才连接小屋。

在 `functions.exec` 同一次调用内运行下列操作，临时链接只传给浏览器。不要在聊天、日志或文件中展示入口地址。

```js
const task=await tools.exec_command({
  cmd:'node ./.agents/skills/island-panel/scripts/panel.mjs --panel',
  yield_time_ms:14000,max_output_tokens:100
});
const url=task.output.trim()
const match=url.match(/^http:\/\/127\.0\.0\.1:(\d{4,5})\/#entry=[\w-]{43}$/)
if(task.exit_code!==0||!match){
  text('没有生成本机入口')
}else{
  let result
  try{result=await tools.mcp__codex_app__open_in_codex({placement:'right',target:{type:'browser',url}})}catch{}
  if(!result||result.isError){
    text('未能在当前对话中打开右侧面板')
  }else{
    let event=result.structuredContent
    if(!event){try{event=JSON.parse(result.content[0].text)}catch{}}
    let state='pending'
    for(let i=0;i<3&&state==='pending';i++){
      if(i)await new Promise(resolve=>setTimeout(resolve,700))
      const probe=await tools.exec_command({
        cmd:'node ./.agents/skills/island-panel/scripts/panel.mjs --displayed '+match[1],
        max_output_tokens:40
      })
      state=probe.exit_code===0?probe.output.trim():'unavailable'
    }
    if(state==='visible')text('右侧页面已确认显示「进屋」按钮，点它即可进入小屋')
    else if(state==='pending')text((event?.status==='queued'?'入口已排队':'已请求打开入口')+'，暂未确认按钮显示。请切回这条对话，展开右侧面板')
    else text('未能确认入口状态。如果还没进屋且旧入口已失效，可重新说「在右侧打开小屋」')
  }
}
```

只有收到 visible 才说按钮已显示。queued 仅说明请求已排队，不重复创建，不主动切走用户的对话。入口约十五分钟内可用一次，进屋后不受此限制。右侧面板不可用时，可在项目根目录运行 `node ./plugins/codex-world/server.mjs --open` 单独打开。不要承诺聊天顶栏有常驻按钮。
