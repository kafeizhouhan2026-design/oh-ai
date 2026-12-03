# OH-AI 临床数据字典 V1.2（OH-AI Clinical Data Dictionary V1.2）

> 文档版本 V1.2 ｜ 日期 2026-12-01 ｜ 关联任务 A04
> 适用平台：iOS / Android / Windows（含 iPad）
> **合规声明**：本字典仅定义数据结构，不含任何真实患者资料；示例均为虚构测试数据。
> V1.2 新字段见第十三节。V1.1 按原文件留存。

---

## 一、字典概述

本字典定义 OH-AI 口腔病例采集系统的数据标准。V1.2 将数据按**四级关联结构**组织，覆盖七类核心临床问题，并明确临床推理链与数据状态规范。

每个数据字段定义八项要素：中文名称、英文字段名、数据类型、单位、允许值、缺失值编码、采集方法、负责角色。

字段英文命名统一采用 **snake_case**，与 `mock_cases_v1.2.json` 及 JSON Schema 保持一致。

---

## 二、四类关联数据分层（核心结构）

> 数据按四级组织，逐级关联：**患者 → 口腔整体 → 单牙/牙面 → 纵向随访**。

| 层级 | 名称 | 英文名 | 基数关系 | 说明 |
| --- | --- | --- | --- | --- |
| L1 | 患者级 | `patient` | 1 患者 : N 病例 | 人口学、全身疾病、饮食、唾液等跨病例稳定数据 |
| L2 | 口腔整体级 | `oral_exam` | 1 病例 : 1 口腔整体 | 主诉、客观检查、病因假设、最终诊断、咬合、影像 |
| L3 | 单牙及牙面级 | `teeth[]` | 1 口腔 : N 牙 : M 牙面 | FDI 牙位为索引的单牙检查，牙面级细分 |
| L4 | 纵向随访级 | `follow_ups[]` | 1 病例 : N 随访 | 按时间排列的多次随访记录 |

### 2.1 结构示意

```
Case (病例)
├── patient            L1 患者级
│   ├── demographics
│   ├── systemic
│   ├── diet
│   └── saliva
├── oral_exam          L2 口腔整体级
│   ├── chief_complaint        主诉
│   ├── objective_findings     客观检查
│   ├── etiology_hypothesis    医生病因假设
│   ├── final_diagnosis        最终诊断
│   ├── occlusion
│   └── imaging
├── teeth[]            L3 单牙及牙面级
│   ├── fdi_number             牙位编号
│   ├── tooth_status           牙齿状态
│   ├── findings{}             单牙检查（七类问题）
│   └── surfaces[]             牙面级
└── follow_ups[]       L4 纵向随访级
```

---

## 三、临床推理链区分（强制区分，禁止混用）

> 四个环节必须分别记录，不得相互覆盖或默认推导。

| 环节 | 英文字段名 | 定义 | 数据来源 | 记录要点 |
| --- | --- | --- | --- | --- |
| 患者主诉 | `chief_complaint` | 患者主观描述的症状与诉求 | 患者自述 | 保留患者原话，不作医学改写 |
| 客观检查结果 | `objective_findings` | 医师通过视诊、探诊、叩诊、影像等获得的客观所见 | 临床检查 | 只记录"观察到什么"，不含推断 |
| 医生病因假设 | `etiology_hypothesis` | 医师基于主诉与客观检查作出的病因推断 | 医师判断 | 可多条、可后续修正，须标注依据 |
| 最终诊断 | `final_diagnosis` | 经检查与推理后确定的诊断结论 | 医师判断 | 须与假设区分，可引用假设但需独立记录 |

**关键规则**：
- 不得将"主诉"直接等同于"最终诊断"。
- 不得将"病因假设"自动升级为"最终诊断"，须经确认。
- 客观检查结果为缺失时，不得反向推断出诊断。

---

## 四、数据状态规范（含"禁止缺失默认正常"）

### 4.1 统一数据状态（data_status）

