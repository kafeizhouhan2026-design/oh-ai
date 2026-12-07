# OH-AI Schema V1.2 → V1.3.1 无损迁移方案（A09.3 修订版）

> 文档版本：V2.0 ｜ 日期：2026-12-04 ｜ 关联任务：A09.3
> 状态：**修订稿，第二轮临床审核中**
> 原则：不静默丢弃历史数据；语义不明保守映射；可回滚；迁移可追溯（migration_notes 正式化）。

---

## 一、V1.2 基准核查结论（P0-8，如实记录）

| 核查项 | 结论 |
| --- | --- |
| GitHub 仓库 main 分支（只读克隆核验） | 实际版本为 **V0.1**（README 与页面标题均为"OH-AI V0.1"，单文件 PWA：index.html + manifest.json + sw.js，localStorage 存储，中文表单键） |
| 仓库中的 V1.2 Schema | **不存在**（仓库无任何 schema 文件） |
| 仓库中的 V0.2.2 源代码 | **不存在**（main 分支无 V0.2.x 代码；V0.2.2 测试版应在其他分支/本地，当前环境不可得） |
| V1.2 结构唯一可得基准 | 项目方上传样例 `OHAI-20261201-001.json`（`schema_version: "1.2"`，原件保留） |
| V1.2 样例全字段核查 | 已逐字段枚举（含此前遗漏的 `oral_exam.periapical_lesion`），共 60+ 字段路径 |
| V0.1 历史约定佐证 | V0.1 源代码即声明"空白表示未知或未采集，不表示正常"；反流字段枚举为"未知\|无\|有"——支持 P0-3/P0-4 的保守映射方向 |

**补全映射承诺**：若项目方后续提供完整 V1.2 Schema 或 V0.2.2 源代码，将执行差集核对并补发迁移映射增补版；本版以样例病例全字段为准，未臆造任何 V1.2 字段。

---

## 二、迁移总原则（修订）

1. **备份字节级一致**：`shutil.copyfile` 原字节复制，sha256 与原件一致，回滚逐字节可恢复（本次实测 T-R9 通过）。
2. **语义不明保守映射**（P0-3）：历史值语义不明时映射 UNKNOWN，不映射 NORMAL/NONE。
3. **未记录≠无**（P0-4）：无记录的模块（反流等）迁移为 UNKNOWN/空数组，禁止 NONE。
4. **不自动派生**（P0-5）：不从诊断派生病因事实；`potential_etiology` 迁移置空。
5. **不复制汇总**（P0-6）：牙周汇总保留于 `periodontal_original_summary`，`periodontal_sites[]` 置空，禁止复制为六位点。
6. **恢复遗漏**（P0-2）：`periapical_lesion` 恢复至牙列级（保持 V1.2 口腔整体汇总层级语义），action=RESTORED。
7. **迁移元数据完整**（P0-9）：`migration{}`（来源版本/时间/备份引用/可回滚）+ `migration_notes[]`（Schema 正式定义）。
8. **幂等**：重复迁移结果一致（时间戳除外，实测 T-R7 通过）。

---

## 三、字段级映射表（修订版）

### 3.1 顶层与标识
| V1.2 | V1.3.1 | 处置 |
| --- | --- | --- |
| `schema_version`="1.2" | "1.3.1" + `migration.source_schema_version` | 转换 |
| `case_no` | `case_no` | 保留 |
| `patient_id`（顶层） | `patient.patient_id` | 迁移（稳定 ID 实测不变） |
| `encounter_id`（顶层） | `encounter.encounter_id` | 迁移（稳定 ID 实测不变） |
| `visit_date` | `encounter.visit_date`（顶层留兼容副本） | 迁移 |
| `case_status` | `encounter.case_status` | 迁移 |

