# School Pack 业务原 Prompt 主干真实链路复验 v1

## 结论先行
- 项目级结论：业务原 Prompt 主干已在真实链路中稳定进入 pack_authoring_prompt，可确认不再只靠摘要替代。
- 样本分桶：{"暂不可交付":2,"受控交付":2}
- 天气来源：{"api_primary":4}
- 真实 LLM 配置：是

## 核心问题回答
- dismissal_1m 是否稳定命中主干资产：是，dismissal_1m 已稳定命中对应业务原 Prompt 资产
- weekly_5m 是否稳定命中主干资产：是，weekly_5m 已稳定命中对应业务原 Prompt 资产
- holiday_30m 是否稳定命中主干资产：是，holiday_30m 已稳定命中对应业务原 Prompt 资产
- pack_authoring_prompt 是否不再只剩摘要替代：是，真实 handoff 已不再只剩摘要字段
- 显式消防保护是否稳定：是，显式消防主题保护仍稳定

## 样本明细
### T264_A_3_200_dismissal
- 描述：3/200，预期 dismissal_1m
- 推荐主题：anti_bullying
- packKind / expected：dismissal_1m / dismissal_1m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- businessPromptAsset：存在
- assetPath：/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json
- asset 命中预期文件：是
- promptLines 含原 Prompt 主干：是
- promptLines 含护栏句：是
- 仅剩摘要替代：否
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 内容门或外部依赖未通过，当前仍属于暂不可交付。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月14日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "学生校内外家长群提醒",
  "appellation": "家长们",
  "tagCount": 3,
  "contentLenth": 200
}
```

#### pack_authoring_prompt 摘要
```json
{
  "assetExists": true,
  "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json",
  "assetId": "school_safety_business_prompt_dismissal_1m_v1",
  "assetPackKind": "dismissal_1m",
  "promptLinesCount": 27,
  "promptLines": [
    "业务原 Prompt 主干（资产：school_safety_business_prompt_dismissal_1m_v1）：",
    "你是一位学校老师，请给二年级家长群写一条适合直接发群的安全提醒。",
    "",
    "时间是2026-04-14，当前时点，地区是，当前场景是默认安全提醒。",
    "请用各位家长作为称呼。",
    "",
    "要求：",
    "1. 写成老师在家长群里临时提醒一句的话，不要像正式通知。",
    "2. 控制在120字左右。",
    "3. 只讲当前最要紧的1个主风险和1到3个可立即执行的动作。",
    "4. 最后补1句家长承接提醒。",
    "5. 不要输出额外说明，不要解释你是谁，不要写成公告。",
    "以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。",
    "称呼：各位家长；对象：二年级家长群。",
    "学段表达：更偏短句和具体动作，先说怎么做，优先写不打人、不推人、不骂人、不起外号，再给一句家长提醒；动作粒度：一个风险 + 一个动作 + 一句家长提醒；语气强度：短、直、轻提醒。",
    "学段正文骨架：先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接；动作句数量：1句直接动作；解释深度：少抽象原因，只保留1个轻量提醒理由；家长承接：必须明确家长看护/陪同承接；自我约束：不单列自我约束句，优先由家长承接带住。",
    "低年级优先把行为边界写成孩子一听就懂的短句，可直接用“不打人、不推人、不骂人、不起外号”这类表达，不要只写抽象态度词。",
    "属地 guidance：正文可自然带出校门口、路口和接送时慢一点，别挤别抢。；正文可自然带出接送时按约定地点等候，不在门口追跑扎堆。；边界：属地 guidance 只写校门口、路口、临水、人多处、放学路上这类可感知场景，不编造具体河流、道路、景区或小区名。。",
    "时段：当前时点；原因：默认安全提醒；日期：2026-04-14。",
    "业务主干：这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。；模板选择依据：前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。。",
    "主主题：anti_bullying；紧迫度：medium。",
    "天气角色：无显式天气角色时，按主主题自然写作；边界：天气只按当前角色写，不抢主主题。",
    "长度目标：120 字附近；默认位形：dismissal_1m。",
    "家长群口吻：像老师在群里临时提醒一句，先说现在最该做的动作；避免：不要铺背景，不要写成正式通知或制度话。",
    "写作口吻：像老师在家长群发的口头提醒，不像正式通知。",
    "输出格式：字段仅限title/body/sections；结构：1个风险 -> 1个动作 -> 1个家长提醒；必显信号：称呼、时段、主主题；正文只保留：一句轻量时间锚点、一个主风险、1到3个立即动作、一句家校协同提醒；仅进metadata/slots/audit：secondaryWatchlist、recommendationBoundaryAudit、公开求助电话、长政策依据、动态事实证据描述；禁区：正式通知腔、栏目名、公文式套话；最多1个sections；当前sectionKinds：title、action_list；默认位形：dismissal_1m。",
    "禁止：现将有关事项通知如下、请各位家长认真学习并严格执行、根据学校工作安排。"
  ],
  "promptContainsExpectedBackbone": true,
  "promptContainsAssetBanner": true,
  "promptContainsSummaryField": true,
  "promptContainsGuardrailLine": true,
  "promptOnlySummaryReplacement": false,
  "assetFileMatched": true
}
```

#### 实际生成全文
```text
防欺凌安全提醒
防欺凌安全提醒：别围观、别起哄、别推搡；遇到情况先离开，立刻告诉老师或家长。
```

### T264_B_5_500_weekly
- 描述：5/500，预期 weekly_5m
- 推荐主题：anti_bullying
- packKind / expected：weekly_5m / weekly_5m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- businessPromptAsset：存在
- assetPath：/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json
- asset 命中预期文件：是
- promptLines 含原 Prompt 主干：是
- promptLines 含护栏句：是
- 仅剩摘要替代：否
- deliveryBucket / code / explanation：暂不可交付 / not_ready / 内容门或外部依赖未通过，当前仍属于暂不可交付。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月18日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "本周家长群校园安全提醒",
  "appellation": "家长们",
  "tagCount": 5,
  "contentLenth": 500
}
```

