# OH-AI 临床数据字典 V1.3.2（A09.3 修订版）

> 文档版本：V1.3.2 ｜ 日期：2026-12-04 ｜ 关联任务：A09.3
> 状态：**修订稿，第二轮临床审核中；尚未批准 Codex 开发**
> 审核结论背景：V1.3 设计稿经临床审核为"修改后复审"，本版按审核意见 P0（9 项）/P1（14 项）逐条修订。
> 界面原则：临床操作界面全部中文；底层 JSON 字段与枚举编码英文；保留旧版兼容映射。
> 因果纪律（重申）：所有 `diagnostic_weight` 全局锁定为 `null`（Schema `const: null`）；未经验证的病因不得作为确定性诊断依据，不得赋予病因权重。

---

## 一、本版（V1.3→V1.3.2）变更总表

| # | 变更 | 对应审核意见 | 落实位置 |
| --- | --- | --- | --- |
| 1 | `migration_notes[]`、`migration{}`、`validation_warnings[]`、`patient_snapshots[]` 正式写入 Schema | P0-1 / P0-9 / P1-13 | Schema 顶层 |
| 2 | 恢复 `periapical_lesion`（牙列/口腔整体汇总级），迁移记录 action=RESTORED | P0-2 | `dentition.periapical_lesion` |
| 3 | `xerostomia` 语义不明时映射 `UNKNOWN`；口干主观症状与客观唾液功能分开记录 | P0-3 | `patient.saliva.xerostomia`（原值留痕于 migration_notes） |
| 4 | 反流未记录禁止迁移为 `NONE`（规则 MF-014） | P0-4 | 校验规则 + 迁移器 |
| 5 | 禁止由疾病诊断自动派生病因事实（`potential_etiology` 迁移置空） | P0-5 | 迁移方案 §4 |
| 6 | 牙周汇总数据不得复制到六位点；原始汇总单独保留 | P0-6 | `teeth[].periodontal_original_summary`；`periodontal_sites[]` 仅存实测 |
| 7 | `diagnostic_weight` 全局 `const null`，四处文档统一 | P0-7 | Schema/字典/PRD/校验规则 |
| 8 | 核查 V1.2 Schema 与 V0.2.2 源代码可得性，补全迁移映射 | P0-8 | 迁移方案 §2（见其 §1 核查结论） |
| 9 | 47 条候选病因五分类：疾病机制/危险因素/局部促进因素/临床表现/个体病因假设 | P1-2 | §四 |
| 10 | 牙齿磨损四维记录（客观形态/潜在机制/危险因素/生物学反应），保留磨耗小面、杯状凹陷、楔状缺损、平坦化形态编码 | P1-3 | `findings.tooth_wear.morphology/potential_mechanisms/risk_factors/biological_responses` |
| 11 | 楔状缺损不默认归因应力（CR-015）；咬合创伤不直接定义为牙周炎始动病因（牙周候选病因仅列"局部促进因素"，标注待验证） | P1-4 | §四、校验规则 |
| 12 | 牙髓诊断与根尖周诊断分开；冷热/电感觉测试≠血供活力（`vitality_confirmed` 独立记录，CR-019） | P1-5 | `teeth[].pulp.periapical_diagnosis`、`vitality_confirmed` |
| 13 | Angle 分类确认在牙列级；拥挤按牙弓（`crowding_by_arch[]`）；单牙记录移位/旋转/倾斜 | P1-6 | `dentition.occlusal_relationship`、`crowding_by_arch`、`tooth_displacement/rotation/tilting` |
| 14 | 根分叉结合牙根解剖判断适用性（`furcation_anatomy` + `furcation_applicability`，CR-018） | P1-7 | `teeth[].furcation_*` |
| 15 | 邻接间隙级完善：动态邻接（`dynamic_contact`）、边缘嵴高度差（`marginal_ridge_height_diff_mm`）、混合型嵌塞（`MIXED`） | P1-8 | `interproximal_gaps[]` |
| 16 | 唾液采集条件/方法/时长/检测时间 | P1-9 | `saliva.*.collection_*` |
| 17 | 睡眠磨牙与日间紧咬分开；心理筛查工具与结果；保牙意愿/主诉优先级/治疗负担 | P1-10 | `sleep.sleep_bruxism/daytime_clenching`、`psychology.screening_*`、`patient_preferences.*` |
| 18 | 群体循证依据与个体证据分别记录；支持/反对/缺失信息 + 证据来源 | P1-11 | `population_evidence[]` / `individual_evidence[]`（evidence_type: SUPPORTING/OPPOSING/MISSING_INFO） |
| 19 | 随访区分计划/已完成；关联干预；客观指标变化 | P1-12 | `follow_up_status`、`related_intervention_ids`、`objective_changes[]` |
| 20 | 患者级可变信息历史快照，不被覆盖 | P1-13 | `patient_snapshots[]` |

