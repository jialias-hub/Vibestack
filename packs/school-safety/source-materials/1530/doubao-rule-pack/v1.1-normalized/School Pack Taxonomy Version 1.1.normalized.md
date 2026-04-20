> 规范化接收说明
> 1. 本文件仅作为规则接收层材料，不可直接作为运行时正式规则。
> 2. 文中出现的属地城市、省级区域、属地区县、重点水域等均视为可替换样例，不是固定字段。
> 3. `referenceExample`、`teacherLeadPoints`、`expressionFocus`、`draftCheckHints` 等字段只表示生成参考方向，不表示最终文案必须逐字采用。
> 4. 运行时只能读取后续编译后的正式 Pack，不得直接读取本材料。

# School Pack Taxonomy Version 1.1

---

## 文件1：school-pack-taxonomy.v1.1.json

```JSON

{
  "schemaVersion": "school_pack_taxonomy_v1.1",
  "themeAliasMap": [
    {
      "themeId": "traffic_safety",
      "themeCode": "T01",
      "themeNameCn": "交通安全"
    },
    {
      "themeId": "fire_safety",
      "themeCode": "T02",
      "themeNameCn": "消防安全"
    },
    {
      "themeId": "drowning_prevention",
      "themeCode": "T03",
      "themeNameCn": "防溺水安全"
    },
    {
      "themeId": "bullying_prevention",
      "themeCode": "T04",
      "themeNameCn": "防欺凌安全"
    },
    {
      "themeId": "food_safety",
      "themeCode": "T05",
      "themeNameCn": "食品安全"
    },
    {
      "themeId": "cyber_safety",
      "themeCode": "T06",
      "themeNameCn": "网络安全"
    },
    {
      "themeId": "disaster_prevention",
      "themeCode": "T07",
      "themeNameCn": "防灾减灾"
    },
    {
      "themeId": "national_security",
      "themeCode": "T08",
      "themeNameCn": "国家安全教育"
    },
    {
      "themeId": "mental_health",
      "themeCode": "T09",
      "themeNameCn": "心理健康"
    },
    {
      "themeId": "home_safety",
      "themeCode": "T10",
      "themeNameCn": "居家安全"
    }
  ],
  "packKinds": [
    {
      "id": "dismissal_1m",
      "name": "每日放学1分钟安全提醒",
      "description": "每日放学前开展的1分钟碎片化高频安全提醒，单主题单场景强聚焦"
    },
    {
      "id": "weekly_5m",
      "name": "每周放学5分钟安全教育",
      "description": "每周放学前开展的5分钟系统性周度安全总结教育，单核心主题多关联场景"
    },
    {
      "id": "holiday_30m",
      "name": "节假日前30分钟专题安全教育",
      "description": "法定节假日前开展的30分钟全场景深度专题安全教育，核心主题+关联主题全覆盖"
    }
  ],
  "deliveryModes": [
    {
      "id": "student_oral",
      "name": "学生课堂口述版",
      "description": "教师面向学生在校内课堂开展安全教育的口述话术，适配工作日场景"
    },
    {
      "id": "parent_group",
      "name": "家长群发布版",
      "description": "班主任面向学生家长在家校群发布的安全提醒通知，适配周末/节假日场景"
    }
  ],
  "themeCategories": [
    {
      "id": "T01",
      "systemId": "traffic_safety",
      "name": "交通安全",
      "description": "学生上下学、外出出行全场景道路交通安全教育，含步行、骑行、乘车、校园周边交通等"
    },
    {
      "id": "T02",
      "systemId": "fire_safety",
      "name": "消防安全",
      "description": "火灾预防、火场逃生、消防器材使用、森林防火等全场景消防安全教育"
    },
    {
      "id": "T03",
      "systemId": "drowning_prevention",
      "name": "防溺水安全",
      "description": "野外水域风险防范、游泳安全、溺水自救与智慧施救等防溺水专项教育"
    },
    {
      "id": "T04",
      "systemId": "bullying_prevention",
      "name": "防欺凌安全",
      "description": "校园欺凌识别、防范、应对、求助等全流程防欺凌专项教育"
    },
    {
      "id": "T05",
      "systemId": "food_safety",
      "name": "食品安全",
      "description": "饮食卫生、食品选购、食物中毒预防、食源性传染病防控等食品安全教育"
    },
    {
      "id": "T06",
      "systemId": "cyber_safety",
      "name": "网络安全",
      "description": "网络沉迷防范、网络诈骗防范、个人信息保护、网络文明建设等网络安全教育"
    },
    {
      "id": "T07",
      "systemId": "disaster_prevention",
      "name": "防灾减灾",
      "description": "暴雨、台风、雷电、寒潮、地震等自然灾害防范与应急避险专项教育"
    },
    {
      "id": "T08",
      "systemId": "national_security",
      "name": "国家安全教育",
      "description": "国家安全、反恐怖、反邪教、扫黑除恶等国家安全教育专项内容"
    },
    {
      "id": "T09",
      "systemId": "mental_health",
      "name": "心理健康",
      "description": "情绪调节、压力疏导、同伴交往、亲子沟通、心理危机预防等心理健康教育"
    },
    {
      "id": "T10",
      "systemId": "home_safety",
      "name": "居家安全",
      "description": "用电用气、高空防护、异物防范、独自居家安全等居家场景安全教育"
    }
  ],
  "gradeBands": [
    {
      "id": "primary_low",
      "name": "小学低段",
      "gradeRange": "1-3年级",
      "description": "小学1-3年级学生，核心目标为建立基础安全认知与行为习惯"
    },
    {
      "id": "primary_high",
      "name": "小学高段",
      "gradeRange": "4-6年级",
      "description": "小学4-6年级学生，核心目标为强化风险防范意识与自我保护技能"
    },
    {
      "id": "junior_secondary",
      "name": "初中段",
      "gradeRange": "7-9年级",
      "description": "初中7-9年级学生，核心目标为增强法治观念与应急应对能力"
    },
    {
      "id": "senior_secondary",
      "name": "高中段",
      "gradeRange": "10-12年级",
      "description": "高中10-12年级学生，核心目标为强化社会责任与综合应急能力"
    }
  ],
  "dateRoles": [
    {
      "id": "weekday_school_day",
      "name": "工作日在校日",
      "description": "周一至周五法定在校教学日，非节假日"
    },
    {
      "id": "weekend_home_window",
      "name": "周末居家时段",
      "description": "周六、周日非法定节假日时段"
    },
    {
      "id": "pre_holiday_window",
      "name": "节假日前置窗口",
      "description": "法定节假日放假前1-3个在校日"
    },
    {
      "id": "legal_holiday_window",
      "name": "法定节假日时段",
      "description": "国务院发布的法定节假日全时段"
    },
    {
      "id": "special_safety_day_window",
      "name": "固定安全主题日",
      "description": "全国/省市固定安全教育节点当日及前置3个工作日"
    },
    {
      "id": "seasonal_transition_window",
      "name": "季节转换时段",
      "description": "春夏秋冬四季交替的1个月过渡时段，适配季节专属风险"
    }
  ],
  "weatherRoles": [
    {
      "id": "clear_hot",
      "name": "晴热天气",
      "description": "晴天，日最高气温≥30℃，无气象预警"
    },
    {
      "id": "ordinary_cloudy",
      "name": "常规多云",
      "description": "阴天/多云，无极端气温，无气象预警"
    },
    {
      "id": "ordinary_rain",
      "name": "常规降雨",
      "description": "24小时累计降雨量＜10mm，无暴雨预警"
    },
    {
      "id": "heavy_rain_warning",
      "name": "暴雨预警",
      "description": "气象部门发布的暴雨黄色/橙色/红色预警"
    },
    {
      "id": "thunderstorm_warning",
      "name": "雷雨大风预警",
      "description": "气象部门发布的雷电、雷雨大风预警"
    },
    {
      "id": "high_temperature",
      "name": "高温预警",
      "description": "气象部门发布的高温黄色/橙色/红色预警"
    },
    {
      "id": "cold_wave",
      "name": "寒潮预警",
      "description": "气象部门发布的寒潮蓝色/黄色/橙色/红色预警"
    },
    {
      "id": "snow_ice",
      "name": "雨雪冰冻",
      "description": "降雪、冻雨、道路结冰天气及对应气象预警"
    },
    {
      "id": "strong_wind",
      "name": "大风预警",
      "description": "气象部门发布的大风蓝色/黄色/橙色/红色预警"
    },
    {
      "id": "fog_haze",
      "name": "雾霾天气",
      "description": "大雾、霾天气及对应气象预警"
    },
    {
      "id": "typhoon_warning",
      "name": "台风预警",
      "description": "气象部门发布的台风蓝色/黄色/橙色/红色预警"
    }
  ],
  "localityRoles": [
    {
      "id": "waterside_city",
      "name": "临水系城市",
      "description": "境内有江河、水库、湖泊等大面积水域，防溺水为核心安全重点"
    },
    {
      "id": "southern_rainy_city",
      "name": "南方多雨城市",
      "description": "亚热带季风气候，雨季长、降雨量大，防汛防内涝为核心风险"
    },
    {
      "id": "dense_traffic_city",
      "name": "交通密集城市",
      "description": "城区人口密集、车流量大，校园周边交通拥堵为高频风险"
    },
    {
      "id": "mountain_risk_city",
      "name": "山区风险城市",
      "description": "境内多山地丘陵，地质灾害、森林防火为核心安全重点"
    },
    {
      "id": "typhoon_affected_city",
      "name": "台风影响城市",
      "description": "受台风外围或直接影响的城市，台风防御为核心季节性风险"
    },
    {
      "id": "northern_snow_city",
      "name": "北方多雪城市",
      "description": "冬季寒冷多雪，雨雪冰冻、防寒防冻为核心季节性风险"
    },
    {
      "id": "heat_sensitive_city",
      "name": "高温敏感城市",
      "description": "夏季高温持续时间长，防中暑、防溺水为核心季节性风险"
    }
  ],
  "audienceModes": [
    {
      "id": "student",
      "name": "在校学生",
      "description": "安全教育直接受众，对应student_oral交付模式"
    },
    {
      "id": "parent",
      "name": "学生家长",
      "description": "家校协同安全监护责任主体，对应parent_group交付模式"
    }
  ]
}
```