| 状态 | 英文码 | 含义 | 是否代表"正常" |
| --- | --- | --- | --- |
| 未检查 | `NOT_TESTED` | 未执行该项检查 | ❌ 否 |
| 未知 | `UNKNOWN` | 信息不可得 | ❌ 否 |
| 不适用 | `NOT_APPLICABLE` | 该检查对当前对象不适用 | ❌ 否 |
| 正常 | `NORMAL` | 经检查确认无异常 | ✅ 是 |
| 异常 | `ABNORMAL` | 经检查确认存在异常 | ❌ 否（为异常） |

### 4.2 缺失值编码（与状态区分）

> 缺失值编码用于标记"数据缺失"，**不等于**数据状态"正常"。

| 编码 | 含义 |
| --- | --- |
| `NULL` | 空值（尚未填写） |
| `NOT_RECORDED` | 应记录但未记录 |
| `PATIENT_DECLINED` | 患者拒绝提供 |

### 4.3 强制规则（A03 安全要求）

> **严禁将缺失数据默认判定为正常。**

1. `NOT_TESTED` / `UNKNOWN` / `NOT_APPLICABLE` / `NULL` / `NOT_RECORDED` / `PATIENT_DECLINED` **均不得**被系统或接口默认为 `NORMAL`。
2. 只有当检查被实际执行且结果无异常时，方可记录为 `NORMAL`。
3. 系统导出、统计分析、智能辅助诊疗须将"未检查/缺失"与"正常"分别计数，不得合并。
4. 任何"正常"结论都必须有对应的客观检查记录支撑。
5. 数据状态为必填字段，禁止留空。

---

## 五、通用规范

### 5.1 数据类型（data_type）

| 代码 | 含义 |
| --- | --- |
| `STRING` | 字符串 |
| `INTEGER` | 整数 |
| `FLOAT` | 浮点数 |
| `BOOLEAN` | 布尔值 |
| `ENUM` | 枚举 |
| `DATE` | 日期（YYYY-MM-DD） |
| `ARRAY` | 数组 |
| `OBJECT` | 对象 |
| `TEXT` | 长文本 |
| `FILE_REF` | 文件引用（仅文件名，不含真实影像） |

### 5.2 采集方法（collection_method）

`SYSTEM_AUTO`（系统自动生成）/ `PATIENT_REPORTED`（患者自述自填）/ `CLINICIAN_INTERVIEW`（医师问诊）/ `CLINICAL_EXAMINATION`（临床检查）/ `DEVICE_MEASUREMENT`（设备测量）/ `IMAGING_EXAMINATION`（影像检查）/ `LABORATORY_TEST`（实验室检查）

### 5.3 负责角色（responsible_role）

`SYSTEM` / `DENTIST` / `PERIODONTIST` / `ORTHODONTIST` / `RADIOLOGIST` / `NURSE` / `PATIENT` / `RESEARCHER`

### 5.4 FDI 牙位编号（ISO 3950）

| 象限 | 编号范围 | 说明 |
| --- | --- | --- |
| 右上（UR） | 11–18 | 中切牙至第三磨牙 |
| 左上（UL） | 21–28 | 中切牙至第三磨牙 |
| 左下（LL） | 31–38 | 中切牙至第三磨牙 |
| 右下（LR） | 41–48 | 中切牙至第三磨牙 |

牙面编码：`O` 咬合面 / `M` 近中面 / `D` 远中面 / `B` 颊面 / `L` 舌面 / `I` 切缘（前牙）。

### 5.5 字段命名

所有字段采用 snake_case；对象键名即英文字段名；路径如 `patient.systemic` 表示层级位置。

---

## 六、L1 患者级数据（patient）

