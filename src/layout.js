export const UI_LAYOUT = `<div class="wrap">
<section class="pet" aria-label="大肥鱼桌宠">
 <div class="toast" data-id="toast" role="status" hidden></div><button data-id="pending" class="draft" hidden>查看待导入计划</button>
 <div class="bubble"><div class="speech" data-id="speech">大肥鱼正在翻开手帐…</div><button type="button" class="more" data-id="more" hidden>展开回复</button><div class="note" data-id="note"></div><div class="count-note" data-id="countNote" hidden></div></div>
 <button type="button" data-id="peekHead" class="peek-head" title="叫我出来" aria-label="叫大肥鱼出来" hidden></button>
 <button type="button" class="pet-art" data-id="drawing" aria-label="大肥鱼，点击打开手帐，按住可拖动"></button>
 <div class="pet-footer native-bar"><button class="pill" data-id="open" title="打开工作手帐"><img class="minihead" src="__FISH_ICON__" alt=""><span class="dot" data-id="dot"></span><span data-id="mode">待机</span><span aria-hidden="true">·</span>工作手帐</button><button class="pill" data-id="quit" hidden>退出</button></div>
</section>
<section class="panel" data-id="panel" aria-label="大肥鱼的工作手帐" hidden>
 <header class="panel-head"><div class="identity"><img class="logo" src="__FISH_ICON__" alt="">
 <div><h1>大肥鱼的工作手帐</h1><div class="sub" data-id="connection"></div></div></div><button class="icon ghost" type="button" data-id="close" aria-label="收起手帐">×</button></header>
 <div class="pane-inner" data-id="ccfView" hidden>
 <div class="cf-top"><button type="button" class="ghost" data-id="ccfBack">‹ 返回手帐</button><strong>CCFDDL</strong><button type="button" data-id="ccfLoad">联网更新</button></div>
 <div class="cf-data" data-id="ccfStatus" role="status"></div>
 <div class="cf-search"><input type="search" data-id="ccfSearch" aria-label="搜索会议" maxlength="96" placeholder="会议或年份，如 ACL 2027、ACM MM">
 <select data-id="ccfRank" aria-label="CCF 等级"><option value="">全部等级</option><option>A</option><option>B</option><option>C</option><option>N</option></select></div>
 <div class="cf-search cf-filters"><select data-id="ccfStage" aria-label="投稿阶段"><option value="sub">摘要和全文</option><option value="abstract_deadline">仅摘要</option><option value="deadline">仅全文</option><option value="rebuttal_deadline">作者回复</option><option value="decision_deadline">结果公布</option><option value="all">全部阶段</option></select><label><input type="checkbox" data-id="ccfHistory"> 含已过期</label></div>
 <div class="cf-summary" data-id="ccfSummary"></div>
 <div class="cf-result" data-id="ccfResults"></div>
 <button type="button" class="cf-next" data-id="ccfMore" hidden>再看 12 条</button>
 <p class="cf-disclaimer">时间已换算为本机时区。提交前请查阅会议官网。联网更新只获取 CCFDDL 公共数据，已添加的提醒需确认后才改期。</p>
 <label class="file-label">导入本地 allconf.yml<input class="sr" data-id="ccfFile" type="file" accept=".yaml,.yml"></label>
 </div>
 <div class="pane-inner" data-id="mainView">
 <button type="button" data-id="ccfBtn" class="cf-launch"><span>查询会议 DDL</span><span>CCFDDL　›</span></button>
 <div class="status"><div><b data-id="currentTitle"></b><small data-id="next"></small></div><span class="status-dot"></span></div>
 <section class="timebar" data-id="timebar" aria-label="会议和截止倒计时" hidden><strong>会议与截止提醒</strong><div data-id="countList"></div></section><div data-id="feedback" class="info" role="status" hidden></div>
 <button data-id="pendingInPanel" class="draft" hidden>查看待导入计划</button>
 <div class="daynav"><button class="icon" data-id="prev" aria-label="前一天">‹</button><input type="date" data-id="date" aria-label="查看日期"><button class="icon" data-id="forward" aria-label="后一天">›</button><button class="ghost" data-id="today">今天</button></div>
 <div class="toolbar"><b>当天安排</b><div class="actions"><button data-id="bulkBtn">导入计划单</button><button data-id="add" data-primary>＋ 写一项</button></div></div>
 <form class="editor" data-id="editor" hidden><h2 data-id="editTitle"></h2><div data-id="originInfo" class="formtip" hidden></div>
 <div data-id="single"><label class="field">事项名称<input data-id="title" maxlength="160" placeholder="例如：阅读论文"></label>
 <label class="field">时间类型<select data-id="point"><option value="range">起止时段</option><option value="one">单个时间点 / DDL</option></select></label>
 <div class="fields"><label class="field"><span data-id="startLabel">开始时间</span><input type="time" data-id="start"></label><label class="field" data-id="endField">结束时间<input type="time" data-id="end"></label></div>
 <label class="field">桌宠动作<select data-id="action"><option value="auto">按事项名称识别</option><option value="meeting">开组会</option><option value="fitness">健身</option><option value="gaming">打游戏</option><option value="laundry">洗衣服</option><option value="shopping">购物</option><option value="daze">发呆</option><option value="focus">阅读与工作</option><option value="coding">坐在电脑前写代码</option><option value="speaking">说话</option><option value="breakfast">吃早餐</option><option value="lunch">吃午餐</option><option value="dinner">吃晚餐</option><option value="rest">休息</option><option value="idle">挥手打招呼</option><option value="proud">叉腰</option><option value="walk">走路</option><option value="sleep">夜间睡觉</option></select></label></div>
 <div data-id="bulk"><label class="field">每行一项。行首可写日期，该行只在指定日期生效。<textarea data-id="raw" spellcheck="false" placeholder="09:00-10:00 组会&#10;19:00-20:00 健身&#10;2027-01-20 23:59 会议投稿 DDL"></textarea></label><label class="file-label">从 TXT 或 Markdown 选取<input class="sr" type="file" data-id="file" accept=".txt,.md,text/plain,text/markdown"></label></div>
 <div class="fields">
 <label class="field">举牌倒计时<select data-id="clock"><option value="auto">自动识别</option><option value="start">开始前</option><option value="end">结束前</option><option value="off">关闭</option></select></label>
 <label class="field">提前举牌<select data-id="window"><option value="0">智能 · 空闲时举牌</option><option value="1">1 分钟</option><option value="5">5 分钟</option><option value="10">10 分钟</option><option value="15">15 分钟</option><option value="30">30 分钟</option><option value="60">1 小时</option><option value="180">3 小时</option><option value="1440">1 天</option><option value="4320">3 天</option><option value="10080">7 天</option><option value="20160">14 天</option><option value="43200">30 天</option><option value="129600">90 天</option><option value="525600">365 天</option></select></label></div>
 <small class="formtip">会议倒数到开始，DDL 倒数到截止。智能模式会在空闲时每分钟举牌 8 秒，最后 15 分钟持续提醒。</small>
 <label class="field">重复方式<select data-id="repeat"><option value="once">只在指定日期</option><option value="daily">每天，永久有效</option><option value="range">指定日期范围内每天</option></select></label>
 <div class="fields"><label class="field" data-id="fromWrap"><span data-id="fromLabel">计划日期</span><input type="date" data-id="from"></label><label class="field" data-id="untilWrap" hidden>截止日期（含）<input type="date" data-id="until"></label></div>
 <div class="editfoot"><button type="button" class="ghost danger" data-id="remove">删除</button><button type="button" class="danger" data-id="confirmDelete" hidden></button><button type="button" data-id="cancel">取消</button><button type="submit" data-primary>保存计划</button></div></form>
 <div class="timeline" data-id="list"></div>
 <div class="toggles"><label>提前 <select data-id="lead"><option value="0">不提醒</option><option value="5">5 分钟</option><option value="10">10 分钟</option><option value="15">15 分钟</option></select></label>
 <button data-id="system">开启系统通知</button><button data-id="detach">浮到桌面</button></div>
 <details class="prefs" data-id="preferences"><summary>桌面活动与夜间睡眠</summary>
 <form data-id="petForm"><label class="field">空闲活动<select data-id="route"><option value="dock">沿屏幕底边散步</option><option value="free">在桌面下半部漫游</option><option value="pin">固定在当前位置</option></select></label>
 <label class="field">走到屏幕左右边缘<select data-id="edge"><option value="brief">露出半个脑袋，8 秒后继续走</option><option value="stay">露出半个脑袋，等我叫她</option><option value="off">直接转身，不隐藏</option></select></label>
 <small class="formtip">空闲 12 秒后出发。鼠标移到脑袋上或轻点，她就会出来。日程、提醒和回复会自动叫她回来。固定位置时不隐藏。</small>
 <label class="checkline"><input type="checkbox" data-id="night"> 夜间空闲时睡觉</label>
 <div class="fields"><label class="field">入睡<input data-id="bedtime" type="time" required></label><label class="field">起床<input data-id="wake" type="time" required></label></div>
 <button type="submit" data-primary>保存活动设置</button></form></details>
 <div class="demo-controls" data-id="demo" hidden><label>预览动作 <select data-id="demoSelect"><option value="">跟随计划</option><option value="peek">贴边探头</option><option value="meeting">开组会</option><option value="fitness">健身</option><option value="gaming">打游戏</option><option value="laundry">洗衣服</option><option value="shopping">购物</option><option value="daze">发呆</option><option value="idle">打招呼</option><option value="proud">叉腰</option><option value="walk">散步</option><option value="deadline">举牌倒计时</option><option value="sleep">夜间睡觉</option><option value="coding">敲键盘</option><option value="speaking">说话</option><option value="breakfast">吃早餐</option><option value="lunch">吃午餐</option><option value="dinner">吃晚餐</option><option value="rest">午休</option><option value="focus">看书工作</option></select></label></div>
 </div></section></div>`