---

## 文件2：school-global-default-policy.v1.1.json

```JSON

{
  "schemaVersion": "school_global_default_policy_v1.1",
  "deliveryModeDefaults": {
    "weekday_school_day": "student_oral",
    "weekend_home_window": "parent_group",
    "pre_holiday_window": "parent_group",
    "legal_holiday_window": "parent_group",
    "special_safety_day_window": "student_oral",
    "seasonal_transition_window": "student_oral",
    "overrideRule": "前端显式传入deliveryMode时，以前端传入值为准，覆盖所有默认规则"
  },
  "overridePriority": [
    "前端显式输入必填字段",
    "法定合规强制规则",
    "特殊天气紧急预警规则",
    "法定节假日/特殊安全日节点规则",
    "属地城市画像规则",
    "年级段适配规则",
    "主题分类规则",
    "scene bundle编译规则",
    "packKind位形规则",
    "全局默认规则"
  ],
  "fieldLevelConflictRules": [
    {
      "ruleId": "FLCR-001",
      "fieldName": "themeCategory",
      "conflictScenario": "天气/日期规则试图切换前端选定的主题",
      "resolution": "前端选定的themeCategory不可被任何系统规则切换、修改，天气/日期仅可增强当前主题内容，不可自动切换主题"
    },
    {
      "ruleId": "FLCR-002",
      "fieldName": "packKind",
      "conflictScenario": "日期节点规则试图自动修改前端选定的packKind",
      "resolution": "前端选定的packKind不可被任何系统规则修改、推断，日期节点仅可增强内容或默认交付对象，不可自动改packKind"
    },
    {
      "ruleId": "FLCR-003",
      "fieldName": "sceneBundle",
      "conflictScenario": "无匹配bundle时试图跨主题匹配",
      "resolution": "无匹配bundle时必须返回缺口或主题内兜底bundle，绝对禁止跨主题匹配"
    },
    {
      "ruleId": "FLCR-004",
      "fieldName": "weatherRole",
      "conflictScenario": "天气规则试图覆盖核心主题内容",
      "resolution": "天气只能增强当前主题的场景适配，不能替换核心主题内容"
    }
  ],
  "singleAuthorityRules": [
    {
      "ruleId": "SAR-001",
      "ruleContent": "packKind仅由前端用户选择决定，系统不得通过日期、场景等任何维度自动推断或修改"
    },
    {
      "ruleId": "SAR-002",
      "ruleContent": "themeCategory仅由前端用户显式选择决定，系统不得自动切换、新增主题，仅可在选定主题内编译scene bundle"
    },
    {
      "ruleId": "SAR-003",
      "ruleContent": "scene bundle仅由系统内部基于规则编译生成，前端不得传入具体sceneId、scene名称"
    },
    {
      "ruleId": "SAR-004",
      "ruleContent": "同一类业务判断仅存在唯一权威规则定义，不得出现两套并行、互相冲突的规则"
    }
  ],
  "frontEndInputContract": {
    "requiredFields": [
      "regionCityCode",
      "grade",
      "packKind",
      "themeCategory",
      "date"
    ],
    "optionalFields": [
      "deliveryMode"
    ],
    "forbiddenFields": [
      "sceneId",
      "sceneName",
      "customSceneRule"
    ],
    "fieldDescription": {
      "regionCityCode": "市级行政区划代码，用于匹配属地城市画像",
      "grade": "学生具体年级，用于匹配对应gradeBand",
      "packKind": "时长规格枚举值，仅支持taxonomy中定义的3类",
      "themeCategory": "大类主题ID，仅支持taxonomy中定义的10类",
      "date": "生成内容的使用日期，格式为YYYY-MM-DD，用于匹配dateRole、节点规则",
      "deliveryMode": "交付模式枚举值，可选，传入则覆盖默认规则"
    }
  }
}
```