#### pack_authoring_prompt 摘要
```json
{
  "assetExists": true,
  "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/weekly_5m.business-prompt.json",
  "assetId": "school_safety_business_prompt_weekly_5m_v1",
  "assetPackKind": "weekly_5m",
  "promptLinesCount": 27,
  "promptLines": [
    "业务原 Prompt 主干（资产：school_safety_business_prompt_weekly_5m_v1）：",
    "你是一位学校老师，请给二年级家长群写一条每周5分钟安全提醒。",
    "",
    "时间是2026-04-14，每周重点 / 周末前，地区是，当前场景是周度重点提醒。",
    "请用各位家长作为称呼。",
    "",
    "要求：",
    "1. 写成老师发在家长群里的周提醒，不要像工作总结或正式通知。",
    "2. 控制在220字左右。",
    "3. 按4个自然段左右组织内容。",
    "4. 内容要自然包含：回看本周重点、提醒接下来几天或周末、给家长一个承接动作。",
    "5. 不要出现机械栏目名，不要输出额外说明。",
    "以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。",
    "称呼：各位家长；对象：二年级家长群。",
    "学段表达：更偏短句和具体动作，先说怎么做，优先写不打人、不推人、不骂人、不起外号，再给一句家长提醒；动作粒度：一个风险 + 一个动作 + 一句家长提醒；语气强度：短、直、轻提醒。",
    "学段正文骨架：先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接；动作句数量：1句直接动作；解释深度：少抽象原因，只保留1个轻量提醒理由；家长承接：必须明确家长看护/陪同承接；自我约束：不单列自我约束句，优先由家长承接带住。",
    "低年级周提醒至少补一组具体行为边界，可直接用“不打人、不推人、不骂人、不起外号”；如果提学校处置链，必须写明主体是老师或学校。",
    "属地 guidance：正文可自然带出校门口、路口和接送时慢一点，别挤别抢。；正文可自然带出接送时按约定地点等候，不在门口追跑扎堆。；边界：属地 guidance 只写校门口、路口、临水、人多处、放学路上这类可感知场景，不编造具体河流、道路、景区或小区名。。",
    "时段：每周重点 / 周末前；原因：周度重点提醒；日期：2026-04-14。",
    "业务主干：这次先按 weekly_5m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。；模板选择依据：前端原始请求更像每周提醒或周末前提醒，优先按 weekly_5m 的业务主干编译。。",
    "主主题：anti_bullying；次要关注：traffic_safety(medium)、home_safety(medium)、fire_emergency_safety(medium)、food_safety(medium)。",
    "天气角色：无显式天气角色时，按主主题自然写作；边界：天气只按当前角色写，不抢主主题。",
    "写作口吻：像老师在家长群做每周小结和下周提醒，不像工作通知；结构目标：回看本周重点 -> 提醒接下来几天或周末。",
    "家长群口吻：像老师在家长群顺手做一条周提醒，像聊天式小结；避免：不要写成工作总结、栏目稿或周报。",
    "长度目标：220 字附近；默认位形：weekly_5m。",
    "输出格式：字段仅限title/body/sections；结构：回看本周重点 -> 接下来几天或周末提醒 -> 家长承接；必显信号：回看本周重点、接下来几天或周末提醒、家长承接；正文只保留：回看本周重点、提醒接下来几天或周末、家长承接；仅进metadata/slots/audit：secondaryWatchlist、recommendationBoundaryAudit、公开求助电话、长政策依据、动态事实证据描述；禁区：本周复盘、下周前瞻、家校协同、正式通知腔；最多3个sections；当前sectionKinds：title、weekly_recap、next_window_preview、action_list；默认位形：weekly_5m。",
    "禁止：根据学校工作安排、现将本周安全工作开展情况及下一步要求通知如下、请认真贯彻落实。"
  ],
  "promptContainsExpectedBackbone": true,
  "promptContainsAssetBanner": true,
  "promptContainsSummaryField": true,
  "promptContainsGuardrailLine": true,
  "promptOnlySummaryReplacement": false,
  "assetFileMatched": true
}
```