> 未变更部分（八级分层、六要素推理链、七类问题框架、界面中文化原则等）沿用 V1.3（`OH-AI_Clinical_Data_Dictionary_V1.3.md`），本版为其修订层。

---

## 二、八级分层（沿用 V1.3，标注本版新增字段）

| 级别 | 名称 | 英文键 | 本版新增/修订 |
| --- | --- | --- | --- |
| L1 | 患者级 | `patient` | 唾液采集元数据；睡眠/心理/偏好扩展字段 |
| L2 | 就诊级 | `encounter` | 假设增加五分类与群体/个体证据 |
| L3 | 牙列级 | `dentition` | **`periapical_lesion`（恢复）**、`crowding_by_arch[]` |
| L4 | 牙位级 | `teeth[]` | 移位/旋转/倾斜；根分叉解剖适用性；**`periodontal_original_summary`** |
| L5 | 牙面级 | `surfaces[]` | 无变更 |
| L6 | 牙周位点级 | `periodontal_sites[]` | 明确：仅存实测位点值，禁止复制汇总 |
| L7 | 邻接间隙级 | `interproximal_gaps[]` | 动态邻接、边缘嵴高度差、MIXED |
| L8 | 随访级 | `follow_ups[]` | `follow_up_status`、`objective_changes[]` |

**顶层元数据（本版新增）**：`migration{}`（source_schema_version/migrated_at/backup_ref/rollback_available）、`migration_notes[]`（note_id/field_path/action/original_value/new_value/reason/requires_review）、`validation_warnings[]`（rule_id/severity/message_zh/field_path）、`patient_snapshots[]`（snapshot_id/encounter_ref/captured_at/variable_fields）。

---

## 三、临床推理链六要素（沿用 V1.3 + 本版强化）

六要素区分沿用 V1.3 §三：主诉（`chief_complaint[]`）、客观检查（`objective_findings`）、临床诊断（`clinical_diagnosis[]`）、潜在病因（`potential_etiology[]`）、医生病因假设（`etiology_hypothesis[]`）、证据。

本版强化：

1. **证据结构升级**（P1-11）：每条证据含 `evidence_type`（SUPPORTING 支持 / OPPOSING 反对 / MISSING_INFO 缺失信息）与 `evidence_source`（GROUP_EVIDENCE 群体循证 / INDIVIDUAL_EVIDENCE 个体患者证据），并须给出 `source_ref`（文献标识或本病例内字段路径）。
2. **群体证据 ≠ 个体证据**：群体循证研究结论不能替代个体检查证据；病因在个体患者中的确认必须有个体证据支撑。
3. **禁止自动派生**（P0-5）：`clinical_diagnosis` 不得自动生成 `potential_etiology` 事实；迁移与新病例一律不自动派生。

---

## 四、47 条候选病因五分类（P1-2，供第二轮临床审核）

> 分类原则：疾病机制＝直接参与发病过程的生物学过程；危险因素＝增加患病概率的个体/行为/全身因素；局部促进因素＝局部解剖/修复体/局部环境因素；临床表现＝客观可见的形态/征象（不是病因，仅作关联记录）；个体病因假设＝需病史/检查逐例确认的归因。**全部条目保持 `UNVERIFIED_HYPOTHESIS`，`diagnostic_weight = null`。**