> 路径：`patient`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 患者化名 | `patient_pseudonym` | STRING | — | 虚构化名 PATIENT_X | `NOT_RECORDED` | 系统自动生成 | 系统 |
| 年龄组 | `age_group` | ENUM | — | 0_9 / 10_19 / 20_29 / 30_39 / 40_49 / 50_59 / 60_69 / 70_79 / 80_PLUS | `UNKNOWN` | 患者自述 | 患者 / 护士 |
| 性别 | `sex` | ENUM | — | M / F / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |
| 全身疾病史 | `systemic_disease_history` | ARRAY | — | NONE / DIABETES / HYPERTENSION / OSTEOPOROSIS / AUTOIMMUNE / OTHER | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 糖尿病状态 | `diabetes_status` | ENUM | — | NO / CONTROLLED / UNCONTROLLED / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 高血压 | `hypertension` | ENUM | — | NO / CONTROLLED / UNCONTROLLED / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 自身免疫病 | `autoimmune_disease` | ENUM | — | NO / YES / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 用药史 | `medication_history` | ARRAY | — | NONE / 药物代码（虚构） | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 过敏史 | `allergy_history` | ARRAY | — | NONE / 过敏原代码（虚构） | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 吸烟状况 | `smoking_status` | ENUM | — | NEVER / FORMER / CURRENT / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |
| 饮酒状况 | `alcohol_use` | ENUM | — | NEVER / OCCASIONAL / SOCIAL / HEAVY / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |
| 糖摄入频率 | `sugar_intake_frequency` | ENUM | — | NEVER / RARELY / OCCASIONAL / WEEKLY / DAILY | `UNKNOWN` | 患者自填 | 患者 |
| 酸性饮料频率 | `acidic_drink_frequency` | ENUM | — | NEVER / RARELY / OCCASIONAL / WEEKLY / DAILY | `UNKNOWN` | 患者自填 | 患者 |
| 刷牙频率 | `brushing_frequency` | ENUM | — | NEVER / ONCE_DAILY / TWICE_DAILY / GT_TWICE | `UNKNOWN` | 患者自填 | 患者 |
| 刷牙方法 | `brushing_method` | ENUM | — | BASS / HORIZONTAL / ROLL / OTHER | `UNKNOWN` | 患者自填 | 患者 |
| 牙线使用 | `flossing` | ENUM | — | NEVER / OCCASIONAL / DAILY | `UNKNOWN` | 患者自填 | 患者 |
| 唾液流率 | `saliva_flow_rate` | FLOAT | mL/min | 0–5 | `NOT_TESTED` | 设备测量 | 研究员 |
| 唾液 pH | `saliva_ph` | FLOAT | — | 4.0–8.5 | `NOT_TESTED` | 实验室检查 | 研究员 |
| 缓冲能力 | `buffering_capacity` | ENUM | — | LOW / MEDIUM / HIGH | `NOT_TESTED` | 实验室检查 | 研究员 |
| 口干 | `xerostomia` | ENUM | — | "true" / "false" / "UNKNOWN" | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 唾液采集方法（历史来源未明） | `saliva_collection_method` | ENUM | — | NOT_APPLICABLE | 省略 | 迁移 | 系统 |

---

## 七、L2 口腔整体级数据（oral_exam）

