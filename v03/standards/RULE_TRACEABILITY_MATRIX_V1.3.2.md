# OH-AI 临床规则追踪矩阵 V1.3.2

> 四列要求：规则编号 / 实现代码位置 / 正反例 / 测试结果。正例由 10 例合法病例与迁移样例覆盖；反例由 `test_suite_v132.py::mutate()` 构造。

| 规则 | 实现位置 | 正例 | 反例构造 | 实测结果 |
| --- | --- | --- | --- | --- |
| MF-001 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-001')` | ✅ PASS |
| MF-002 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-002')` | ✅ PASS |
| MF-003 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-003')` | ✅ PASS |
| MF-004 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-004')` | ✅ PASS |
| MF-005 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-005')` | ✅ PASS |
| MF-006 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-006')` | ✅ PASS |
| MF-007 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-007')` | ✅ PASS |
| MF-008 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-008')` | ✅ PASS |
| MF-009 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-009')` | ✅ PASS |
| MF-010 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-010')` | ✅ PASS |
| MF-011 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-011')` | ✅ PASS |
| MF-012 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-012')` | ✅ PASS |
| MF-013 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-013')` | ✅ PASS |
| MF-014 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-014')` | ✅ PASS |
| MF-015 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-015')` | ✅ PASS |
| MF-016 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-016')` | ✅ PASS |
| MF-017 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'MF-017')` | ✅ PASS |
| CR-001 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-001')` | ✅ PASS |
| CR-002 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-002')` | ✅ PASS |
| CR-003 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-003')` | ✅ PASS |
| CR-004 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-004')` | ✅ PASS |
| CR-005 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-005')` | ✅ PASS |
| CR-006 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-006')` | ✅ PASS |
| CR-007 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-007')` | ✅ PASS |
| CR-008 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-008')` | ✅ PASS |
| CR-009 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-009')` | ✅ PASS |
| CR-010 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-010')` | ✅ PASS |
| CR-011 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-011')` | ✅ PASS |
| CR-012 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-012')` | ✅ PASS |
| CR-013 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-013')` | ✅ PASS |
| CR-014 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-014')` | ✅ PASS |
| CR-015 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-015')` | ✅ PASS |
| CR-016 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-016')` | ✅ PASS |
| CR-017 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-017')` | ✅ PASS |
| CR-018 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-018')` | ✅ PASS |
| CR-019 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-019')` | ✅ PASS |
| CR-020 | `开发工具/clinical_validator_v132.py` | 10 例合法病例 + V1.2 迁移样例 | `mutate(case,'CR-020')` | ✅ PASS |

## 关键专项复测

| 测试 | 内容 | 结果 |
| --- | --- | --- |
| C01 | VERIFIED 无个体证据触发 CR-003 | ✅ PASS |
| C02 | ABFRACTION 空证据触发 CR-015 | ✅ PASS |
| C03 | VERIFIED 不得自动输出确定性病因 | ✅ PASS |
| D01 | 全部原始模拟病例实际迁移测试 | ✅ PASS |
| D02 | 重复迁移幂等（无新增迁移记录） | ✅ PASS |
| D03 | 迁移拒绝覆盖已有字段/文件 | ✅ PASS |
| D04 | 真实写入失败时原子提交不落盘（回滚） | ✅ PASS |
| D05 | CLI 回滚恢复原始 V1.2 记录 | ✅ PASS |
| E01 | 迁移覆盖率待验证标记（未收到 V0.2.2 完整基线） | ✅ PASS |
| E02 | diagnostic_weight 全局 null（10 例 + 迁移病例） | ✅ PASS |

> 合计：{'total': 50, 'passed': 50, 'failed': 0}
---

## A09.6 基线整合后复测

| 项目 | 结果 |
| --- | --- |
| 原 37 条 MF/CR 规则反例 | 重新执行，37/37 PASS |
| 原 50 项自动化测试 | 重新执行，50/50 PASS |
| 新增基线/差集/迁移测试 P50、F01~F15 | 16/16 PASS（底层测试总计 65/65） |
| 10 例基线病例逐字段比较 | 412/412 叶子字段，0 无法解释变化 |
| 详细结果 | `VALIDATION_REPORT_A09.6.md` / `.json` |