---

## 文件3：school-packkind-policy.v2.1.json

```JSON

{
  "schemaVersion": "school_packkind_policy_v2.1",
  "packKindPolicies": [
    {
      "packKind": "dismissal_1m",
      "durationMinutes": 1,
      "objective": "每日高频次、强聚焦的即时安全提醒，强化学生当日核心风险防范意识",
      "themeCountPolicy": {
        "maxThemeCount": 1,
        "minThemeCount": 1,
        "rule": "仅允许1个前端选定的大类主题，绝对禁止多主题拼盘"
      },
      "sceneCountPolicy": {
        "maxSceneCount": 1,
        "minSceneCount": 1,
        "rule": "仅允许1个主风险场景，禁止多场景并列、无关场景混搭"
      },
      "actionPointPolicy": {
        "maxActionPointCount": 3,
        "minActionPointCount": 1,
        "rule": "仅允许1-3个与主场景高相关的可落地动作指引点"
      },
      "wordCountPolicy": {
        "student_oral": {
          "min": 120,
          "max": 180
        },
        "parent_group": {
          "min": 150,
          "max": 220
        }
      },
      "requiredModules": [
        "核心风险提醒",
        "可落地动作指引"
      ],
      "forbiddenModules": [
        "多主题串联",
        "背景科普",
        "案例详解",
        "政策解读",
        "非相关风险提醒"
      ],
      "tonePolicy": {
        "coreRule": "简短直白、指令清晰、强提醒属性，贴合对应年级段认知水平"
      },
      "deliveryModeCompatibility": [
        "student_oral",
        "parent_group"
      ],
      "validationHints": [
        "口语化宣讲时长需控制在60秒±10秒",
        "不得出现与选定主题无关的内容"
      ]
    },
    {
      "packKind": "weekly_5m",
      "durationMinutes": 5,
      "objective": "每周系统性、复盘式的专题安全总结，覆盖周度高频风险，强化学生系统性防范能力",
      "themeCountPolicy": {
        "maxThemeCount": 1,
        "minThemeCount": 1,
        "rule": "仅允许1个前端选定的核心大类主题，禁止跨不相关主题混搭"
      },
      "sceneCountPolicy": {
        "maxSceneCount": 3,
        "minSceneCount": 2,
        "rule": "允许2-3个与核心主题高关联的细分风险场景"
      },
      "actionPointPolicy": {
        "maxActionPointCount": 4,
        "minActionPointCount": 2,
        "rule": "每个场景配套2-4个可落地动作指引点"
      },
      "wordCountPolicy": {
        "student_oral": {
          "min": 400,
          "max": 600
        },
        "parent_group": {
          "min": 350,
          "max": 550
        }
      },
      "requiredModules": [
        "核心主题引入",
        "分场景风险说明",
        "可落地动作指引",
        "总结强调"
      ],
      "forbiddenModules": [
        "跨不相关大类主题",
        "冗长政策解读",
        "非必要背景科普",
        "极端负面案例详解"
      ],
      "tonePolicy": {
        "coreRule": "逻辑清晰、引导性强、结构完整，贴合对应年级段认知水平"
      },
      "deliveryModeCompatibility": [
        "student_oral",
        "parent_group"
      ],
      "validationHints": [
        "口语化宣讲时长需控制在5分钟±30秒",
        "场景之间需逻辑连贯，无跳跃"
      ]
    },
    {
      "packKind": "holiday_30m",
      "durationMinutes": 30,
      "objective": "节假日全场景、深度化的专题安全教育，覆盖假期全周期风险，明确家校协同责任",
      "themeCountPolicy": {
        "maxThemeCount": 6,
        "minThemeCount": 1,
        "rule": "以1个前端选定的主题为核心，可延伸不超过5个强关联大类主题，禁止无逻辑主题堆砌"
      },
      "sceneCountPolicy": {
        "maxSceneCount": 8,
        "minSceneCount": 5,
        "rule": "覆盖5-8个与主题强关联的细分风险场景"
      },
      "actionPointPolicy": {
        "maxActionPointCount": 6,
        "minActionPointCount": 3,
        "rule": "每个场景配套3-6个可落地动作指引+应急处置方法"
      },
      "wordCountPolicy": {
        "student_oral": {
          "min": 2500,
          "max": 3500
        },
        "parent_group": {
          "min": 2000,
          "max": 3000
        }
      },
      "requiredModules": [
        "专题主题导入",
        "分模块场景讲解",
        "风险科普+规范动作",
        "应急处置方法",
        "属地案例参考",
        "家校协同要求",
        "总结倡议"
      ],
      "forbiddenModules": [
        "与假期场景无关的内容",
        "超出年段认知的专业术语",
        "血腥恐怖的案例描述",
        "无逻辑的主题堆砌"
      ],
      "tonePolicy": {
        "coreRule": "严谨全面、深度适配、兼具实用性与教育性，贴合对应年级段认知水平"
      },
      "deliveryModeCompatibility": [
        "student_oral",
        "parent_group"
      ],
      "validationHints": [
        "宣讲时长需控制在30分钟±2分钟",
        "模块结构清晰，逻辑连贯，覆盖假期全场景风险"
      ]
    }
  ]
}
```

