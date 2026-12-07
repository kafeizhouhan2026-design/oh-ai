# OH-AI 临床逻辑校验规则 V1.3.2（A09.3 修订版）

> 文档版本：V1.3.2 ｜ 日期：2026-12-04 ｜ 关联任务：A09.3
> 状态：**修订稿，第二轮临床审核中**
> 配套 Schema：`clinical_data_schema_v1.3.2.json`
> V1.3 的 MF-001~MF-012、CR-001~CR-014 全部沿用；本版新增 MF-013~MF-014 与 CR-015~CR-020，并按审核意见修订 CR-008/CR-009 语义。

---

## 一、规则分级原则（沿用）

| 级别 | 含义 | 处理动作 |
| --- | --- | --- |
| **MUST_FIX**（MF） | 结构性/唯一性/枚举/锁定约束错误 | 系统**拒绝保存/导出**，定位字段，用户必须修正 |
| **CLINICIAN_REVIEW**（CR） | 临床逻辑冲突或证据不足 | 系统**允许保存但警示**，不自动修改、不自动推断 |

> 核心纪律：CR 类问题不得由系统自动"修正"为某个诊断；`diagnostic_weight` 全局锁定 `null`（MF-009/P0-7），任何规则不得赋值。

---

## 二、必须修正类规则（MUST_FIX，MF-001~MF-014）

| 规则编号 | 规则名称 | 触发条件 | 处理动作 | 状态 |
| --- | --- | --- | --- | --- |
| MF-001 | Schema 结构校验失败 | 不符合 Schema V1.3.2 | 拒绝保存/导出 | 沿用 |
| MF-002 | 牙位编号非法 | `fdi_number` 不匹配 `^[1-4][1-8]$` | 拒绝保存 | 沿用 |
| MF-003 | 牙位唯一性冲突 | `teeth[]` 中 `fdi_number` 重复 | 拒绝保存 | 沿用（应用层实现） |
| MF-004 | 位点编码重复 | 同牙 `periodontal_sites[]` `site_code` 重复 | 拒绝保存 | 沿用 |
| MF-005 | 牙面编码重复 | 同牙 `surfaces[]` `surface_code` 重复 | 拒绝保存 | 沿用 |
| MF-006 | 邻接间隙牙位对非法 | `tooth_pair` 长度≠2 或含非法 FDI | 拒绝保存 | 沿用 |
| MF-007 | 邻接间隙引用不存在牙位 | `tooth_pair` 牙位不在 `teeth[]` | 拒绝保存 | 沿用 |
| MF-008 | 标识格式错误 | `patient_id`/`encounter_id` 前缀不符 | 拒绝保存 | 沿用 |
| MF-009 | 未验证假设带诊断权重 / 权重非 null | `diagnostic_weight ≠ null`（全局锁定，P0-7） | 拒绝保存，强制置 null | **修订：从"未验证才禁"扩大为"全局锁定 null"** |
| MF-010 | schema_version 错误 | ≠ "1.3.1" | 拒绝保存，提示迁移 | 沿用 |
| MF-011 | 随访序号重复 | `follow_up_no` 重复 | 拒绝保存 | 沿用 |
| MF-012 | 干预 ID 重复 | `intervention_id` 重复 | 拒绝保存 | 沿用 |
| **MF-013** | 迁移数据缺迁移元数据 | 数据含迁移痕迹（`migration_notes` 非空或声明来自迁移）但缺 `migration{}` 对象或备份引用 | 拒绝导入 | **新增（P0-9）** |
| **MF-014** | 反流未记录记为 NONE | `reflux_frequency = UNKNOWN` 且 `reflux_symptoms` 含 `NONE` | 拒绝保存 | **新增（P0-4）** |

---

## 三、需要医生核实类规则（CLINICIAN_REVIEW，CR-001~CR-020）

