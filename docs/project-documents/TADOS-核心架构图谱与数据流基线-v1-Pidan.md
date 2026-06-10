# TAD OS 核心架构图谱与数据流基线 v1

作者：Pidan  
时间：2026-04-21

## 1. 文档目的

这份文档用于固定 `TAD OS` 当前阶段最核心的架构图、结构图、技术分层图、流程图。

它解决两件事：

- 统一团队对 `TAD OS` 的系统认知；
- 给后续所有任务提供共同的架构参照，避免基线继续跑偏。

当前上位判断保持不变：

- `TAD OS` 是可信内容生成主链；
- `School Safety` 是当前试点 Pack，不是系统主语；
- 主链必须保持 `pack-neutral`；
- 业务知识、业务表达、业务修补合同只能留在建包期产物或 `packs/*` 中。

## 2. TAD OS 完整模块图

```mermaid
flowchart TB
  subgraph Input["外部输入层"]
    U["用户 / 前端业务请求"]
    K1["领域文档"]
    K2["专家经验"]
    K3["历史案例"]
    K4["法规 / 标准 / 业务规范"]
    F1["运行反馈 / 失败样本"]
  end

  subgraph BuildTime["建包期：从知识到 Pack"]
    DKB["DKB<br/>Domain Knowledge Base<br/>领域知识库"]
    PDE["PDE<br/>Pack Decision Engine<br/>Pack 决策引擎"]
    DPF["DPF<br/>Domain Pack Factory<br/>领域 Pack 工厂"]
    Review["Pack Review<br/>人工 / 自动审核"]
    EvalBuild["Pack Evaluation<br/>建包期评测"]
  end

  subgraph PackLayer["Pack 层"]
    Registry["Pack Registry<br/>Pack 注册表"]
    Contract["Pack Contract<br/>能力声明 / 输入输出合同"]
    PackA["School Safety Pack"]
    PackB["Legal Draft Pack"]
    PackC["Medical Content Pack"]
    PackN["Other Domain Packs"]
  end

  subgraph RequestTime["请求期：从需求到可信生成"]
    PMA["PMA<br/>Pack 匹配与请求适配"]
    ActiveCtx["Active Pack Runtime Context"]
    TR["TR<br/>Trusted Runtime"]
    Router["LLM Node Router"]
    Checker["Draft Checker"]
    Repair["Repair Builder"]
    Output["可信内容输出"]
  end

  subgraph Governance["治理与运营层"]
    Trace["Runtime Trace"]
    EvalRuntime["Runtime Evaluation"]
    FailureReview["Failure Review"]
    Ops["Pack Ops"]
  end

  K1 --> DKB
  K2 --> DKB
  K3 --> DKB
  K4 --> DKB
  F1 --> DKB

  DKB --> PDE
  PDE --> DPF
  DPF --> Review
  Review --> EvalBuild
  EvalBuild --> Registry

  Registry --> Contract
  Contract --> PackA
  Contract --> PackB
  Contract --> PackC
  Contract --> PackN

  U --> PMA
  Registry --> PMA
  PMA --> ActiveCtx
  ActiveCtx --> TR
  TR --> Router
  Router --> Checker
  Checker --> Repair
  Repair --> Output
  Checker --> Output

  TR --> Trace
  Trace --> EvalRuntime
  EvalRuntime --> FailureReview
  FailureReview --> DKB
  EvalRuntime --> Ops
  Ops --> Registry
```

## 3. 三条主链总览

```mermaid
flowchart LR
  A["建包期主链<br/>DKB -> PDE -> DPF -> Pack Registry"] --> B["请求期主链<br/>User Request -> PMA -> Active Pack -> TR"]
  B --> C["反馈闭环<br/>Runtime Trace -> Evaluation -> Failure Review -> DKB"]
```

说明：

- 建包期解决“知识如何形成可运行 Pack”；
- 请求期解决“当前请求如何匹配正确 Pack 并可信执行”；
- 反馈闭环解决“失败和低质量输出如何回到系统形成下一轮能力”。