---

## 文件4：[school-scene-bundle-coverage-matrix.v1.1.md](school-scene-bundle-coverage-matrix.v1.1.md)

|主题ID|主题名称|dismissal_1m||weekly_5m||holiday_30m||
|---|---|---|---|---|---|---|---|
|||student_oral|parent_group|student_oral|parent_group|student_oral|parent_group|
|T01|交通安全|✅ 已有|✅ 已有|✅ 已有|✅ 已有|⏳ 待补|⏳ 待补|
|T02|消防安全|⏳ 待补|⏳ 待补|✅ 已有|⏳ 待补|⏳ 待补|⏳ 待补|
|T03|防溺水安全|✅ 已有|⏳ 待补|⏳ 待补|⏳ 待补|✅ 已有|✅ 已有|
|T04|防欺凌安全|⏳ 待补|⏳ 待补|✅ 已有|⏳ 待补|⏳ 待补|⏳ 待补|
|T05|食品安全|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|
|T06|网络安全|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|
|T07|防灾减灾|✅ 已有|⏳ 待补|⏳ 待补|⏳ 待补|⏳ 待补|⏳ 待补|
|T08|国家安全教育|✅ 已有|⏳ 待补|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|
|T09|心理健康|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|❌ 缺失|
|T10|居家安全|⏳ 待补|✅ 已有|⏳ 待补|✅ 已有|⏳ 待补|⏳ 待补|
**图例说明：**

- ✅ 已有：当前规则库已覆盖该组合

- ⏳ 待补：已有部分条目，需补全全量场景

- ❌ 缺失：当前规则库完全缺失该组合

---

## 文件5：school-expression-contract.v2.1.json