### 4.1 龋病（7 条）
| 病因编码 | 中文名 | 五分类 |
| --- | --- | --- |
| `CARIOGENIC_BIOFILM` | 致龋生物膜 | 疾病机制 |
| `HIGH_SUGAR_FREQUENCY` | 高糖摄入频率 | 危险因素 |
| `POOR_ORAL_HYGIENE` | 口腔卫生不良 | 危险因素 |
| `LOW_SALIVARY_BUFFER` | 唾液缓冲能力低 | 危险因素 |
| `PIT_FISSURE_MORPHOLOGY` | 窝沟形态深陷 | 局部促进因素 |
| `ROOT_EXPOSURE` | 根面暴露 | 局部促进因素 |
| `RESTORATION_MARGIN_LEAKAGE` | 修复体边缘微漏 | 局部促进因素 |

### 4.2 牙周病（7 条）
| 病因编码 | 中文名 | 五分类 | 说明 |
| --- | --- | --- | --- |
| `PLAQUE_BIOFILM` | 菌斑生物膜 | 疾病机制 | — |
| `CALCULUS` | 牙石 | 局部促进因素 | — |
| `SMOKING` | 吸烟 | 危险因素 | — |
| `DIABETES_MELLITUS` | 糖尿病 | 危险因素 | — |
| `OCCLUSAL_TRAUMA` | 咬合创伤 | 局部促进因素 | **不直接定义为始动病因**（P1-4），仅作共存/促进因素记录，待验证 |
| `RESTORATION_OVERHANG` | 修复体悬突 | 局部促进因素 | — |
| `GENETIC_PREDISPOSITION` | 遗传易感 | 危险因素 | — |

### 4.3 食物嵌塞（6 条）
`POOR_CONTACT_POINT` 邻接关系不良（局部促进）｜`LOST_MARGINAL_RIDGE` 边缘嵴破坏（局部促进）｜`MALOCCLUSION` 牙列不齐（局部促进）｜`OCCLUSAL_MORPHOLOGY` 咬合面形态异常（局部促进）｜`GINGIVAL_RECESSION` 牙龈退缩（临床表现）｜`RESTORATION_OVERHANG` 修复体悬突（局部促进）

### 4.4 牙齿敏感（7 条）
`DENTIN_EXPOSURE` 牙本质暴露（疾病机制）｜`ENAMEL_WEAR` 牙釉质磨耗（临床表现）｜`WEDGE_DEFECT` 楔状缺损（**临床表现**——不得默认归因应力，P1-4）｜`GINGIVAL_RECESSION` 牙龈退缩（临床表现）｜`ACID_EROSION` 酸蚀（临床表现）｜`TRAUMATIC_BRUSHING` 创伤性刷牙（危险因素）｜`RESTORATION_MARGIN_LEAKAGE` 修复体边缘微漏（局部促进）

### 4.5 牙齿磨损（8 条）
`ATTRITION` 磨耗（临床表现）｜`ABRASION` 磨损（临床表现）｜`EROSION` 酸蚀（临床表现）｜`WEDGE_DEFECT` 楔状缺损（临床表现）｜`BRUXISM` 磨牙症（危险因素）｜`ACIDIC_DIET` 酸性饮食（危险因素）｜`GASTROESOPHAGEAL_REFLUX` 胃食管反流（危险因素）｜`OCCLUSAL_TRAUMA` 咬合创伤（危险因素）

### 4.6 牙齿缺失（6 条）
`CARIES` 龋病（疾病机制）｜`PERIODONTAL_DISEASE` 牙周病（疾病机制）｜`TRAUMA` 外伤（个体病因假设）｜`CONGENITAL` 先天缺失（个体病因假设）｜`ORTHODONTIC_EXTRACTION` 正畸拔牙（个体病因假设）｜`IATROGENIC` 医源性（个体病因假设）

### 4.7 牙列不齐（6 条）
`GENETIC` 遗传因素（危险因素）｜`ORAL_HABIT` 口腔不良习惯（危险因素）｜`PREMATURE_PRIMARY_TOOTH_LOSS` 乳牙早失（局部促进）｜`TOOTH_SIZE_DISCREPANCY` 牙量骨量不调（疾病机制）｜`ANKYLOSS` 牙粘连（疾病机制）｜`FRENULUM` 系带异常（局部促进）