### 3.2 患者级
| V1.2 | V1.3.1 | 处置 | 说明 |
| --- | --- | --- | --- |
| `patient.*`（身份/全身/饮食已有字段） | 同名 | 保留 | 缺失子字段填 UNKNOWN |
| `patient.saliva.unstimulated.*` | 同名 + `collection_*` | 保留+新增 | 采集元数据填 UNKNOWN/null |
| （无） | `patient.saliva.stimulated.*` | 新增 | NOT_TESTED，需核实 |
| `patient.saliva.xerostomia`="false" | **"UNKNOWN"** | **转换（语义保守）** | 原值"false"留痕 migration_notes（action=NOT_MIGRATED_SEMANTIC_UNCLEAR，requires_review=true）；**不再映射 NORMAL**（P0-3） |
| （无） | `patient.reflux.*` | 新增 | 全 UNKNOWN/空数组，**禁止 NONE**（P0-4，MF-014 守护） |
| （无） | `patient.sleep.*`（含 sleep_bruxism/daytime_clenching） | 新增 | UNKNOWN/NOT_TESTED |
| （无） | `patient.psychology.*`（含 screening_tool/result） | 新增 | UNKNOWN/NOT_PERFORMED |
| （无） | `patient.patient_preferences.*`（含保牙意愿/主诉优先级/治疗负担） | 新增 | UNKNOWN |

### 3.3 就诊级
| V1.2 | V1.3.1 | 处置 | 说明 |
| --- | --- | --- | --- |
| `oral_exam.chief_complaint` | `encounter.chief_complaint` | 迁移 | — |
| `oral_exam.objective_findings` | `encounter.objective_findings` | 迁移 | — |
| `oral_exam.final_diagnosis` | `encounter.clinical_diagnosis` | 改名迁移 | — |
| `oral_exam.etiology_hypothesis[]`（hypothesis/basis） | `encounter.etiology_hypothesis[]` | 迁移 | basis → individual_evidence 一条（引用原文，不新增事实）；verification=UNVERIFIED；五分类=INDIVIDUAL_HYPOTHESIS；population_evidence 空 |
| （无） | `encounter.potential_etiology` | **新增，置空数组** | **禁止从诊断自动派生**（P0-5） |
| （无） | `encounter.interventions` | 新增 | 空数组 |

### 3.4 牙列级
| V1.2 | V1.3.1 | 处置 | 说明 |
| --- | --- | --- | --- |
| `oral_exam.occlusal_*` / `masticatory_function` / `tmj_symptoms` / `imaging_*` / `periodontal_bone_loss` / `dentition_overview` / `present_teeth_count` | `dentition.*` 同名 | 迁移 | — |
| **`oral_exam.periapical_lesion`** | **`dentition.periapical_lesion`** | **RESTORED（恢复）** | 前版迁移遗漏；保持口腔整体汇总层级语义（P0-2） |
| （无） | `dentition.crowding_by_arch` / `bruxism` / `interproximal_gaps` | 新增 | 空数组/UNKNOWN |

### 3.5 牙位级
| V1.2 | V1.3.1 | 处置 | 说明 |
| --- | --- | --- | --- |
| `teeth[].fdi_number/tooth_status/findings.caries|food_impaction|sensitivity|tooth_loss|malocclusion` | 同名 | 保留 | 各 findings 补 `candidate_etiology: []` |
| **`teeth[].findings.periodontal`（仅 status，无位点数据）** | `teeth[].periodontal_original_summary{status, raw_record, source_note}` + `findings.periodontal` 保留 | **拆分保留** | **不生成六位点**；`periodontal_sites: []` 置空（P0-6）。注：V1.3 版"由 V1.2 派生六位点"的表述与事实不符（V1.2 无逐点数据），本版纠正 |
| `teeth[].findings.tooth_wear.type`（单值） | `wear_patterns[]` + 四维（morphology/potential_mechanisms/risk_factors/biological_responses 置空） | 拆分迁移 | 楔状缺损不默认应力（CR-015） |
| （无） | `teeth[].pulp.*`（牙髓+根尖周+vitality_confirmed） | 新增 | 全 NOT_TESTED |
| （无） | `furcation_anatomy` / `furcation_applicability` | 新增 | UNKNOWN |
| （无） | `tooth_displacement/rotation/tilting` | 新增 | NOT_TESTED |

### 3.6 牙面级、随访级
| V1.2 | V1.3.1 | 处置 |
| --- | --- | --- |
| `surfaces[].surface_findings[]` | 同名 | 保留（V1.2 已为数组） |
| `follow_ups[]` 主要字段 | 同名 | 保留 |
| （无） | `follow_up_status`（按 outcome 占位推断，requires_review）/ `follow_up_type` / `symptom_change` / `related_intervention_ids` / `objective_changes` | 新增 |

