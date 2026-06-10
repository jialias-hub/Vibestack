# TAD OS 内部知识区：模块职责与协作边界

## DKB

- 承载知识原料
- 做切片、索引、检索、来源登记
- 把知识整理成可编译对象

## PDE

- 对候选知识做语义分级
- 发现冲突、缺证据、边界不清项
- 形成可审查的编译决策草案

## DPF

- 只做候选编译核心
- 不负责 blueprint 之后的装配

## DPA

- 承接 `DPF` 之后的装配
- 生成 blueprint、资产图、资产包、binding contract、formal descriptor、registry index

## runtime-v2

- 只读取 formal descriptor 与 registry
- 不反向定义前置链结构

## PMA

- 负责 manifest 级匹配与请求编排
- 不承接前置知识治理逻辑

## TR

- 负责可信执行
- 不吸收业务专属建包语义

## RNC

- 负责运行节点编译
- 不承担知识治理或业务评审角色