> 分类为设计建议，请临床负责人在第二轮审核中逐类确认。

---

## 五、关键结构定义（本版新增/修订字段明细）

### 5.1 牙齿磨损四维（`teeth[].findings.tooth_wear`）
| 维度 | 字段 | 内容 |
| --- | --- | --- |
| 客观形态 | `morphology[]` | WEAR_FACET 磨耗小面 / CUPPING 杯状凹陷 / WEDGE_DEFECT 楔状缺损 / FLATTENING 平坦化 / CRACK / OTHER（原编码保留） |
| 潜在机制 | `potential_mechanisms[]` | 每条含 mechanism、verification_status（默认 UNVERIFIED_HYPOTHESIS）、个体/群体证据；**ABFRACTION 不得默认赋值**（CR-015） |
| 危险因素 | `risk_factors[]` | BRUXISM / ACIDIC_DIET / GASTROESOPHAGEAL_REFLUX / HARD_TOOTHBRUSH / TRAUMATIC_BRUSHING 等 |
| 生物学反应 | `biological_responses[]` | SENSITIVITY / PULP_INVOLVEMENT / SECONDARY_DENTIN 等 |

### 5.2 牙髓与根尖周（`teeth[].pulp`）
- `pulp.diagnosis`：牙髓诊断（牙髓炎/坏死等）。
- `pulp.periapical_diagnosis`：**根尖周诊断（独立）**：NORMAL / APICAL_PERIODONTITIS / ACUTE_APICAL_ABSCESS / CONDENSING_OSTEITIS / PERIAPICAL_GRANULOMA_SUSPECTED / NOT_TESTED / UNKNOWN。
- `pulp.thermal_test` / `pulp.electric_test`：**感觉测试**，结果不等同于血供活力；`pulp.vitality_confirmed` 单独记录血供活力是否经直接证据确认（CR-019）。

### 5.3 牙周（P0-6）
- `teeth[].periodontal_original_summary`：原始汇总（status / raw_record / source_note）**单独保留**。
- `teeth[].periodontal_sites[]`：仅存**实际逐位点测量值**（MB/B/DB/ML/L/DL 的 PD/CAL/BOP/退缩）；**禁止把汇总值复制为六位点**。
- 根分叉：`furcation_anatomy`（SINGLE_ROOT/MULTI_ROOT）＋ `furcation_applicability`（APPLICABLE/NOT_APPLICABLE_SINGLE_ROOT/UNKNOWN）；单根牙不得记 APPLICABLE（CR-018）。

### 5.4 口干（P0-3）
- 主观口干症状：`patient.saliva.xerostomia`（五态）；**语义不明的历史 "false" 映射为 UNKNOWN**，原值与转换依据留痕于 `migration_notes`（action=NOT_MIGRATED_SEMANTIC_UNCLEAR，requires_review=true）。
- 客观唾液功能：`unstimulated` / `stimulated` 分开，含流率、pH、缓冲能力与采集元数据，与主观症状**分开记录、互不替代**。

### 5.5 随访（P1-12）
- `follow_up_status`：PLANNED（计划）/ COMPLETED（已完成）/ CANCELLED / LOST——**区分记录**。
- `related_intervention_ids[]`：关联干预。
- `objective_changes[]`：客观指标变化（indicator/before/after/unit/source_ref）。

### 5.6 患者快照（P1-13）
`patient_snapshots[]`：每次就诊对患者级可变信息（饮食/唾液/反流/睡眠/心理等）留存快照（variable_fields），**后续更新不覆盖历史快照**。

---

## 六、通用数据状态与版本记录

五态（NOT_TESTED/UNKNOWN/NOT_APPLICABLE/NORMAL/ABNORMAL）与"缺失禁止默认 NORMAL"纪律沿用 V1.3 §5.9。

| 版本 | 日期 | 说明 |
| --- | --- | --- |
| V1.0/V1.1 | 2026-12-01 | 历史版本 |
| V1.2 | 2026-12-04（据样例病例） | 历史版本 |
| V1.3 | 2026-12-04 | 八级分层、六要素、病因框架（首轮审核"修改后复审"） |
| **V1.3.2** | 2026-12-04 | **按 A09.3 审核意见 P0/P1 修订（本版）** |

