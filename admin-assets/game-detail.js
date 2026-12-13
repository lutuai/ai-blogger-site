// The four games share the dashboard shell but count sessions and completions differently.
function gameDetail(site, d) {
  const {totals:t, today:a, period:p} = d
  const runs = p.runs
  const views = [{label:'访问', keys:[['visitors','访客'],['players','玩家'],['newPlayers','新增']]}]
  const csv = [['visitors','访客数'],['players','玩家数'],['newPlayers','新增玩家'],['runs',site==='frostline'?'开局人次':'开局次数']]
  const help = '<p><b>访客和玩家</b>　打开游戏页面计为访客，开始游玩后计为玩家。新增玩家按首次开局统计。人数按匿名浏览器标识去重，换设备或清除浏览器数据可能重复计数。</p>' +
    '<p><b>在线分布</b>　地图展示近 90 秒有游戏活动的在线玩家，按国家或地区汇总。圆点标记大致区域，无法定位的玩家只计入列表。</p>' +
    '<p><b>记录范围</b>　对局归入开局当天，日期按北京时间划分。来源取每位访客在所选时段的首条记录。保留近 30 天明细和长期累计数。关闭统计、断网或提前关页可能造成漏计。</p>'

  // Only static labels and formatted numbers enter metric(). Escape every table cell.
  const summary = (last, online = metric('实时在线',num(d.online),'今日玩家 '+num(a.players))) => [
    online, metric('累计访客',num(t.visitors),'今日访客 '+num(a.visitors)),
    metric('累计玩家',num(t.players),'今日新增 '+num(a.newPlayers)),
    metric(site==='frostline'?'累计开局人次':'累计开局',num(t.runs),'今日开局 '+num(a.runs)), last
  ].join('')
  const period = (first, second) => [
    metric('访客数',num(p.visitors)), metric('玩家数',num(p.players)), metric('新增玩家',num(p.newPlayers)),
    metric(site==='frostline'?'开局人次':'开局次数',num(runs)),
    metric(site==='frostline'?'平均参战时长':'局均时长',duration(site==='sunbell'?p.avg:p.avgSeconds)),
    first, second
  ].join('')
  function card(title, hint, body, wide=false) {
    return '<section class="card'+(wide?' all':'')+'"><div class="row"><h2>'+esc(title)+
      '</h2><small>'+esc(hint)+'</small></div>'+body+'</section>'
  }
  function table(title, hint, columns, rows, missing) {
    const head = columns.map(col=>'<th scope="col">'+esc(col)+'</th>').join('')
    const body = rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v ?? '—')+'</td>').join('')+'</tr>').join('')
    return card(title,hint,body ?
      '<small class="swipe">左右滑动查看更多指标</small><div class="scroll" tabindex="0" aria-label="'+esc(title)+
      '"><table><thead><tr>'+head+'</tr></thead><tbody>'+body+'</tbody></table></div>' : empty(missing),true)
  }
  function distribution(title, hint, rows, note='') {
    const bars = rows.map(([label,count])=>'<div class="rank"><span>'+esc(label)+'<br><small>'+pct(count,runs)+
      '</small></span><div><i style="width:'+ratio(count,runs)+'%"></i></div><b>'+num(count)+'</b></div>').join('')
    return card(title,hint,bars+(note?'<p class="empty">'+esc(note)+'</p>':''))
  }
  const leaders = (d.leaders || []).slice(0,10)

  if (site==='everest') {
    views.push({label:'攀登',keys:[['runs','开局'],['summits','登顶']]})
    csv.push(['summits','登顶次数'])
    const stages = d.stages.map((r,i)=>{
      const peak = i===d.stages.length-1
      return [r.name,num(r.reached),peak?'—':num(r.lost),peak?'—':pct(r.lost,r.reached)]
    })
    const best = leaders.map((r,i)=>[i+1,r.alias,r.date,r.mode==='multi'?'多人协作':'单人探险',duration(r.seconds)])
    return {
      summary:summary(metric('累计登顶人数',num(t.summiters),'累计登顶 '+num(t.summits)+' 次')),
      period:period(metric('登顶人数',num(p.summiters)),metric('登顶率',pct(p.summits,runs))),
      panels:distribution('攀登模式','按开局次数',[
        ['单人探险',runs-p.multiRuns],['多人模式',p.multiRuns]
      ],'其中真人组队 '+num(p.teamRuns)+' 人次') +
        table('攀登进度','登顶 '+num(p.summits)+' 次',['关卡','到达局数','流失局数','流失率'],
          stages,'首次开局后显示攀登进度') +
        table('最快登顶榜','每人仅取最快一局',['排名','玩家','开局日期','模式','登顶用时'],
          best,'所选时段暂无登顶用时记录'),
      views,csv,help:help +
        '<p><b>登顶率和流失率</b>　登顶次数除以全部开局次数，包含仍在攀登的对局。提前退出或超时的对局计入最后到达的关卡。每关流失率为该关流失局数除以到达局数。</p>' +
        '<p><b>真人组队</b>　多人模式包括仅和 AI 同行的对局。至少两名真人同时在同一房间时，才分别计入真人组队人次。</p>'
    }
  }

  if (site==='frostline') {
    views.push({label:'对局',keys:[['runs','开局'],['completed','完赛'],['teamRuns','真人同场']]},
      {label:'战绩',keys:[['kills','击杀'],['deaths','阵亡'],['assists','助攻']]})
    csv.push(['teamRuns','真人同场人次'],['completed','完赛人次'],['wins','胜'],['losses','负'],['draws','平'],
      ['kills','击杀'],['deaths','阵亡'],['assists','助攻'],['avgSeconds','平均参战时长（秒）'])
    const modes = [['quick','快速匹配'],['create','创建房间'],['join','加入房间']]
    const best = leaders.map((r,i)=>[i+1,r.alias,r.date,modes.find(([k])=>r.mode===k)?.[1] ?? '对战',
      duration(r.seconds),num(r.kills),num(r.deaths),num(r.assists)])
    const live = d.live
    const online = Number.isFinite(live?.online)
      ? metric('实时在线',num(live.online),'对战房间 '+num(live.active)+' 间')
      : metric('近 90 秒在线',num(d.online),'房间数据暂不可用')
    const seats = Number.isFinite(live?.capacity)
      ? '当前 AI 补位 '+num(live.ai)+' / '+num(live.capacity)+' 席'
      : '暂无实时席位数据'
    return {
      summary:summary(metric('累计击杀',num(t.kills),'累计获胜 '+num(t.wins)+' 人次'),online),
      period:period(metric('完赛人次',num(p.completed)),metric('完赛率',pct(p.completed,runs))),
      panels:distribution('入场方式','按开局人次',modes.map(([k,label])=>[label,d.modes[k]]),
        '其中真人同场 '+num(p.teamRuns)+' 人次') +
        card('对战结果','今日玩家 '+num(a.players)+' 人',
          '<div class="legend"><span class="s0">胜 '+num(p.wins)+'</span><span class="s1">负 '+num(p.losses)+
          '</span><span class="s2">平 '+num(p.draws)+'</span></div><div class="row"><b>击杀 '+num(p.kills)+
          '</b><b>阵亡 '+num(p.deaths)+'</b><b>助攻 '+num(p.assists)+'</b></div><p class="empty">完赛胜率 '+
          pct(p.wins,p.completed)+' · 完赛 '+num(p.completed)+' 人次</p>') +
        distribution('AI 难度','按入场设置',[
          ['入门',d.difficulties.easy],['标准',d.difficulties.normal],['精英',d.difficulties.hard]
        ],seats) +
        table('单局击杀榜','每人仅取最佳一局',['排名','玩家','开局日期','入场方式','参战时长','击杀','阵亡','助攻'],
          best,'所选时段暂无击杀记录'),
      views,csv,help:help +
        '<p><b>实时在线</b>　对战服务器提供当前真人连接数、房间数和 AI 补位数。在线地图按近 90 秒游戏活动估算，两者可能不同。无法读取房间数据时只显示估算人数。</p>' +
        '<p><b>开局和完赛</b>　每位真人每参加一局计一人次。同一房间同时有至少两名真人时，分别计入真人同场人次。完赛率为胜、负、平人次之和除以全部开局人次。完赛胜率只计算已完赛的对局。</p>' +
        '<p><b>单局击杀榜</b>　每位玩家只取击杀最多的一局。击杀相同时，依次优先阵亡少、助攻多、参战时间短的记录。参战时间从入场计至离开或结算，包含打开菜单的时间。</p>'
    }
  }

  if (site==='sunbell') {
    views.push({label:'闯关',keys:[['runs','开局'],['wins','通关']]},
      {label:'收集',keys:[['coins','金币'],['gems','晶石']]})
    csv.push(['wins','通关次数'],['seconds','总游戏时长（秒）'],['coins','金币'],['gems','晴空晶石'],
      ['falls','3D 坠落与像素复位'],['stomps','踩倒紫莓精'])
    const stages = d.progress.map((r,i)=>[r.name,num(r.reached),pct(r.reached,runs),
      i===d.progress.length-1?'—':num(r.stopped)])
    const best = leaders.map((r,i)=>[i+1,r.name,r.date,num(r.coins),num(r.gems),duration(r.seconds)])
    return {
      summary:summary(metric('累计通关人数',num(t.winners),'累计通关 '+num(t.wins)+' 次')),
      period:period(metric('通关人数',num(p.winners)),metric('通关率',pct(p.wins,runs))),
      panels:distribution('操作方式','按开局次数',[['键盘',runs-p.touch],['触屏',p.touch]]) +
        table('闯关进度','通关 '+num(p.wins)+' 次',['关卡','到达局数','占全部开局','中途退出或超时'],
          stages,'首次开局后显示闯关进度') +
        table('冒险收获','所选时段合计',['金币','晴空晶石','集齐晶石的局数','踩倒紫莓精','3D 坠落与像素复位'],
          [[num(p.coins),num(p.gems),num(p.allGems),num(p.stomps),num(p.falls)]]) +
        table('最快通关榜','每人仅取最快一局',['排名','玩家','开局日期','金币','晴空晶石','通关用时'],
          best,'所选时段暂无通关记录'),
      views,csv,help:help +
        '<p><b>开局与通关</b>　重新开始计为新的一局，从检查点继续仍属原局。通关率为敲响金铃的局数除以全部开局数，包含进行中的对局。局均时长扣除暂停和后台时间。</p>' +
        '<p><b>闯关进度</b>　到达比例以全部开局数为分母。退出或超时的未通关对局计入最后到达的关卡。一局收集 3 枚晴空晶石即为集齐。通关榜来自游戏上报，仅供参考。</p>'
    }
  }

  if (site==='sunbreak') {
    views.push({label:'竞速',keys:[['starts','参赛'],['wins','完赛'],['runs','开局']]},
      {label:'收获',keys:[['jobs','派送'],['coins','金币']]})
    csv.push(['avgSeconds','局均时长（秒）'],['seconds','总游玩时长（秒）'],['metres','驾驶里程（米）'],
      ['starts','参赛次数'],['wins','完赛次数'],['jobs','派送次数'],['coins','金币'])
    const distance = metres => metres>=1000 ? num(metres/1000)+' 公里' : num(metres)+' 米'
    const tasks = d.missions.map(r=>[r.name,r.kind,num(r.starts),num(r.wins),pct(r.wins,r.starts),
      r.best>0?(r.best/100).toFixed(2)+' 秒':'—'])
    return {
      summary:[
        metric('实时在线',num(d.online),'驾驶 '+num(d.online-d.walking)+' · 步行 '+num(d.walking)),
        metric('今日访客',num(a.visitors),'今日玩家 '+num(a.players)+' 人'),
        metric('今日开局',num(a.runs),'新增玩家 '+num(a.newPlayers)+' 人'),
        metric('累计玩家',num(t.players),'累计访客 '+num(t.visitors)+' 人'),
        metric('累计开局',num(t.runs),'完赛 '+num(t.wins)+' · 派送 '+num(t.jobs))
      ].join(''),
      period:[
        metric('活跃玩家',num(p.players)),metric('开局次数',num(runs)),metric('局均时长',duration(p.avgSeconds)),
        metric('驾驶里程',distance(p.metres)),metric('竞速完赛率',pct(p.wins,p.starts)),
        metric('完成委托',num(p.jobs)),metric('收集金币',num(p.coins))
      ].join(''),
      panels:card('操作方式','按玩家去重',rankHTML(d.devices,'首次游玩后显示操作方式')) +
        table('赛道与委托','按开局日统计',['名称','类型','开始次数','完成次数','完成率','最快用时'],
          tasks,'首次参赛或接单后显示任务表现') +
        table('城市驾驶','最高时速 '+(runs?num(p.speed)+' 公里/小时':'—'),
          ['统计范围','访客','玩家','参赛次数','完赛次数','驾驶里程','收集金币'],
          [['所选时段',num(p.visitors),num(p.players),num(p.starts),num(p.wins),distance(p.metres),num(p.coins)],
           ['累计',num(t.visitors),num(t.players),num(t.starts),num(t.wins),distance(t.metres),num(t.coins)]]),
      views,csv,help:help +
        '<p><b>游玩与驾驶</b>　首次操作计为开局。暂停、切到后台或长时间无操作均不累计游玩时长。里程和最高时速仅计驾驶，操作方式按玩家去重。</p>' +
        '<p><b>竞速与委托</b>　穿过起点或步行取件计为开始，完赛或送达计为完成。竞速完赛率用完赛次数除以参赛次数，委托单独统计。放弃和超时也计入开始次数。成绩来自浏览器上报，仅供参考。</p>'
    }
  }
  throw new Error('未知的游戏站点')
}