## 4. 建包期数据流图

```mermaid
sequenceDiagram
  autonumber
  participant Knowledge as 领域知识来源
  participant DKB as DKB
  participant PDE as PDE
  participant DPF as DPF
  participant Review as Review/Eval
  participant Registry as Pack Registry

  Knowledge->>DKB: 输入文档、规则、案例、失败样本
  DKB->>PDE: 提供结构化知识、证据、索引结果
  PDE->>PDE: 抽取主题、风险、受众、规则、失败条件
  PDE->>DPF: 输出 Pack 决策草案与合同草案
  DPF->>DPF: 编译 manifest、adapter、compiler、policy、eval cases
  DPF->>Review: 提交评测与审核
  Review->>Registry: 通过后注册 Pack 版本与能力
```

## 5. 请求期数据流图

```mermaid
sequenceDiagram
  autonumber
  participant User as 用户 / 前端
  participant PMA as PMA
  participant Registry as Pack Registry
  participant Pack as Active Pack
  participant TR as TR
  participant LLM as LLM
  participant Eval as Runtime Evaluation

  User->>PMA: 提交业务请求
  PMA->>Registry: 查询可用 Pack 与能力
  PMA->>Pack: 调用 requestAdapter / requestCompiler
  Pack->>PMA: 返回 packInput.active / byPackId / packRuntime
  PMA->>TR: 传入 active pack runtime context
  TR->>Pack: 读取合同、策略、编译产物
  TR->>LLM: 组装生成、检查、修补请求
  LLM->>TR: 返回草稿或修补结果
  TR->>TR: 校验、修补、失败分类、受限返回
  TR->>User: 输出可信内容
  TR->>Eval: 写入轨迹、质量指标、失败原因
```

## 6. 反馈闭环图

```mermaid
flowchart LR
  A["TR Runtime Trace"] --> B["失败分类 / 质量评测"]
  B --> C["失败样本归档"]
  C --> D["DKB 知识回写"]
  D --> E["PDE 再抽取"]
  E --> F["DPF 再编译"]
  F --> G["新 Pack 版本 / 新合同"]
  G --> H["Pack Registry"]
  H --> I["下一轮请求期验证"]
```

## 7. TAD DKB Workbench v1 图

```mermaid
flowchart LR
  A["Obsidian Vault / Markdown / 附件 / 失败样本"] --> B["DKB Ingestor<br/>扫描 / frontmatter / 切片"]
  B --> C["Embedding Index<br/>关键词索引 / 向量索引"]
  C --> D["Knowledge Workbench<br/>主题视图 / 规则视图 / 失败样本视图 / 证据追溯"]
  D --> E["PDE Input Contract"]
  E --> F["Pack PRD Draft"]
  F --> G["DPF 编译"]
```

说明：

- `Obsidian` 只作为知识编辑层或兼容输入源；
- `Embedding/RAG` 只用于建包期召回，不进入请求期默认兜底；
- `PDE Input Contract` 是知识工作台到决策引擎的正式桥梁。

## 8. DKB 技术分层图

```mermaid
flowchart TB
  subgraph Source["知识源层"]
    S1["Markdown 笔记"]
    S2["Frontmatter"]
    S3["Wiki Links"]
    S4["失败样本"]
  end

  subgraph Ingest["导入与规范化层"]
    I1["Obsidian Connector"]
    I2["Markdown Parser"]
    I3["Chunker"]
    I4["Metadata Normalizer"]
  end

  subgraph Index["索引与召回层"]
    X1["Keyword Index"]
    X2["Embedding Index"]
    X3["Retriever"]
  end

  subgraph Bridge["桥接层"]
    B1["PDE Input Contract"]
    B2["Pack PRD Draft"]
    B3["Eval Case Draft"]
  end

  Source --> Ingest --> Index --> Bridge
```

## 9. 主链技术分层图