### 3.7 新增顶层元数据
`migration{}`、`migration_notes[]`（本次样例 22 条）、`validation_warnings[]`（2 条：CR-019 xerostomia、CR-020 反流）、`patient_snapshots[]`（迁移时建立首份快照，P1-13）。

---

## 四、迁移流程（含回滚，P0-9）

```
1. 字节级备份 V1.2 原件 → *.v1.2.backup.json（sha256 与原件一致）
2. 执行字段映射（第三节），生成 migration_notes[]（含 requires_review 标记）
3. 新字段填安全默认值（UNKNOWN/NOT_TESTED/null/[]），禁止 NORMAL/NONE
4. 写入 migration{source_schema_version="1.2", backup_ref, rollback_available=true}
5. 建立首份 patient_snapshots[]（历史快照机制）
6. 用 clinical_data_schema_v1.3.2.json 校验；失败 → 保留备份，报告错误，不产出文件
7. 通过 → 输出 *.v1.3.1.json，保留备份
8. 回滚：用备份恢复原件，schema_version 恢复 "1.2"，在 TEST_LOG 记录
```

---

## 五、迁移后验证清单（本版实测结果）

| 项 | 标准 | 实测 |
| --- | --- | --- |
| Schema 校验 | 0 错误 | ✅ T-R3 |
| 稳定 ID 不变 | patient_id/encounter_id/case_no | ✅ T-R5 |
| periapical_lesion 恢复 | NORMAL 原值、牙列级 | ✅ T-R6 |
| xerostomia 保守映射 | 原值"false"留痕、结果 UNKNOWN | ✅ T-R6 |
| 反流不为 NONE | 全 UNKNOWN + MF-014 拦截 | ✅ T-R4e |
| 牙周不复制位点 | sites=[]，汇总保留 | ✅ T-R6 |
| 病因不自动派生 | potential_etiology=[] | ✅（迁移器实现） |
| 重复迁移幂等 | 排除时间戳一致 | ✅ T-R7 |
| 导出再校验 | 0 错误 | ✅ T-R8 |
| 回滚备份 | sha256 与原件一致 | ✅ T-R9 |

> 完整测试证据见 `项目报告/VALIDATION_REPORT_V1.3.1.md`（17 项实测，17 通过）。

---

> 关联文档：`OH-AI_Clinical_Data_Dictionary_V1.3.1.md`、`Clinical_Validation_Rules_V1.3.1.md`、`clinical_data_schema_v1.3.2.json`

---

# 通用迁移程序与覆盖率声明（A09.5-B）

## 通用程序

```bash
python 开发工具/migrate_clinical_data.py \
  --input <原始病例.json> --output <新病例.json> \
  --schema 数据字典/clinical_data_schema_v1.3.2.json \
  --backup-dir <备份目录>
python 开发工具/migrate_clinical_data.py --rollback <新病例.json>
```

- 无硬编码路径、无固定文件名；输出已存在时直接拒绝，不覆盖既有字段。
- `source_archive` 保存完整原始 JSON 与 sha256；字段无法映射时保留原值并记录 `NOT_MIGRATED_UNMAPPED`，等待基线差集核对。
- 迁移结果先过 Schema，再原子写盘；写入失败不产生半成品。回滚按 `backup_ref` 恢复原始字节并校验 sha256。
- 历史阳性（如明确 ABNORMAL）、缺失（UNKNOWN/NOT_TESTED）、语义不明（false、非标准布尔）分别处理；不因疾病诊断派生病因事实，不把汇总牙周数据复制为六位点。

## 实测与限制

- 20 例保留的历史模拟病例（V1.0/V1.1/V1.2）已实际执行迁移测试，全部通过 Schema 校验（0 错误）。
- 已完成真实写入失败回滚测试（注入 `os.replace` 失败）、重复迁移幂等、导出校验、非法证据引用、重复随访序号、重复干预 ID、跨层级目标引用测试。
- **限制**：尚未收到 Codex V0.2.2 完整基线包，无法完成 V1.2 Schema 与 V1.3.1 全字段差集核对；迁移覆盖率状态为 `PENDING_BASELINE_DIFF`（待验证），不得宣称无损迁移全部完成。收到基线后需执行差集核对并更新状态；不得静默清空或覆盖历史字段。