> 路径：`oral_exam`。临床推理链四要素见第三节。

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 病例编号 | `case_no` | STRING | — | 格式 OHAI-YYYYMMDD-NNN（3 位序号） | `NULL` | 系统自动生成 | 系统 |
| 就诊日期 | `visit_date` | DATE | — | YYYY-MM-DD | `NOT_RECORDED` | 系统自动生成 | 系统 |
| 病例状态 | `case_status` | ENUM | — | DRAFT / SAVED / SUBMITTED / ARCHIVED | `UNKNOWN` | 系统自动生成 | 系统 |
| 患者主诉 | `chief_complaint` | ARRAY | — | 患者原话条目 | `NOT_RECORDED` | 患者自述 | 患者 |
| 客观检查结果 | `objective_findings` | TEXT | — | 视诊/探诊/叩诊/影像所见 | `NOT_RECORDED` | 临床检查 | 口腔医师 |
| 医生病因假设 | `etiology_hypothesis` | ARRAY | — | 假设条目（含依据） | `NOT_RECORDED` | 医师判断 | 口腔医师 |
| 最终诊断 | `final_diagnosis` | ARRAY | — | DENTAL_CARIES / PERIODONTAL_DISEASE / FOOD_IMPACTION / TOOTH_SENSITIVITY / TOOTH_WEAR / TOOTH_LOSS / MALOCCLUSION / NONE | `NOT_RECORDED` | 医师判断 | 口腔医师 |
| 咬合关系 | `occlusal_relationship` | ENUM | — | CLASS_I / CLASS_II / CLASS_III / NOT_TESTED | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 咬合接触点数 | `occlusal_contact_count` | INTEGER | 个 | 0–32 | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 早接触 | `premature_contact` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 咬合干扰 | `occlusal_interference` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 咀嚼功能 | `masticatory_function` | ENUM | — | NORMAL / REDUCED / IMPAIRED / NOT_TESTED | `NOT_TESTED` | 医师问诊 | 口腔医师 |
| 颞下颌关节症状 | `tmj_symptoms` | ARRAY | — | NONE / CLICKING / PAIN / LOCKING | `NOT_APPLICABLE` | 医师问诊 | 口腔医师 |
| 影像类型 | `imaging_type` | ENUM | — | PERIAPICAL / PANORAMIC / CBCT / NOT_TESTED | `NOT_TESTED` | 影像检查 | 放射医师 |
| 影像所见 | `imaging_findings` | TEXT | — | 诊断描述文本 | `NOT_RECORDED` | 影像诊断 | 放射医师 |
| 影像文件引用 | `imaging_image_ref` | FILE_REF | — | 虚构文件名 MOCK_IMG_*.png / .jpg / .jpeg / .webp | `NOT_APPLICABLE` | 系统关联 | 系统 / 放射医师 |
| 牙槽骨吸收 | `periodontal_bone_loss` | ENUM | — | NONE / MILD / MODERATE / SEVERE / NOT_TESTED | `NOT_TESTED` | 影像诊断 | 放射医师 |
| 根尖病变 | `periapical_lesion` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 影像诊断 | 放射医师 |

---

## 八、L3 单牙及牙面级数据（teeth[]）

> 路径：`teeth[]`。以 FDI 牙位为索引，每颗牙含状态、七类问题检查结果、牙面级细分。
> **所有检查状态字段均使用 4.1 的 `data_status` 枚举，禁止缺失默认正常。**

### 8.1 单牙基础结构

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| FDI 牙位编号 | `fdi_number` | STRING | — | 11–18 / 21–28 / 31–38 / 41–48 | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙齿状态 | `tooth_status` | ENUM | — | PRESENT / MISSING / IMPLANT / NOT_TESTED | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 牙齿松动度 | `tooth_mobility` | ENUM | — | NONE / I / II / III / NOT_TESTED | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 根分叉病变 | `furcation_involvement` | ENUM | — | NONE / CLASS_I / CLASS_II / CLASS_III / NOT_APPLICABLE / NOT_TESTED | `NOT_TESTED` | 临床检查 | 牙周医师 |

### 8.2 单牙检查发现（findings{}）