| 规则编号 | 规则名称 | 触发条件 | 提示内容（中文） | 状态 |
| --- | --- | --- | --- | --- |
| CR-001 | 诊断与检查矛盾 | 诊断含某病但对应牙位该问题 NORMAL/NOT_TESTED | "诊断与客观检查不一致，请核实" | 沿用 |
| CR-002 | 假设无证据 | `etiology_hypothesis[]` 无个体证据 | "病因假设缺少个体证据记录，请补充或核实" | 修订（明确为个体证据） |
| CR-003 | 已验证病因无证据 | `verification_status=VERIFIED` 但证据为空 | "已验证病因缺少证据，请核实" | 沿用 |
| CR-004 | 未检查却诊断 | 关键检查 NOT_TESTED 但 `clinical_diagnosis ≠ NONE` | "存在未检查项目却作出诊断，请核实依据" | 沿用 |
| CR-005 | 牙髓与检查冲突 | `pulp.diagnosis=PULP_NECROSIS` 但 `thermal_test=NORMAL` | "牙髓检查结果与诊断冲突，请核实" | 沿用 |
| CR-006 | 缺失牙仍有牙面记录 | `tooth_status=MISSING` 但牙面状态非 NOT_APPLICABLE | "缺失牙存在牙面记录，请核实" | 沿用 |
| CR-007 | 缺失牙有位点记录 | `tooth_status=MISSING` 但 `periodontal_sites[]` 有实值 | "缺失牙存在牙周位点记录，请核实" | 沿用 |
| CR-008 | 磨损机制假设与表现不符 | 机制假设无对应形态记录 | "磨损机制假设与客观形态的对应关系请核实" | 修订：机制与**形态**核对（四维），不涉及默认归因 |
| CR-009 | 反流与酸蚀关联待验证 | GERD 候选病因与 EROSION 并存且为 UNVERIFIED | "反流与酸蚀为待验证假设，请勿作为确定病因" | 沿用 |
| CR-010 | 嵌塞与邻接矛盾 | `food_impaction_status=ABNORMAL` 但 `contact_quality=TIGHT` | "食物嵌塞与邻接紧密记录矛盾，请核实" | 沿用 |
| CR-011 | 唾液刺激/非刺激混淆 | 两者流率完全相同且非 null | "刺激性与非刺激性流率相同，请确认分别记录" | 沿用 |
| CR-012 | 随访日期早于就诊 | `follow_up_date < visit_date`（COMPLETED 项） | "随访日期早于就诊日期，请核实" | 沿用 |
| CR-013 | 干预日期早于就诊 | `intervention_date < visit_date` | "干预日期早于就诊日期，请核实" | 沿用 |
| CR-014 | 诊断权重与状态不匹配 | `diagnostic_weight ≠ null` 但状态非 VERIFIED | "诊断权重与验证状态不匹配，请核实" | 沿用（实际由 MF-009 全局锁定兜底） |
| **CR-015** | 楔状缺损默认应力归因 | `ABFRACTION` 机制为 LIKELY/VERIFIED 但个体证据无来源引用 | "楔状缺损不得默认归因于应力；应力归因需咬合与刷牙综合证据，请核实" | **新增（P1-4）** |
| **CR-016** | 群体证据替代个体证据 | 病因仅具 GROUP_EVIDENCE 无 INDIVIDUAL_EVIDENCE 却申请 LIKELY/VERIFIED | "群体循证依据不能替代个体患者证据，请补充个体证据" | **新增（P1-11）** |
| **CR-017** | 历史快照缺失 | 患者级可变信息更新但 `patient_snapshots[]` 未留存旧值 | "患者级可变信息已更新但未留存历史快照，请核实" | **新增（P1-13）** |
| **CR-018** | 单根牙根分叉适用 | `furcation_anatomy=SINGLE_ROOT` 且 `furcation_applicability=APPLICABLE` | "单根牙记录根分叉检查适用，请结合牙根解剖核实" | **新增（P1-7）** |
| **CR-019** | 感觉测试≠活力确认 | `pulp.diagnosis` 依赖感觉测试而 `vitality_confirmed=UNKNOWN` | "牙髓诊断基于冷热/电感觉测试，血供活力未经直接证据确认，请核实" | **新增（P1-5）** |
| **CR-020** | 历史转换需复核 | `migration_notes` 中 `requires_review=true` 的项未复核 | "存在待复核的迁移转换项（含 xerostomia、反流、六位点），请医生核实" | **新增（P0-3/P0-4/P0-6）** |

---

## 四、缺失数据处理纪律（全局，沿用+强化）