```JSON

{
  "schemaVersion": "school_expression_contract_v2.1",
  "expressionContracts": [
    {
      "contractId": "EC-1M-STU-PRIMARY_LOW",
      "packKinds": ["dismissal_1m"],
      "deliveryModes": ["student_oral"],
      "gradeBands": ["primary_low"],
      "targetWordRange": {
        "min": 120,
        "max": 180
      },
      "openingPolicy": {
        "required": true,
        "format": "亲切问候+直接点明核心安全主题",
        "referenceExample": "同学们，放学时间到啦，今天我们要提醒的安全主题是："
      },
      "structurePolicy": {
        "requiredStructure": [
          "开场问候",
          "核心风险提醒",
          "1-3个动作指令",
          "收尾强调"
        ],
        "forbiddenStructure": [
          "多主题分段",
          "案例讲解",
          "背景科普"
        ]
      },
      "tonePolicy": {
        "requiredTraits": [
          "童趣化",
          "短句为主",
          "肯定式指令",
          "无复杂长句",
          "无负面恐吓表述"
        ],
        "forbiddenTraits": [
          "书面化公文语气",
          "说教式表述",
          "复杂专业术语"
        ]
      },
      "sentencePolicy": {
        "maxSentenceLength": 15,
        "requiredSentenceType": [
          "祈使句",
          "短句"
        ],
        "forbiddenSentenceType": [
          "复合长句",
          "反问句",
          "书面化长句"
        ]
      },
      "closurePolicy": {
        "required": true,
        "format": "重复核心要求+平安祝福",
        "referenceExample": "请同学们一定要牢记，祝大家平平安安回家！"
      },
      "forbiddenExpressions": [
        "家长监护责任",
        "血腥恐怖描述",
        "复杂应急术语",
        "与主题无关的内容"
      ],
      "requiredExpressionTraits": [
        "第二人称面向学生",
        "可直接口头宣讲",
        "指令清晰可执行",
        "贴合低龄学生认知"
      ],
      "sourceEvidenceRefs": [
        {
          "fileName": "《生命安全与健康教育进中小学课程教材指南》",
          "issuingUnit": "教育部",
          "publishTime": "2021年",
          "sourceLink": "http://www.moe.gov.cn/srcsite/A26/s8001/202108/t20210824_554988.html",
          "manuallyConfirmed": true,
          "confidence": 95
        }
      ]
    },
    {
      "contractId": "EC-1M-STU-PRIMARY_HIGH",
      "packKinds": ["dismissal_1m"],
      "deliveryModes": ["student_oral"],
      "gradeBands": ["primary_high"],
      "targetWordRange": {
        "min": 120,
        "max": 180
      },
      "openingPolicy": {
        "required": true,
        "format": "直接点明主题+安全提醒引入",
        "referenceExample": "同学们，放学前我们进行今日1分钟安全提醒，今天的主题是："
      },
      "structurePolicy": {
        "requiredStructure": [
          "开场引入",
          "核心风险提醒",
          "1-3个动作指引",
          "总结强调"
        ],
        "forbiddenStructure": [
          "多主题串联",
          "案例详解",
          "政策解读"
        ]
      },
      "tonePolicy": {
        "requiredTraits": [
          "直白清晰",
          "引导性强",
          "平等沟通",
          "无说教式表述"
        ],
        "forbiddenTraits": [
          "低龄化童趣表述",
          "书面化公文语气",
          "恐吓式表述"
        ]
      },
      "sentencePolicy": {
        "maxSentenceLength": 20,
        "requiredSentenceType": [
          "陈述句",
          "祈使句"
        ],
        "forbiddenSentenceType": [
          "复杂复合长句",
          "口语化网络用语"
        ]
      },
      "closurePolicy": {
        "required": true,
        "format": "核心要求重复+平安提醒",
        "referenceExample": "请大家一定要牢记这些要求，平安上下学。"
      },
      "forbiddenExpressions": [
        "家长监护责任",
        "极端负面案例",
        "与主题无关的内容"
      ],
      "requiredExpressionTraits": [
        "第二人称面向学生",
        "可直接课堂宣讲",
        "动作指引可落地",
        "贴合小学高段认知"
      ],
      "sourceEvidenceRefs": [
        {
          "fileName": "《中小学公共安全教育指导纲要》",
          "issuingUnit": "国务院办公厅",
          "publishTime": "2007年",
          "sourceLink": "http://www.gov.cn/zwgk/2007-03/01/content_540180.htm",
          "manuallyConfirmed": true,
          "confidence": 95
        }
      ]
    },
    {
      "contractId": "EC-1M-PAR-ALL",
      "packKinds": ["dismissal_1m"],
      "deliveryModes": ["parent_group"],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "targetWordRange": {
        "min": 150,
        "max": 220
      },
      "openingPolicy": {
        "required": true,
        "format": "规范称呼+安全提醒主题点明",
        "referenceExample": "各位家长朋友：您好！今日安全提醒如下："
      },
      "structurePolicy": {
        "requiredStructure": [
          "称呼问候",
          "核心安全提醒",
          "1-3个监护责任要点",
          "致谢收尾"
        ],
        "forbiddenStructure": [
          "多主题分段",
          "政策解读",
          "案例详解"
        ]
      },
      "tonePolicy": {
        "requiredTraits": [
          "正式严谨",
          "温和礼貌",
          "责任明确",
          "无营销性内容"
        ],
        "forbiddenTraits": [
          "口语化网络用语",
          "命令式语气",
          "说教式表述"
        ]
      },
      "sentencePolicy": {
        "maxSentenceLength": 30,
        "requiredSentenceType": [
          "陈述句",
          "礼貌祈使句"
        ],
        "forbiddenSentenceType": [
          "面向学生的课堂指令句",
          "复杂长句"
        ]
      },
      "closurePolicy": {
        "required": true,
        "format": "家校协同倡议+致谢",
        "referenceExample": "感谢您的配合，让我们共同守护孩子的平安健康！"
      },
      "forbiddenExpressions": [
        "面向学生的课堂指令",
        "学生隐私相关内容",
        "与安全教育无关的内容",
        "负面恐吓式表述"
      ],
      "requiredExpressionTraits": [
        "第二人称面向家长",
        "明确监护责任主体",
        "符合家校群发布规范",
        "可直接复制转发"
      ],
      "sourceEvidenceRefs": [
        {
          "fileName": "《中小学家校协同安全教育规范》",
          "issuingUnit": "省级教育行政部门",
          "publishTime": "2023年",
          "sourceLink": "附件：省级区域中小学家校协同安全教育规范.pdf",
          "manuallyConfirmed": true,
          "confidence": 90
        }
      ]
    },
    {
      "contractId": "EC-5M-STU-JUNIOR_SECONDARY",
      "packKinds": ["weekly_5m"],
      "deliveryModes": ["student_oral"],
      "gradeBands": ["junior_secondary"],
      "targetWordRange": {
        "min": 450,
        "max": 600
      },
      "openingPolicy": {
        "required": true,
        "format": "主题引入+周度安全总结开场",
        "referenceExample": "同学们，今天我们进行本周5分钟安全教育，本周的核心主题是："
      },
      "structurePolicy": {
        "requiredStructure": [
          "开场主题引入",
          "核心风险说明",
          "分场景动作指引",
          "案例参考",
          "总结强调"
        ],
        "forbiddenStructure": [
          "跨不相关主题",
          "冗长政策解读",
          "无逻辑场景堆砌"
        ]
      },
      "tonePolicy": {
        "requiredTraits": [
          "平等理性",
          "逻辑清晰",
          "强调责任意识",
          "无说教式表述"
        ],
        "forbiddenTraits": [
          "低龄化童趣表述",
          "命令式语气",
          "极端负面表述"
        ]
      },
      "sentencePolicy": {
        "maxSentenceLength": 35,
        "requiredSentenceType": [
          "陈述句",
          "逻辑递进句"
        ],
        "forbiddenSentenceType": [
          "口语化网络用语",
          "复杂法律条文长句"
        ]
      },
      "closurePolicy": {
        "required": true,
        "format": "核心准则总结+平安倡议",
        "referenceExample": "希望同学们牢记以上安全要求，提高防范意识，平安度过每一天。"
      },
      "forbiddenExpressions": [
        "家长监护责任主体表述",
        "血腥恐怖案例描述",
        "与主题无关的内容"
      ],
      "requiredExpressionTraits": [
        "第二人称面向学生",
        "可直接课堂宣讲",
        "逻辑连贯结构完整",
        "贴合初中段认知水平"
      ],
      "sourceEvidenceRefs": [
        {
          "fileName": "《中小学公共安全教育指导纲要》",
          "issuingUnit": "国务院办公厅",
          "publishTime": "2007年",
          "sourceLink": "http://www.gov.cn/zwgk/2007-03/01/content_540180.htm",
          "manuallyConfirmed": true,
          "confidence": 95
        }
      ]
    },
    {
      "contractId": "EC-30M-PAR-ALL",
      "packKinds": ["holiday_30m"],
      "deliveryModes": ["parent_group"],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "targetWordRange": {
        "min": 2000,
        "max": 3000
      },
      "openingPolicy": {
        "required": true,
        "format": "规范称呼+假期专题安全教育说明",
        "referenceExample": "各位家长朋友：您好！即将迎来XX假期，为切实守护孩子假期安全，做好家校协同防护，现将假期安全核心要求告知如下："
      },
      "structurePolicy": {
        "requiredStructure": [
          "称呼与开场说明",
          "假期安全总体要求",
          "分模块分场景风险提示",
          "家长监护核心责任",
          "应急处置方法指引",
          "家校协同要求",
          "平安倡议与致谢收尾"
        ],
        "forbiddenStructure": [
          "无逻辑主题堆砌",
          "面向学生的课堂指令分段",
          "与假期无关的内容"
        ]
      },
      "tonePolicy": {
        "requiredTraits": [
          "正式严谨",
          "全面细致",
          "责任明确",
          "温和礼貌",
          "无煽动性内容"
        ],
        "forbiddenTraits": [
          "口语化网络用语",
          "命令式语气",
          "恐吓式表述"
        ]
      },
      "sentencePolicy": {
        "maxSentenceLength": 40,
        "requiredSentenceType": [
          "陈述句",
          "规范祈使句"
        ],
        "forbiddenSentenceType": [
          "面向学生的课堂指令句",
          "碎片化短句"
        ]
      },
      "closurePolicy": {
        "required": true,
        "format": "假期平安倡议+家校协同致谢+假期祝福",
        "referenceExample": "孩子的平安健康是我们共同的心愿，感谢您的理解与配合，祝大家度过一个平安、愉快的假期！"
      },
      "forbiddenExpressions": [
        "面向学生的课堂指令",
        "学生隐私相关内容",
        "与假期安全教育无关的内容",
        "血腥恐怖案例描述"
      ],
      "requiredExpressionTraits": [
        "第二人称面向家长",
        "明确家长监护首要责任",
        "覆盖假期全场景风险",
        "符合家校群正式发布规范",
        "可直接复制转发"
      ],
      "sourceEvidenceRefs": [
        {
          "fileName": "《教育部假期安全教育专项工作通知》",
          "issuingUnit": "教育部基础教育司",
          "publishTime": "2024年",
          "sourceLink": "附件：教育部关于做好2024年中小学假期安全工作的通知.pdf",
          "manuallyConfirmed": true,
          "confidence": 90
        }
      ]
    }
  ]
}
```