> 七类核心临床问题在单牙级的检查状态。每类均含 `data_status` 与专项字段。

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 龋病检查状态 | `caries.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 龋病类型 | `caries.type` | ENUM | — | PIT_FISSURE / SMOOTH / ROOT / RECURRENT / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 龋病程度 | `caries.severity` | ENUM | — | INITIAL / MODERATE / DEEP / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙周病检查状态 | `periodontal.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 探诊深度 | `periodontal.probing_depth` | FLOAT | mm | 0–15 | `NOT_TESTED` | 设备测量 | 牙周医师 |
| 临床附着丧失 | `periodontal.attachment_loss` | FLOAT | mm | 0–15 | `NOT_TESTED` | 设备测量 | 牙周医师 |
| 探诊出血 | `periodontal.bleeding_on_probing` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 食物嵌塞检查状态 | `food_impaction.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 嵌塞类型 | `food_impaction.type` | ENUM | — | VERTICAL / HORIZONTAL / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙齿敏感检查状态 | `sensitivity.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 敏感刺激因素 | `sensitivity.trigger` | ENUM | — | COLD / HOT / ACID / MECHANICAL / SWEET / NOT_APPLICABLE | `NOT_APPLICABLE` | 医师问诊 | 口腔医师 |
| 敏感程度 | `sensitivity.degree` | ENUM | — | MILD / MODERATE / SEVERE / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙齿磨损检查状态 | `tooth_wear.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 磨损程度 | `tooth_wear.severity` | ENUM | — | MILD / MODERATE / SEVERE / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙齿缺失检查状态 | `tooth_loss.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 缺失原因 | `tooth_loss.reason` | ENUM | — | CARIES / PERIODONTAL / TRAUMA / CONGENITAL / OTHER / NOT_APPLICABLE | `NOT_APPLICABLE` | 医师问诊 | 口腔医师 |
| 修复状态 | `tooth_loss.prosthesis` | ENUM | — | NONE / FIXED / REMOVABLE / IMPLANT / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙列不齐检查状态 | `malocclusion.status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 正畸医师 |
| 安氏分类 | `malocclusion.angle_class` | ENUM | — | CLASS_I / CLASS_II / CLASS_III / NOT_APPLICABLE | `NOT_APPLICABLE` | 临床检查 | 正畸医师 |
| 拥挤量 | `malocclusion.crowding` | FLOAT | mm | 0–20 | `NOT_TESTED` | 设备测量 | 正畸医师 |

### 8.3 牙面级结构（surfaces[]）

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 牙面编码 | `surface_code` | ENUM | — | O / M / D / B / L / I | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 牙面状态 | `surface_status` | ENUM | — | NORMAL / ABNORMAL / NOT_TESTED / UNKNOWN / NOT_APPLICABLE | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 牙面表现 | `surface_findings` | ARRAY | — | CARIES / FILLING / WEAR / FRACTURE / OTHER，可多选 | 省略或空数组，结合牙面状态解释 | 临床检查 | 口腔医师 |

---

## 九、L4 纵向随访级数据（follow_ups[]）

> 路径：`follow_ups[]`。按时间排列的多次随访记录，支持纵向追踪。

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 随访序号 | `follow_up_no` | INTEGER | — | 正整数，按时间递增 | `NULL` | 系统自动生成 | 系统 |
| 随访日期 | `follow_up_date` | DATE | — | YYYY-MM-DD | `NOT_RECORDED` | 系统记录 | 系统 |
| 随访间隔 | `follow_up_interval` | ENUM | — | 1W / 1M / 3M / 6M / 12M | `NOT_APPLICABLE` | 医师判断 | 口腔医师 |
| 随访结果 | `follow_up_outcome` | ENUM | — | NOT_RECORDED / IMPROVED / STABLE / WORSENED / LOST | `NOT_RECORDED` | 随访记录 | 口腔医师 |
| 症状变化 | `symptom_change` | ENUM | — | RESOLVED / REDUCED / UNCHANGED / WORSENED / NOT_RECORDED | `NOT_RECORDED` | 随访记录 | 口腔医师 |
| 患者依从性 | `patient_compliance` | ENUM | — | GOOD / FAIR / POOR / NOT_RECORDED | `NOT_RECORDED` | 随访记录 | 口腔医师 |
| 随访备注 | `follow_up_note` | TEXT | — | 备注文本 | `NOT_RECORDED` | 随访记录 | 口腔医师 |

---

## 十、七类核心临床问题覆盖对照

| 核心临床问题 | L2 最终诊断枚举 | L3 单牙 findings 键 | 覆盖状态 |
| --- | --- | --- | --- |
| 龋病 | `DENTAL_CARIES` | `caries` | ✅ |
| 牙周病 | `PERIODONTAL_DISEASE` | `periodontal` | ✅ |
| 食物嵌塞 | `FOOD_IMPACTION` | `food_impaction` | ✅ |
| 牙齿敏感 | `TOOTH_SENSITIVITY` | `sensitivity` | ✅ |
| 牙齿磨损 | `TOOTH_WEAR` | `tooth_wear` | ✅ |
| 牙齿缺失 | `TOOTH_LOSS` | `tooth_loss` | ✅ |
| 牙齿排列不齐 | `MALOCCLUSION` | `malocclusion` | ✅ |

---

## 十一、V1.2 校验范围

| 校验项 | 结论 |
| --- | --- |
| 四类关联数据分层完整 | ✅ 患者级 / 口腔整体级 / 单牙牙面级 / 纵向随访级 |
| 七类核心临床问题全覆盖 | ✅ |
| FDI 牙位与单牙检查结构 | ✅ 含牙面级细分 |
| 主诉/客观检查/病因假设/最终诊断区分 | ✅ 独立字段，强制区分 |
| 未检查/未知/不适用/正常/异常状态定义 | ✅ 统一 data_status 枚举 |
| 禁止缺失默认正常 | ✅ 明文强制规则 4.3 |
| 数据与 JSON Schema 一致 | ✅ 见 `clinical_data_schema_v1.2.json` |

---

## 十二、版本记录

| 版本 | 日期 | 变更说明 |
| --- | --- | --- |
| V1.0 | 2026-12-01 | 首版：7 类疾病 + 6 类共同数据，每字段八要素 |
| V1.1 | 2026-12-01 | 四类关联数据分层、FDI 单牙/牙面结构、临床推理链区分、统一数据状态、禁止缺失默认正常 |
| V1.2 | 2026-12-01 | 稳定身份、分方法唾液、位点级牙周、邻接间隙、独立牙髓与多表现记录 |

## 十三、A04 新增及变更字段

| 中文名称 | 路径 | 类型 | 单位 | 允许值 | 缺失处理 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 结构版本 | `schema_version` | 字符串 | — | 固定 1.2 | 必填 | 自动 | 系统 |
| 患者编号 | `patient_id` | 字符串 | — | 1–96 位英数、下划线、连字符，首位为英数。同一虚构患者可关联多次就诊 | 必填 | 自动创建或从已确认患者复用 | 系统 |
| 就诊编号 | `encounter_id` | 字符串 | — | 同上。一次就诊一个编号，同浏览器内唯一 | 必填 | 自动 | 系统 |
| 反流症状频率 | `patient.systemic.reflux_frequency` | 枚举 | — | 见下文频率枚举 | 省略或 UNKNOWN | 问诊 | 医师 |
| 酸性食物频率 | `patient.diet.acidic_food_frequency` | 枚举 | — | 见下文频率枚举 | 省略或 UNKNOWN | 自述 | 患者 |
| 餐间糖暴露频率 | `patient.diet.between_meal_sugar_frequency` | 枚举 | — | 见下文频率枚举 | 省略或 UNKNOWN | 自述 | 患者 |
| 分方法唾液测量 | `patient.saliva.unstimulated` / `stimulated` | 对象 | mL/min、pH | 分别采集非刺激性及刺激性全唾液。子字段 `saliva_flow_rate` 0–5、`saliva_ph` 4–8.5、`buffering_capacity` LOW/MEDIUM/HIGH/NOT_TESTED | 可省略；测量值可为 null | 采集和测量 | 研究员 |
| 牙周位点 | `teeth[].findings.periodontal.sites` | 对象 | — | MB 近中颊、B 颊、DB 远中颊、ML 近中舌/腭、L 舌/腭、DL 远中舌/腭 | 无记录可省略 | 探诊 | 牙周医师 |
| 牙周位点测量 | `sites.<位点>.status/probing_depth/attachment_loss/bleeding_on_probing` | 枚举及数字 | mm | 状态必填、深度及附着丧失 0–15、出血用五态 | 未知、未检查或不适用的位点禁止填写数值或标记已检查的出血结果 | 探诊 | 牙周医师 |
| 磨损形态 | `teeth[].findings.tooth_wear.manifestations` | 枚举数组 | — | WEDGE 楔形、WEAR_FACET 磨耗小面、CUPPING 杯状凹陷、FLATTENING 变平、OTHER 其他 | 可省略，禁止重复 | 客观检查 | 医师 |
| 磨损机制假设 | `teeth[].findings.tooth_wear.mechanism_hypotheses[]` | 对象数组 | — | `mechanism` 为 ATTRITION、ABRASION、EROSION、OTHER，`basis` 为非空依据。允许并存 | 可省略 | 医师推理 | 医师 |
| 邻接间隙食物嵌塞 | `oral_exam.interproximal_food_impaction[]` | 对象数组 | — | `space` 为相邻牙位升序对，如 16-17、11-21、31-41。`status` 五态必填。`type` 为 VERTICAL/HORIZONTAL/MIXED/UNKNOWN。`notes` 为备注 | 可省略；间隙不可重复 | 问诊及检查 | 医师 |
| 牙髓及根尖检查 | `teeth[].pulp_exam` | 对象 | — | `status` 五态必填，`cold_response` 正常、减弱、持续、无反应、未检查或未知。`electric_response` 有反应、无反应、未检查或未知。`percussion` 与 `palpation` 各用五态；`notes` 为备注 | 整项可省略 | 冷测、电测、叩触诊 | 医师 |
| V0.1 原记录 | `legacy_v0_1` | 对象 | — | 原始 id、created、updated、values 和 photos | 仅升级时存在 | 显式确认迁移 | 系统 |

频率枚举为 NEVER、RARELY、OCCASIONAL、WEEKLY、DAILY、MULTIPLE_DAILY、UNKNOWN。频率记录保留原始自述分类，避免把类别换算成未经记录的次数。冷测与电测记录反应，最终诊断由医师单独填写。

跨字段规则由 Schema 检查重复 FDI、同牙重复牙面、重复邻接间隙、前牙与后牙可用牙面、缺失牙与牙髓/牙面/牙周位点记录的组合、未检查牙面的表现、检查状态与位点或牙髓结果的组合，以及 NONE 与其他最终诊断的互斥。应用另检查随访日期及序号顺序、保存后的编号不变和多标签页的陈旧写入。Schema 的格式校验需显式启用 Draft 2020-12 的日期格式检查。

[Schema V1.2](../schemas/clinical_data_schema_v1.2.json) · [迁移说明](MIGRATION.md)

## 十四、A06.1 条件校验补充

| 适用场景 | 当前检查字段 | 合法取值与历史保留 |
| --- | --- | --- |
| 缺失牙位 `MISSING` | `teeth[].findings.caries` | 可省略，或仅记 `NOT_TESTED`、`UNKNOWN`、`NOT_APPLICABLE`。龋损类型与程度只能省略或标为 `NOT_APPLICABLE`。历史龋病另记录在 `teeth[].history.caries`。 |
| 缺失牙位或种植体 `IMPLANT` | `teeth[].pulp_exam` | 可省略，或仅记录上述三种未确认状态。冷测、电测、叩诊、触诊及检查备注不出现在当前牙髓项。既往天然牙检查放在 `teeth[].history.pulp_exam`；历史背景可放在 `teeth[].history.notes`。 |
| 邻接间隙 | `oral_exam.interproximal_food_impaction[].type` | 只有 `ABNORMAL` 可记录已确认的垂直、水平或混合型。其余状态可省略类型或填 `UNKNOWN`。 |

五态各自保留，依次表示未检查、未知、不适用、正常、异常。缺项保持未记录，任何状态都不会被自动转为正常。历史项保留原记录的状态与数值，仅表示旧资料，无当前检查含义。上述条件用于表单反馈、Schema、正式保存和编辑、以及本地 V1.2 JSON 导入。草稿允许必填项尚未填齐，但已填写的临床组合仍须符合条件校验。