#### 实际生成全文
```text
防欺凌安全提醒
这周重点还是要提醒孩子：欺凌零容忍，老师会先制止、先保护、再报告。接下来几天和周末都要继续提醒：遇事立刻告诉老师或家长，不拍不传不围观；回家后也请家长再问一句、再提醒一句。别围观、别起哄、别推搡，遇到情况先离开，立刻告诉老师或家长。老师家长一起提醒，才能帮孩子守住安全边界。
```

### T264_C_7_1000_holiday
- 描述：7/1000，预期 holiday_30m
- 推荐主题：holiday_travel_safety
- packKind / expected：holiday_30m / holiday_30m
- decisionLayer：P2
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- businessPromptAsset：存在
- assetPath：/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json
- asset 命中预期文件：是
- promptLines 含原 Prompt 主干：是
- promptLines 含护栏句：是
- 仅剩摘要替代：否
- deliveryBucket / code / explanation：受控交付 / controlled_delivery / 内容完整，仅长度低于目标区间，按受控交付处理。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月30日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "假前家长群长提醒",
  "appellation": "家长们",
  "tagCount": 7,
  "contentLenth": 1000
}
```

#### pack_authoring_prompt 摘要
```json
{
  "assetExists": true,
  "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/holiday_30m.business-prompt.json",
  "assetId": "school_safety_business_prompt_holiday_30m_v1",
  "assetPackKind": "holiday_30m",
  "promptLinesCount": 27,
  "promptLines": [
    "业务原 Prompt 主干（资产：school_safety_business_prompt_holiday_30m_v1）：",
    "你是一位学校老师，请给二年级家长群写一条假前专题安全提醒。",
    "",
    "时间是2026-04-14，假前 / 节假日前，地区是，当前场景是假前专题提醒。",
    "请用各位家长作为称呼。",
    "",
    "要求：",
    "1. 写成老师在家长群里认真说明一次的长提醒，不要写成制度通知、落实方案或上级文件转发。",
    "2. 控制在600字左右。",
    "3. 按6个自然段左右组织内容。",
    "4. 先讲为什么现在要提醒，再讲孩子怎么做、家长怎么配合、回家后还要继续怎么提醒。",
    "5. 可以保留轻量政策锚点和留痕提示，但不要让政策和留痕压过正文主体。",
    "6. 不要输出额外说明，不要写成公文。",
    "以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。",
    "称呼：各位家长；对象：二年级家长群。",
    "学段表达：更偏短句和具体动作，先说怎么做，优先写不打人、不推人、不骂人、不起外号，再给一句家长提醒；动作粒度：一个风险 + 一个动作 + 一句家长提醒；语气强度：短、直、轻提醒。",
    "学段正文骨架：先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接；动作句数量：1句直接动作；解释深度：少抽象原因，只保留1个轻量提醒理由；家长承接：必须明确家长看护/陪同承接；自我约束：不单列自我约束句，优先由家长承接带住。",
    "时间情境：假前 / 节假日前；日期：2026-04-14；地区：省330000 / 市330100 / 校园环境urban。",
    "属地 guidance：正文可自然带出校门口、路口和接送时慢一点，别挤别抢。；正文可自然带出接送时按约定地点等候，不在门口追跑扎堆。；边界：属地 guidance 只写校门口、路口、临水、人多处、放学路上这类可感知场景，不编造具体河流、道路、景区或小区名。。",
    "业务主干：这次先按 holiday_30m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。；模板选择依据：前端原始请求更像假前长提醒或需要讲清原因的长文，优先按 holiday_30m 的业务主干编译。。",
    "主主题：holiday_travel_safety；次要关注：traffic_safety(medium_high)、extreme_weather_general_safety(medium_high)、anti_drowning(medium_high)、fire_emergency_safety(medium_high)；紧迫度：medium_high。",
    "天气角色：无显式天气角色时，按主主题自然写作；边界：天气只按当前角色写，不抢主主题。",
    "写作口吻：像老师给家长群的长文说明，讲清为什么、怎么做、遇到问题先做什么，语气稳而不官样；结构目标：policy_anchor -> topic_explanation -> interaction_block -> family_coordination -> record_requirement。",
    "家长群口吻：像老师在家长群认真说明一次，讲清原因、动作和家长要配合什么；避免：不要写成制度通知、落实方案或上级文件转发；长提醒边界：政策和留痕只保留轻量锚点，正文主体要像老师解释和提醒，不要堆“为落实”“现通知如下”“请严格执行”这类句子。",
    "长度目标：600 字附近；默认位形：holiday_30m。",
    "输出格式：字段仅限title/body/sections；结构：政策或风险锚点 -> 主题讲解 -> 互动提问或案例 -> 家校协同 -> 留痕确认；必显信号：政策或风险锚点、互动提问或案例、家校协同、留痕确认；正文只保留：政策或风险锚点、主题讲解、互动提问或案例、家校协同；仅进metadata/slots/audit：secondaryWatchlist、recommendationBoundaryAudit、公开求助电话、长政策依据、动态事实证据描述；禁区：正式通知腔、栏目名、公文式套话；最多5个sections；当前sectionKinds：title、policy_anchor、topic_explanation、interaction_block、family_coordination、record_requirement；默认位形：holiday_30m。",
    "禁止：为落实上级有关要求、现开展假期安全教育专题活动并通知如下、请严格遵照执行。"
  ],
  "promptContainsExpectedBackbone": true,
  "promptContainsAssetBanner": true,
  "promptContainsSummaryField": true,
  "promptContainsGuardrailLine": true,
  "promptOnlySummaryReplacement": false,
  "assetFileMatched": true
}
```

#### 实际生成全文
```text
假期出行安全提醒
政策依据：中华人民共和国未成年人保护法；中小学幼儿园安全管理办法
假期出行，请务必做到：孩子不离视线，提前约定集合点和联系人；上下车、进出站按顺序，不推不挤不抢行；出门前先看天气、路线和预警提示；景区、水边、拥挤点不逗留、不冒险。
互动问答：如果看到同伴靠近河塘或水坑，该怎么办？请引导孩子回答：先呼救找大人/老师/家长，不盲目施救。
家校协同：老师提醒和家长看护要同向发力，出门前把路线、集合点和联系人讲清，外出途中孩子不离视线。
台账留痕：请家长完成班级群回复或回执确认，配合学校做好台账留痕。
```

### T264_D_fire_guard
- 描述：显式消防保护样本
- 推荐主题：fire_emergency_safety
- packKind / expected：dismissal_1m / dismissal_1m
- decisionLayer：P3
- weatherSource：api_primary
- 是否进入 TR first_draft：是
- businessPromptAsset：存在
- assetPath：/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json
- asset 命中预期文件：是
- promptLines 含原 Prompt 主干：是
- promptLines 含护栏句：是
- 仅剩摘要替代：否
- deliveryBucket / code / explanation：受控交付 / controlled_delivery / 内容与结构已满足当前交付检查面，按受控交付处理。

#### 前端结构化输入
```json
{
  "datetime": "2026年04月14日",
  "prv": "浙江省",
  "city": "杭州市",
  "grade": "小学二年级",
  "scene": "消防安全提醒",
  "appellation": "家长们",
  "tagCount": 3,
  "contentLenth": 200
}
```

#### pack_authoring_prompt 摘要
```json
{
  "assetExists": true,
  "assetPath": "/Users/rick/.codex/worktrees/school-safety-runtime/school-safety-api/packs/school-safety/prompts/dismissal_1m.business-prompt.json",
  "assetId": "school_safety_business_prompt_dismissal_1m_v1",
  "assetPackKind": "dismissal_1m",
  "promptLinesCount": 27,
  "promptLines": [
    "业务原 Prompt 主干（资产：school_safety_business_prompt_dismissal_1m_v1）：",
    "你是一位学校老师，请给二年级家长群写一条适合直接发群的安全提醒。",
    "",
    "时间是2026-04-14，当前时点，地区是，当前场景是默认安全提醒。",
    "请用各位家长作为称呼。",
    "",
    "要求：",
    "1. 写成老师在家长群里临时提醒一句的话，不要像正式通知。",
    "2. 控制在120字左右。",
    "3. 只讲当前最要紧的1个主风险和1到3个可立即执行的动作。",
    "4. 最后补1句家长承接提醒。",
    "5. 不要输出额外说明，不要解释你是谁，不要写成公告。",
    "以下系统增强只允许填槽、补强和编排，不能改写上面的业务原 Prompt 主干。",
    "称呼：各位家长；对象：二年级家长群。",
    "学段表达：更偏短句和具体动作，先说怎么做，优先写不打人、不推人、不骂人、不起外号，再给一句家长提醒；动作粒度：一个风险 + 一个动作 + 一句家长提醒；语气强度：短、直、轻提醒。",
    "学段正文骨架：先点主风险，再给1句孩子一听就懂的行为边界，最后补1句家长看护或陪同承接；动作句数量：1句直接动作；解释深度：少抽象原因，只保留1个轻量提醒理由；家长承接：必须明确家长看护/陪同承接；自我约束：不单列自我约束句，优先由家长承接带住。",
    "低年级优先把行为边界写成孩子一听就懂的短句，可直接用“不打人、不推人、不骂人、不起外号”这类表达，不要只写抽象态度词。",
    "属地 guidance：正文可自然带出校门口、路口和接送时慢一点，别挤别抢。；正文可自然带出接送时按约定地点等候，不在门口追跑扎堆。；边界：属地 guidance 只写校门口、路口、临水、人多处、放学路上这类可感知场景，不编造具体河流、道路、景区或小区名。。",
    "时段：当前时点；原因：默认安全提醒；日期：2026-04-14。",
    "业务主干：这次先按 dismissal_1m 的业务 Prompt 主干组织请求，再把推荐主题、属地、天气和学段作为增强槽位补进去。；模板选择依据：前端原始请求更像一句简短提醒，优先按 dismissal_1m 的业务主干编译。。",
    "主主题：fire_emergency_safety；紧迫度：medium。",
    "天气角色：无显式天气角色时，按主主题自然写作；边界：天气只按当前角色写，不抢主主题。",
    "长度目标：120 字附近；默认位形：dismissal_1m。",
    "家长群口吻：像老师在群里临时提醒一句，先说现在最该做的动作；避免：不要铺背景，不要写成正式通知或制度话。",
    "写作口吻：像老师在家长群发的口头提醒，不像正式通知。",
    "输出格式：字段仅限title/body/sections；结构：1个风险 -> 1个动作 -> 1个家长提醒；必显信号：称呼、时段、主主题；正文只保留：一句轻量时间锚点、一个主风险、1到3个立即动作、一句家校协同提醒；仅进metadata/slots/audit：secondaryWatchlist、recommendationBoundaryAudit、公开求助电话、长政策依据、动态事实证据描述；禁区：正式通知腔、栏目名、公文式套话；最多1个sections；当前sectionKinds：title、action_list；默认位形：dismissal_1m。",
    "禁止：现将有关事项通知如下、请各位家长认真学习并严格执行、根据学校工作安排。"
  ],
  "promptContainsExpectedBackbone": true,
  "promptContainsAssetBanner": true,
  "promptContainsSummaryField": true,
  "promptContainsGuardrailLine": true,
  "promptOnlySummaryReplacement": false,
  "assetFileMatched": true
}
```

#### 实际生成全文
```text
消防安全提醒
近期天气干燥，孩子在家或在校要注意用电用火安全。不玩火，不乱碰插座和电器；闻到烟味或看到火情先离开，再告诉老师或家长。请家长顺手转给孩子听，一起守护平安。
```