---

## 文件6：school-draft-check-matrix.v2.1.json

```JSON

{
  "schemaVersion": "school_draft_check_matrix_v2.1",
  "checkMatrix": [
    {
      "matrixId": "CHECK-1M-001",
      "packKinds": ["dismissal_1m"],
      "deliveryModes": [
        "student_oral",
        "parent_group"
      ],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "requiredModules": [
        "核心风险提醒",
        "动作指引/监护责任要点"
      ],
      "requiredSemantics": [
        "与前端选定主题强相关",
        "单主题单场景核心内容"
      ],
      "actionPointLimit": {
        "maxCount": 3,
        "minCount": 1,
        "violationRule": "动作点数量超出1-3个范围，判定为动作点超限违规"
      },
      "themeBoundaryPolicy": {
        "maxThemeCount": 1,
        "violationRule": "出现2个及以上不相关大类主题内容，判定为多主题拼盘违规"
      },
      "weatherFitPolicy": {
        "violationRule": "适用天气角色为非普通天气时，内容未体现对应天气的核心风险与适配内容，判定为天气介入缺失违规"
      },
      "localityFitPolicy": {
        "violationRule": "内容未匹配属地城市画像对应的核心风险标签，判定为属地适配缺失违规"
      },
      "dateNodePolicy": {
        "violationRule": "节点前置生成内容出现“今天是XX安全日/节日”的错误表述，判定为节点表述错误违规；特殊安全日窗口未体现对应节点核心内容，判定为节点内容缺失违规"
      },
      "toneFitPolicy": {
        "violationRule": "语气未匹配对应年级段、交付模式的规范要求，判定为语气不匹配违规"
      },
      "issueTypes": [
        "theme_count_exceeded",
        "scene_count_exceeded",
        "action_point_limit_exceeded",
        "weather_role_missing",
        "locality_role_missing",
        "date_node_misstatement",
        "grade_tone_mismatch"
      ]
    },
    {
      "matrixId": "CHECK-5M-001",
      "packKinds": ["weekly_5m"],
      "deliveryModes": [
        "student_oral",
        "parent_group"
      ],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "requiredModules": [
        "主题引入",
        "分场景风险说明",
        "动作指引/监护责任要点",
        "总结强调"
      ],
      "requiredSemantics": [
        "与前端选定核心主题强相关",
        "场景之间逻辑连贯"
      ],
      "actionPointLimit": {
        "maxCountPerScene": 4,
        "minCountPerScene": 2,
        "violationRule": "单场景动作点数量超出2-4个范围，判定为动作点超限违规"
      },
      "themeBoundaryPolicy": {
        "maxThemeCount": 1,
        "violationRule": "出现跨不相关大类主题的内容，判定为主题边界违规"
      },
      "weatherFitPolicy": {
        "violationRule": "适用天气角色为非普通天气时，内容未体现对应天气的核心风险与适配内容，判定为天气介入缺失违规"
      },
      "localityFitPolicy": {
        "violationRule": "内容未匹配属地城市画像对应的核心风险标签，判定为属地适配缺失违规"
      },
      "dateNodePolicy": {
        "violationRule": "节点前置生成内容出现“今天是XX安全日/节日”的错误表述，判定为节点表述错误违规；特殊安全日窗口未体现对应节点核心内容，判定为节点内容缺失违规"
      },
      "toneFitPolicy": {
        "violationRule": "语气未匹配对应年级段、交付模式的规范要求，判定为语气不匹配违规"
      },
      "issueTypes": [
        "theme_count_exceeded",
        "scene_count_exceeded",
        "action_point_limit_exceeded",
        "weather_role_missing",
        "locality_role_missing",
        "date_node_misstatement",
        "grade_tone_mismatch"
      ]
    },
    {
      "matrixId": "CHECK-30M-001",
      "packKinds": ["holiday_30m"],
      "deliveryModes": [
        "student_oral",
        "parent_group"
      ],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "requiredModules": [
        "主题导入",
        "分模块场景讲解",
        "风险科普+动作指引",
        "应急处置方法",
        "家校协同要求",
        "总结倡议"
      ],
      "requiredSemantics": [
        "核心主题与前端选定主题一致",
        "关联主题与核心主题强相关",
        "覆盖对应场景全周期风险"
      ],
      "actionPointLimit": {
        "maxCountPerScene": 6,
        "minCountPerScene": 3,
        "violationRule": "单场景动作点数量超出3-6个范围，判定为动作点超限违规"
      },
      "themeBoundaryPolicy": {
        "maxThemeCount": 6,
        "violationRule": "关联主题数量超过5个，或出现与核心主题无关联的主题内容，判定为主题边界违规"
      },
      "weatherFitPolicy": {
        "violationRule": "适用天气角色为非普通天气时，内容未体现对应天气的核心风险与适配内容，判定为天气介入缺失违规"
      },
      "localityFitPolicy": {
        "violationRule": "内容未匹配属地城市画像对应的核心风险标签，判定为属地适配缺失违规"
      },
      "dateNodePolicy": {
        "violationRule": "未体现对应假期的核心安全要求，判定为节点内容缺失违规；出现与假期场景无关的内容，判定为内容边界违规"
      },
      "toneFitPolicy": {
        "violationRule": "语气未匹配对应年级段、交付模式的规范要求，判定为语气不匹配违规"
      },
      "issueTypes": [
        "theme_count_exceeded",
        "scene_count_exceeded",
        "action_point_limit_exceeded",
        "weather_role_missing",
        "locality_role_missing",
        "date_node_misstatement",
        "grade_tone_mismatch"
      ]
    },
    {
      "matrixId": "CHECK-DELIVERY-001",
      "packKinds": [
        "dismissal_1m",
        "weekly_5m",
        "holiday_30m"
      ],
      "deliveryModes": ["student_oral"],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "requiredModules": [
        "面向学生的宣讲内容",
        "教师引导动作"
      ],
      "requiredSemantics": [
        "第二人称面向学生",
        "课堂宣讲适配内容"
      ],
      "actionPointLimit": {},
      "themeBoundaryPolicy": {},
      "weatherFitPolicy": {},
      "localityFitPolicy": {},
      "dateNodePolicy": {},
      "toneFitPolicy": {},
      "violationRule": "内容中出现面向家长的监护责任主体表述、家校群通知话术，判定为学生稿/家长稿错位违规",
      "issueTypes": [
        "delivery_mode_mismatch"
      ]
    },
    {
      "matrixId": "CHECK-DELIVERY-002",
      "packKinds": [
        "dismissal_1m",
        "weekly_5m",
        "holiday_30m"
      ],
      "deliveryModes": ["parent_group"],
      "gradeBands": [
        "primary_low",
        "primary_high",
        "junior_secondary",
        "senior_secondary"
      ],
      "requiredModules": [
        "面向家长的通知内容",
        "监护责任明确"
      ],
      "requiredSemantics": [
        "第二人称面向家长",
        "家校群发布适配内容"
      ],
      "actionPointLimit": {},
      "themeBoundaryPolicy": {},
      "weatherFitPolicy": {},
      "localityFitPolicy": {},
      "dateNodePolicy": {},
      "toneFitPolicy": {},
      "violationRule": "内容中出现面向学生的课堂指令、教师宣讲话术，判定为家长稿/学生稿错位违规",
      "issueTypes": [
        "delivery_mode_mismatch"
      ]
    }
  ]
}
```

