# 完整字段迁移映射矩阵摘要（V1.2 → V1.3.2）

> 完整逐字段矩阵见同目录 `FIELD_MIGRATION_MATRIX_V1.2_to_V1.3.2.csv`（664 行，UTF-8 BOM，可直接用 Excel 打开）。
> 数据基准：Codex V0.2.2 基线包 `source-7f549f9/schemas/clinical_data_schema_v1.2.json` 与 `fixtures/mock_cases_v1.2.json`。

## 统计

| 项目 | 数量 |
| --- | ---: |
| V1.2 Schema 字段路径 | 171 |
| V1.3.2 Schema 字段路径 | 573 |
| 矩阵总行数 | 664 |
| KEPT（名称与层级不变） | 139 |
| MOVED（层级迁移） | 21 |
| RENAMED（字段改名） | 4 |
| SPLIT（结构拆分） | 1 |
| ARCHIVED（完整原值归档） | 6 |
| ADDED（V1.3.2 新增） | 493 |
| 未映射 V1.2 字段 | **0** |

## 关键字段映射

| V1.2 路径 | V1.3.2 路径 | 动作 | 说明 |
| --- | --- | --- | --- |
| `patient_id` | `patient.patient_id` | MOVED | 稳定患者 ID，值不变 |
| `encounter_id` | `encounter.encounter_id` | MOVED | 稳定就诊 ID，值不变 |
| `case_status` | `encounter.case_status` | MOVED | 值不变 |
| `visit_date` | `encounter.visit_date`（顶层保留兼容副本） | MOVED | 值不变 |
| `oral_exam` | `encounter` + `dentition` | SPLIT | 主诉/诊断/假设归就诊级；口腔检查归牙列级 |
| `oral_exam.chief_complaint` | `encounter.chief_complaint` | RENAMED | 原样保留 |
| `oral_exam.objective_findings` | `encounter.objective_findings` | RENAMED | 原样保留 |
| `oral_exam.final_diagnosis` | `encounter.clinical_diagnosis` | RENAMED | 名称改为临床诊断；不自动建立牙位关联 |
| `oral_exam.etiology_hypothesis` | `encounter.etiology_hypothesis` | RENAMED | 假设与 basis 原样保留，状态默认待验证假设 |
| `oral_exam.imaging_*` | `dentition.imaging_*` | MOVED | 影像引用原样保留 |
| `oral_exam.periapical_lesion` | `dentition.periapical_lesion` | MOVED | 保持口腔整体汇总层级 |
| `teeth[].findings.*` | `teeth[].findings.*` | KEPT | 七类临床问题原值保留 |
| `teeth[].surfaces[]` | `teeth[].surfaces[]` | KEPT | 牙面编码与表现原样保留 |
| `teeth[].findings.periodontal` | `teeth[].periodontal_original_summary.raw_record` | MOVED | 汇总原值单独保留，不复制为六位点 |
| `follow_ups[]` | `follow_ups[]` | KEPT | 历史随访条目保留；缺失序号按原顺序补齐并记录 |
| `legacy_v0_1` | `source_archive.data.legacy_v0_1` | ARCHIVED | 历史 V0.1 痕迹完整归档，不静默丢弃 |

## 默认值纪律

- 新增非空值必须有原始记录或医生检查依据；不得根据疾病诊断派生病因事实。
- 未记录/语义不明 → `UNKNOWN` / `NOT_TESTED`；禁止 `NORMAL` / `NONE`。
- `xerostomia` 布尔原值：`false` → `UNKNOWN`；`true` → 保留阳性 `ABNORMAL`；原值与转换依据留存。
- `diagnostic_weight` 全部为 `null`，不因 VERIFIED 解锁。
- 所有 V1.2 原始 JSON 均以 `source_archive.data` + sha256 完整保留。
