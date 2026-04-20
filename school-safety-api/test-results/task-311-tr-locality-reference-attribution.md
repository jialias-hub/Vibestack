# task_311 TR 残余属地引用归因报告

## 总结

- dashboard-data 参与成稿：false
- district-runtime 参与成稿：false
- fact-resolver 旧属地权威启用：false
- 旧属地包可影响正文：false
- 新属地增强方向：packs/school-safety/manual-rules/scene-bundle-locality-overlay.v1.json
- 候选链请求期选择：false
- 候选链模式：disabled

## 文件归因

### modules/tr/dashboard-data.js

- 角色：dashboard_and_history_display
- 参与成稿：false
- 运行时权威：false
- 处理：marked_non_authoritative

### modules/tr/district-runtime.js

- 角色：retired_legacy_locality_compatibility_module
- 参与成稿：false
- 运行时权威：false
- 处理：disconnected_from_orchestrator_and_fact_resolver

### modules/tr/fact-resolver.js

- 角色：generic_fact_and_time_fact_resolver
- 参与成稿：true
- 运行时权威：false
- 处理：returns_retired_non_authoritative_locality_fact_context