---

## 文件7：school-city-profile-map.v1.1.json

```JSON

{
  "schemaVersion": "school_city_profile_map_v1.1",
  "cityProfiles": [
    {
      "provinceCode": "330000",
      "cityCode": "330100",
      "provinceName": "省级区域",
      "cityName": "属地城市",
      "localityRoles": [
        "waterside_city",
        "southern_rainy_city",
        "dense_traffic_city",
        "typhoon_affected_city",
        "heat_sensitive_city",
        "mountain_risk_city"
      ],
      "climateTags": [
        "亚热带季风气候",
        "6-7月梅雨季节",
        "7-9月台风季",
        "夏季高温多雨",
        "冬季低温少雨"
      ],
      "commonRiskTags": [
        "重点水域流域防溺水",
        "城市内涝",
        "西部山区地质灾害",
        "校园周边交通拥堵",
        "梅雨季节防汛",
        "台风季防灾避险"
      ],
      "weatherSensitivity": [
        "typhoon_warning",
        "heavy_rain_warning",
        "thunderstorm_warning",
        "high_temperature",
        "cold_wave",
        "strong_wind"
      ],
      "seasonalKeyThemes": {
        "3-5月": [
          "T01",
          "T03",
          "T07",
          "T08"
        ],
        "6-8月": [
          "T03",
          "T07",
          "T01",
          "T05"
        ],
        "9-11月": [
          "T01",
          "T02",
          "T06",
          "T07"
        ],
        "12-2月": [
          "T02",
          "T10",
          "T01",
          "T07"
        ]
      },
      "specialSafetyDays": [
        {
          "dayName": "全国中小学生安全教育日",
          "fixedDate": "每年3月最后一个星期一",
          "mandatoryTheme": "全主题覆盖"
        },
        {
          "dayName": "国家安全教育日",
          "fixedDate": "每年4月15日",
          "mandatoryTheme": "T08"
        },
        {
          "dayName": "全国防灾减灾日",
          "fixedDate": "每年5月12日",
          "mandatoryTheme": "T07"
        },
        {
          "dayName": "全国消防安全日",
          "fixedDate": "每年11月9日",
          "mandatoryTheme": "T02"
        },
        {
          "dayName": "全国交通安全日",
          "fixedDate": "每年12月2日",
          "mandatoryTheme": "T01"
        }
      ],
      "notes": "属地城市中小学1530安全教育专属市级城市画像，为属地规则编译提供唯一权威依据",
      "sourceEvidenceRefs": [
        {
          "fileName": "《属地城市教育行政部门校园安全教育年度工作部署》",
          "issuingUnit": "属地城市教育行政部门",
          "publishTime": "2024年",
          "sourceLink": "附件：属地城市年度中小学安全教育工作要点.pdf",
          "manuallyConfirmed": true,
          "confidence": 95
        },
        {
          "fileName": "《属地城市灾害性天气公众防御指引》",
          "issuingUnit": "属地城市人民政府",
          "publishTime": "2023年",
          "sourceLink": "附件：属地城市灾害性天气公众防御指引（待替换）",
          "manuallyConfirmed": true,
          "confidence": 95
        }
      ]
    }
  ]
}
```

---

## 文件8：school-rule-governance.v1.1.json