```mermaid
flowchart TB
  subgraph L1["L1 知识与工厂层"]
    A1["DKB"]
    A2["PDE"]
    A3["DPF"]
  end

  subgraph L2["L2 Pack 与注册层"]
    B1["Pack Contract"]
    B2["Pack Runtime Assets"]
    B3["Pack Registry"]
  end

  subgraph L3["L3 请求适配层"]
    C1["PMA"]
    C2["requestAdapter"]
    C3["requestCompiler"]
  end

  subgraph L4["L4 可信执行层"]
    D1["TR"]
    D2["LLM Node Router"]
    D3["Draft Checker / Repair / Finisher"]
  end

  subgraph L5["L5 评测与运维层"]
    E1["Trace"]
    E2["Evaluation"]
    E3["Ops"]
  end

  L1 --> L2 --> L3 --> L4 --> L5
```

## 10. 模块职责边界图

```mermaid
flowchart LR
  DKB["DKB<br/>负责知识原料、证据、失败样本"] --> PDE["PDE<br/>负责抽规则、抽主题、抽风险、抽合同草案"]
  PDE --> DPF["DPF<br/>负责编译 Pack manifest / contract / runtime assets"]
  DPF --> PMA["PMA<br/>负责匹配 active pack、适配输入"]
  PMA --> TR["TR<br/>负责执行、检查、修补、交付判断"]
  TR --> Pack["Pack<br/>负责业务主题、业务表达、业务 repair 合同"]
```

硬边界：

- `DKB` 不在线补业务答案；
- `PDE` 不写死业务默认主题；
- `DPF` 不把业务文案塞进主链默认 prompt；
- `PMA` 不解释 Pack 私有字段语义；
- `TR` 不猜业务主题、不补默认业务句；
- `Pack` 不要求主链替自己猜合同。

## 11. Pack Contract 消费边界图

```mermaid
flowchart LR
  A["Pack 原始知识 / prompt / 模板 / 样例"] --> B["DPF 编译"]
  B --> C["Pack Contract / Compiled Runtime Assets"]
  C --> D["PMA / TR 可读层"]
  D --> E["请求期可信执行"]

  A -. 不允许直接读取 .-> D
```

说明：

- 请求期只读编译产物；
- 不直接读原始 `positiveExamples`、`fallbackInstructions`、原始模板句；
- 不允许通过“最接近默认骨架”继续猜答案。

## 12. 模型能力槽图

```mermaid
flowchart LR
  A["正式模型方案"] --> B["LLM Routing Slots"]
  B --> C["tr.first_draft"]
  B --> D["tr.repair"]
  B --> E["其他受控节点"]
  C --> F["TR 主链执行"]
  D --> F
  E --> F

  X["测试脚本覆盖"] -. 只允许短期验证 .-> B
```

说明：

- 模型方案一旦确定，必须进入正式槽位；
- 不能长期依赖测试脚本覆盖；
- 模型是主链能力槽，不是 School 业务语义。

## 13. 当前阶段最小产品闭环图

```mermaid
flowchart LR
  A["领域资料"] --> B["DKB Workbench"]
  B --> C["PDE Input Contract"]
  C --> D["Pack PRD / Contract Draft"]
  D --> E["DPF 编译"]
  E --> F["Pack Registry"]
  G["业务请求"] --> H["PMA"]
  F --> H
  H --> I["TR"]
  I --> J["可信输出"]
  I --> K["失败样本"]
  K --> B
```

## 14. 反跑偏提醒

后续任何设计、任务、实现、验收，都不得偏离以下判断：

- `TAD OS` 不是 School 项目；
- School 只是第一个真实试点 Pack；
- 不能继续依赖“哪里坏修哪里”的工作方式；
- 不能让默认业务样例、默认补句、默认主题骨架回到主链；
- 不能让 `Embedding / RAG` 变成新的请求期默认兜底入口；
- 不能把知识工作台做成一个泛用笔记软件，而忘了它服务的是 `DKB -> PDE -> DPF`。