---

> 关联文档：`clinical_data_schema_v1.3.2.json`、`Clinical_Validation_Rules_V1.3.2.md`、`Schema_Migration_V1.2_to_V1.3.2.md`、`PRD_V0.3.1.md`、`CODEX_TASK_V0.3.1.md`、`REVIEW_RESPONSE_A09.3.md`

---

# A09.5-B 集中修订合并说明（V1.3.2）

> 本文件继承 V1.3.2 之前全部已审核模块：八级分层、六要素推理链、47 条候选病因五分类、磨损四维、牙髓与根尖周分离、Angle 牙列级、根分叉适用性、邻接间隙、唾液采集元数据、心理/睡眠/偏好、证据群体与个体分离、干预与随访、患者历史快照。以下只记录本轮变更，不重新设计已经通过审核的模块。

## 一、磨损词表纠正

- `wear_patterns[]` 与 `morphology[]` 仅记录**客观形态**：`WEAR_FACET`（磨耗小面）、`CUPPING`（杯状凹陷）、`WEDGE_DEFECT`（楔状缺损）、`FLATTENING`（平坦化）、`CRACK`、`OTHER`。旧编码 `ATTRITION`、`ABRASION`、`EROSION` 不再作为形态。
- 上述三词归入 `mechanism_hypotheses[].mechanism` / `potential_mechanisms[].mechanism`（潜在机制），默认 `UNVERIFIED_HYPOTHESIS`。
- 楔状缺损不默认归因应力（`ABFRACTION` 需要个体证据，CR-015）。
- 牙本质暴露 `dentin_exposure` 是独立客观表现或敏感发生的基础条件，不是机制、不是病因诊断。

## 二、牙齿丧失三分类

`findings.tooth_loss.loss_category`：`DEVELOPMENTAL_ABSENCE`（发育性缺失）、`DISEASE_RELATED_LOSS`（疾病相关丧失）、`THERAPEUTIC_EXTRACTION`（治疗性拔牙）、`OTHER`、`UNKNOWN`、`NOT_APPLICABLE`。历史不明确值一律 `UNKNOWN`，不得由全口诊断反推。

## 三、证据与因果克制

- `GROUP_EVIDENCE`：群体研究证据；`INDIVIDUAL_EVIDENCE`：患者个体检查/病史证据；`INDIVIDUAL_HYPOTHESIS`：医生个体病因假设。三者分列，不互相替代。
- 文献占位符（`TODO`、`TBD`、`PLACEHOLDER`、`LITERATURE_PENDING`、`文献待补`、空 `source_ref`）不是循证依据；不得进入 VERIFIED 判定。
- `deterministic_causal_claim` 全版本 `false`；`diagnostic_weight` 全局 `null`。VERIFIED 仅表示已有可追溯个体证据，**不授权确定性病因输出**。

## 四、诊断关联

`encounter.diagnosis_records[]` 为权威诊断关联结构：`diagnosis_id`、`diagnosis`、`scope`（TOOTH / SURFACE / PERIODONTAL_SITE / DENTITION / PATIENT）、`target_refs[]`、`evidence_refs[]`。旧 `clinical_diagnosis[]` 仅作兼容字符串列表，**不得自动展开为全口所有牙位**。目标引用格式：`tooth:16`、`surface:16.O`、`perio_site:16.MB`、`DENTITION`、`PATIENT`。

## 五、迁移与覆盖率声明

- 通用迁移程序：`开发工具/migrate_clinical_data.py`；无固定路径、拒绝覆盖输出、完整 `source_archive`、字节级备份、原子提交、CLI 回滚。
- 历史阳性值保留；缺失值填 UNKNOWN/NOT_TESTED；语义不明值保守映射并留痕。
- **未收到 Codex V0.2.2 完整基线包，V1.2 与 V1.3.1 全字段差集核对尚未完成；`migration.coverage_status = PENDING_BASELINE_DIFF`，不得宣称无损迁移全部完成。**