```JSON

{
  "schemaVersion": "school_rule_governance_v1.1",
  "priorityOrder": [
    "前端显式输入必填字段",
    "法定合规强制规则",
    "特殊天气紧急预警规则",
    "法定节假日/特殊安全日节点规则",
    "属地城市画像规则",
    "年级段适配规则",
    "主题分类规则",
    "scene bundle编译规则",
    "packKind位形规则",
    "deliveryMode表达合同规则",
    "全局默认规则"
  ],
  "fieldOverrideRules": [
    {
      "fieldName": "packKind",
      "authority": "仅前端显式输入",
      "overrideRule": "不可被任何系统规则、默认规则覆盖、修改、推断",
      "missingHandle": "必填字段缺失，直接返回缺口报错，禁止系统猜测填充"
    },
    {
      "fieldName": "themeCategory",
      "authority": "仅前端显式输入",
      "overrideRule": "不可被任何系统规则、默认规则覆盖、修改、切换，天气/日期仅可增强内容，不可切换主题",
      "missingHandle": "必填字段缺失，直接返回缺口报错，禁止系统猜测填充"
    },
    {
      "fieldName": "deliveryMode",
      "authority": "前端显式输入>全局默认规则>dateRole推断规则",
      "overrideRule": "前端传入则覆盖所有默认规则，前端未传入则按全局默认规则匹配",
      "missingHandle": "前端未传入时，按日期匹配全局默认规则填充，禁止无依据猜测"
    },
    {
      "fieldName": "sceneBundle",
      "authority": "系统内部规则编译",
      "overrideRule": "仅可基于前端入参、规则包编译生成，前端不可传入、覆盖、修改",
      "missingHandle": "无匹配scene bundle时，返回对应主题通用兜底bundle，禁止跨主题匹配"
    },
    {
      "fieldName": "gradeBand",
      "authority": "前端grade字段映射>全局年级段规则",
      "overrideRule": "基于前端传入的具体年级，映射对应gradeBand，不可被其他规则覆盖",
      "missingHandle": "必填字段缺失，直接返回缺口报错，禁止系统猜测填充"
    },
    {
      "fieldName": "dateRole",
      "authority": "前端date字段映射>全局日期规则",
      "overrideRule": "基于前端传入的日期，映射对应dateRole，不可被其他规则覆盖",
      "missingHandle": "必填字段缺失，直接返回缺口报错，禁止系统猜测填充"
    },
    {
      "fieldName": "localityRole",
      "authority": "前端regionCityCode匹配城市画像>全局属地规则",
      "overrideRule": "基于前端传入的市级编码，匹配对应城市画像的localityRole，不可被其他规则覆盖",
      "missingHandle": "必填字段缺失，直接返回缺口报错，禁止系统猜测填充"
    }
  ],
  "singleAuthorityConstraints": [
    {
      "constraintId": "SAC-001",
      "constraintContent": "dismissal_1m的正式定义唯一来源为school-pack-taxonomy.v1.1.json与school-packkind-policy.v2.1.json，全规则包内不得出现第二套定义",
      "enforcementRule": "任何与该定义冲突的规则自动失效，以权威定义为准"
    },
    {
      "constraintId": "SAC-002",
      "constraintContent": "deliveryMode的默认路由规则唯一来源为school-global-default-policy.v1.1.json，全规则包内不得出现第二套默认规则",
      "enforcementRule": "任何与该规则冲突的内容自动失效，以权威规则为准"
    },
    {
      "constraintId": "SAC-003",
      "constraintContent": "天气介入规则唯一来源为school-scene-bundle-catalog.v1.1.json与school-taxonomy.v1.1.json，全规则包内不得出现第二套介入逻辑",
      "enforcementRule": "任何与该规则冲突的内容自动失效，以权威规则为准"
    },
    {
      "constraintId": "SAC-004",
      "constraintContent": "属地介入规则唯一来源为school-city-profile-map.v1.1.json与school-taxonomy.v1.1.json，全规则包内不得出现第二套属地逻辑",
      "enforcementRule": "任何与该规则冲突的内容自动失效，以权威规则为准"
    },
    {
      "constraintId": "SAC-005",
      "constraintContent": "student_oral与parent_group的双模式规则唯一来源为school-expression-contract.v2.1.json，全规则包内不得出现第二套模式定义",
      "enforcementRule": "任何与该规则冲突的内容自动失效，以权威规则为准"
    },
    {
      "constraintId": "SAC-006",
      "constraintContent": "内容验收规则唯一来源为school-draft-check-matrix.v2.1.json，全规则包内不得出现第二套校验标准",
      "enforcementRule": "任何与该规则冲突的内容自动失效，以权威规则为准"
    }
  ],
  "conflictFallbackRules": [
    {
      "fallbackId": "CF-001",
      "scenario": "同优先级规则出现内容冲突",
      "handleRule": "取更严格、更贴合合规要求、更适配属地场景的规则生效，禁止同时执行两套冲突规则"
    },
    {
      "fallbackId": "CF-002",
      "scenario": "无匹配scene bundle规则",
      "handleRule": "返回对应主题、packKind、deliveryMode的通用兜底bundle，禁止跨主题、跨packKind匹配"
    },
    {
      "fallbackId": "CF-003",
      "scenario": "无匹配城市画像的属地规则",
      "handleRule": "按全国通用规则执行，禁止无依据填充属地标签"
    },
    {
      "fallbackId": "CF-004",
      "scenario": "官方政策文件更新导致规则冲突",
      "handleRule": "以最新发布的官方文件为准，暂停执行冲突旧规则，同步启动规则包迭代更新"
    },
    {
      "fallbackId": "CF-005",
      "scenario": "规则未覆盖的边界场景",
      "handleRule": "按「合规优先、安全第一、属地适配」的原则执行兜底处理，禁止生成无规则依据的内容，同步记录缺口待规则迭代补全"
    }
  ]
}
```

---

## 关于是否可以开始转代码的回复

**可以开始，但请严格按以下范围执行：**

✅ **可以开始做的部分：**

1. JSON Schema 定义与校验

2. 规则资产目录结构搭建

3. 导入校验脚本（字段规范检查、主题ID映射检查、单一权威检查、覆盖矩阵检查）

4. 前端入参接收层

5. 规则资产解析与加载模块

6. 基础字段映射逻辑（grade→gradeBand, date→dateRole, cityCode→localityRole）

❌ **暂时不要做的部分：**

1. 不要把这版直接作为正式规则内容接入运行时生产环境

2. 不要实现完整的scene bundle编译逻辑（因为覆盖矩阵还有大量缺失）

3. 不要实现内容生成的最终输出逻辑

4. 不要替换现有的生产规则

**建议的开发路径：**

1. 先做Schema和校验层，确保后续规则资产的格式正确

2. 同时继续补全scene bundle覆盖矩阵中的缺失条目

3. 待全量规则资产补全并通过校验后，再接入运行时测试

4. 测试通过后，再考虑替换生产规则
> （注：文档部分内容可能由 AI 生成）