| 规则 | 说明 |
| --- | --- |
| 禁止默认正常 | NOT_TESTED / UNKNOWN / NOT_APPLICABLE / NULL / NOT_RECORDED / PATIENT_DECLINED 不得默认为 NORMAL |
| 语义不明保守映射 | 历史数据语义不明（如 V1.2 xerostomia "false"）映射为 **UNKNOWN**，不映射 NORMAL/NONE（P0-3） |
| 未记录≠无 | 未记录的症状（如反流）迁移为 UNKNOWN，**禁止 NONE**（P0-4，MF-014） |
| 分别计数 | 导出与统计时"未检查/缺失"与"正常"分别计数 |
| 因果克制 | 待验证假设不得自动转化为确定性因果；`diagnostic_weight` 全局 null（P0-5/P0-7） |
| 群体≠个体 | 群体循证依据不得替代个体检查证据（P1-11，CR-016） |

---

## 五、校验执行顺序（沿用）

1. Schema 结构校验（MF-001~MF-014）；失败即拒绝。
2. 应用层规则（牙位唯一性、MF-014、CR-015~CR-020）；CR 生成 `validation_warnings[]`。
3. 警示不阻断保存，界面中文显示，写入 `validation_warnings`。
4. 导出前再次执行全部规则。

---

## 六、验证状态与因果声明（沿用，权重全局锁定）

| verification_status | 中文 | 可作确定病因 | diagnostic_weight |
| --- | --- | --- | --- |
| UNVERIFIED_HYPOTHESIS | 待验证假设 | ❌ | **必须 null（全局锁定）** |
| LIKELY | 可能相关 | ❌（需医生确认） | **必须 null（全局锁定）** |
| VERIFIED | 已核实 | 需循证依据+个体证据+临床负责人确认 | **必须 null（本版本全局锁定，P0-7；权重启用须经临床负责人专项批准）** |

> **P0-7 统一声明**：`diagnostic_weight` 在 Schema（const null）、数据字典、PRD V0.3.1、本规则四处表述一致——本版本全局锁定为 null，不因 VERIFIED 状态解锁；如需启用权重体系，须临床负责人专项批准后另行升版。

---

> 关联文档：`OH-AI_Clinical_Data_Dictionary_V1.3.2.md`、`clinical_data_schema_v1.3.2.json`、`Schema_Migration_V1.2_to_V1.3.2.md`

---

# A09.5-B 规则实现修订（V1.3.2）

## 新增/强化规则

| 规则 | 修订内容 | 实现位置 |
| --- | --- | --- |
| MF-001 | 由独立 `Draft202012Validator` 实际执行，失败拒绝保存 | 测试套件 A01 + 规则追踪 B-MF-001 |
| MF-006 | 邻接牙位对必须为 2 个合法 FDI | `clinical_validator_v132.py` |
| MF-007 | 牙位必须存在且为同牙弓相邻牙（同象限 FDI 连续）；不存在或非邻接均拦截 | 同上 |
| MF-011 | 随访序号重复拦截（含无历史随访的构造场景） | 同上 |
| MF-013/015/016 | 迁移元数据、证据引用、诊断跨层级引用完整性 | 同上 |
| MF-017 | `deterministic_causal_claim=true` 拦截；VERIFIED 不授权确定性病因输出 | 同上 |
| CR-001 | 诊断必须关联牙位/牙面/位点/牙列；旧字符串诊断无 `diagnosis_records` 时警示，禁止套用全口 | 同上 |
| CR-003 | VERIFIED 必须有可追溯个体支持证据；群体证据或空证据不触发升级 | 同上 |
| CR-015 | ABFRACTION 无论 `individual_evidence` 是否为空，只要无可用个体证据即触发 | 同上 |
| CR-016 | 群体证据不能替代个体证据 | 同上 |
| CR-020 | 历史语义不明转换需复核 | 同上 |

> 规则—实现—正反例—测试结果四者追踪矩阵见 `项目报告/RULE_TRACEABILITY_MATRIX_V1.3.2.md`；37 条规则全部有对应反例，实际测试结果见 `项目报告/VALIDATION_REPORT_V1.3.2.md`。

## 全局锁定

`diagnostic_weight` 在 Schema 中为 `const: null`；应用层检测到非 null 触发 MF-009，非 VERIFIED 同时触发 CR-014。VERIFICATION 状态变化不解锁权重，不自动改变因果关系。
