# OH-AI 临床数据字典 V1.0（OH-AI Clinical Data Dictionary V1.0）

> 文档版本：V1.0 ｜ 日期：2026-12-01 ｜ 关联任务：P0-2
> 适用范围：iOS / Android / Windows 跨平台病例采集与科研数据结构化
> **合规声明**：本字典仅定义数据结构，不含任何真实患者资料；示例均为虚构测试数据。

---

## 一、字典概述

本字典定义 OH-AI 口腔病例采集系统的数据标准，覆盖 **7 类口腔疾病专项数据** 与 **6 类共同数据**，并为每个字段定义八项要素：

1. 中文名称
2. 英文字段名
3. 数据类型
4. 单位
5. 允许值
6. 缺失值编码
7. 采集方法
8. 负责角色

字段英文命名统一采用 **snake_case**，与 `模拟病例/mock_cases.json` 及后续技术接口保持一致。

---

## 二、通用规范

### 2.1 数据类型（data_type）

| 代码 | 含义 |
| --- | --- |
| `STRING` | 字符串 |
| `INTEGER` | 整数 |
| `FLOAT` | 浮点数 |
| `BOOLEAN` | 布尔值（true / false） |
| `ENUM` | 枚举（取值见"允许值"） |
| `DATE` | 日期（YYYY-MM-DD） |
| `ARRAY` | 数组（元素取值见"允许值"） |
| `TEXT` | 长文本 |
| `FILE_REF` | 文件引用（仅文件名，不含真实影像） |

### 2.2 缺失值编码（missing_value_code）— 全局统一

| 编码 | 含义 |
| --- | --- |
| `UNKNOWN` | 未知 / 信息不可得 |
| `NOT_APPLICABLE` | 不适用 |
| `NOT_RECORDED` | 应记录但未记录 |
| `NOT_TESTED` | 未进行检查 / 检测 |
| `PATIENT_DECLINED` | 患者拒绝提供 |
| `NULL` | 空值（尚未填写） |

### 2.3 采集方法（collection_method）

| 代码 | 含义 |
| --- | --- |
| `SYSTEM_AUTO` | 系统自动生成 |
| `PATIENT_REPORTED` | 患者自述 / 自填问卷 |
| `CLINICIAN_INTERVIEW` | 医师问诊 |
| `CLINICAL_EXAMINATION` | 临床检查 |
| `DEVICE_MEASUREMENT` | 设备测量 |
| `IMAGING_EXAMINATION` | 影像检查 |
| `LABORATORY_TEST` | 实验室检查 |

### 2.4 负责角色（responsible_role）

| 代码 | 含义 |
| --- | --- |
| `SYSTEM` | 系统 |
| `DENTIST` | 口腔医师 |
| `PERIODONTIST` | 牙周医师 |
| `ORTHODONTIST` | 正畸医师 |
| `RADIOLOGIST` | 放射医师 |
| `NURSE` | 护士 |
| `PATIENT` | 患者 |
| `RESEARCHER` | 研究员 |

### 2.5 牙位编码

牙位采用 **FDI 两位编号系统**（11–48），数组字段以 FDI 编号表示；相邻牙位对以下划线连接，如 `36_37`。

### 2.6 字段路径说明

英文字段名为 JSON 中的键名；模块标题中的路径（如 `cases[].caries`）表示其在数据结构中的位置。

---

## 三、病例基本信息（case_base）

> 路径：`cases[]`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 病例编号 | `case_no` | STRING | — | 格式 OHAI-YYYYMMDD-NNNN | `NULL` | 系统自动生成 | 系统 |
| 患者化名 | `patient_pseudonym` | STRING | — | 虚构化名 PATIENT_X | `NOT_RECORDED` | 系统自动生成 | 系统 |
| 年龄组 | `age_group` | ENUM | — | 10_19 / 20_29 / 30_39 / 40_49 / 50_59 / 60_69 / 70_79 / 80_PLUS | `UNKNOWN` | 患者自述 | 患者 / 护士 |
| 性别 | `sex` | ENUM | — | M / F / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |
| 就诊日期 | `visit_date` | DATE | — | YYYY-MM-DD | `NOT_RECORDED` | 系统自动生成 | 系统 |
| 病例状态 | `case_status` | ENUM | — | DRAFT / SAVED / SUBMITTED / ARCHIVED | `UNKNOWN` | 系统自动生成 | 系统 |
| 主诊断 | `primary_diagnosis` | ENUM | — | DENTAL_CARIES / PERIODONTAL_DISEASE / FOOD_IMPACTION / TOOTH_SENSITIVITY / TOOTH_WEAR / TOOTH_LOSS / MALOCCLUSION | `UNKNOWN` | 临床检查 | 口腔医师 |

---

## 四、疾病专项数据

### 4.1 龋病（caries）

> 路径：`cases[].caries`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在龋病 | `caries_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 口腔医师 |
| 龋齿数量 | `caries_tooth_count` | INTEGER | 颗 | 0–32 | `UNKNOWN` | 临床检查 | 口腔医师 |
| 龋坏牙位 | `caries_teeth` | ARRAY | — | FDI 牙位（11–48） | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 龋病类型 | `caries_type` | ENUM | — | PIT_FISSURE / SMOOTH / ROOT / RECURRENT | `UNKNOWN` | 临床检查 | 口腔医师 |
| 龋病程度 | `caries_severity` | ENUM | — | INITIAL / MODERATE / DEEP | `UNKNOWN` | 临床检查 | 口腔医师 |
| 龋病活动性 | `caries_activity` | ENUM | — | ACTIVE / INACTIVE | `UNKNOWN` | 临床检查 | 口腔医师 |
| dmft 指数 | `dmft_index` | INTEGER | — | 0–32 | `UNKNOWN` | 临床检查 | 口腔医师 |

### 4.2 牙周病（periodontal）

> 路径：`cases[].periodontal`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在牙周病 | `periodontal_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 牙周医师 |
| 最大探诊深度 | `probing_depth_max` | FLOAT | mm | 0–15 | `NOT_TESTED` | 设备测量 | 牙周医师 |
| 探诊出血 | `bleeding_on_probing` | BOOLEAN | — | true / false | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 临床附着丧失 | `clinical_attachment_loss` | FLOAT | mm | 0–15 | `NOT_TESTED` | 设备测量 | 牙周医师 |
| 菌斑指数 | `plaque_index` | INTEGER | — | 0–3 | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 牙石指数 | `calculus_index` | INTEGER | — | 0–3 | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 牙齿松动度 | `tooth_mobility` | ENUM | — | NONE / I / II / III | `NOT_TESTED` | 临床检查 | 牙周医师 |
| 根分叉病变 | `furcation_involvement` | ENUM | — | NONE / CLASS_I / CLASS_II / CLASS_III | `NOT_APPLICABLE` | 临床检查 | 牙周医师 |
| 牙周炎分期 | `periodontal_stage` | ENUM | — | I / II / III / IV | `UNKNOWN` | 临床诊断 | 牙周医师 |

### 4.3 食物嵌塞（food_impaction）

> 路径：`cases[].food_impaction`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在食物嵌塞 | `food_impaction_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 口腔医师 |
| 嵌塞部位 | `impaction_site` | STRING | — | FDI 牙位对，如 36_37 | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 嵌塞类型 | `impaction_type` | ENUM | — | VERTICAL / HORIZONTAL | `UNKNOWN` | 临床检查 | 口腔医师 |
| 嵌塞频率 | `impaction_frequency` | ENUM | — | OCCASIONAL / FREQUENT / CONSTANT | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 嵌塞症状 | `impaction_symptoms` | ARRAY | — | GUM_PAIN / BLEEDING / BAD_BREATH / ASYMPTOMATIC | `NOT_APPLICABLE` | 医师问诊 | 口腔医师 |

### 4.4 牙齿敏感（sensitivity）

> 路径：`cases[].sensitivity`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在牙齿敏感 | `sensitivity_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 口腔医师 |
| 敏感牙位 | `sensitivity_teeth` | ARRAY | — | FDI 牙位（11–48） | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 刺激因素 | `sensitivity_trigger` | ENUM | — | COLD / HOT / ACID / MECHANICAL / SWEET | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 敏感程度 | `sensitivity_degree` | ENUM | — | MILD / MODERATE / SEVERE | `UNKNOWN` | 临床检查 | 口腔医师 |
| 持续时间 | `sensitivity_duration` | ENUM | — | SHORT / MODERATE / LONG | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 感觉测试结果 | `sensory_test_result` | ENUM | — | NEGATIVE_COLD / POSITIVE_COLD / POSITIVE_HEAT / NOT_TESTED | `NOT_TESTED` | 临床检查 | 口腔医师 |

### 4.5 牙齿磨损（tooth_wear）

> 路径：`cases[].tooth_wear`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在牙齿磨损 | `tooth_wear_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 口腔医师 |
| 磨损类型 | `wear_type` | ENUM | — | ATTRITION / ABRASION / EROSION / WEDGE | `UNKNOWN` | 临床检查 | 口腔医师 |
| 磨损牙位 | `wear_teeth` | ARRAY | — | FDI 牙位（11–48） | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 磨损程度 | `wear_severity` | ENUM | — | MILD / MODERATE / SEVERE | `UNKNOWN` | 临床检查 | 口腔医师 |
| 磨损面数 | `wear_surface_count` | INTEGER | 个 | 0–128 | `NOT_TESTED` | 临床检查 | 口腔医师 |

### 4.6 牙齿缺失（tooth_loss）

> 路径：`cases[].tooth_loss`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在牙齿缺失 | `tooth_loss_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 口腔医师 |
| 缺失牙位 | `missing_teeth` | ARRAY | — | FDI 牙位（11–48） | `NOT_APPLICABLE` | 临床检查 | 口腔医师 |
| 缺失原因 | `missing_reason` | ENUM | — | CARIES / PERIODONTAL / TRAUMA / CONGENITAL / OTHER | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 缺失时长 | `missing_duration` | ENUM | — | LT_1Y / 1_5Y / GT_5Y / CONGENITAL | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 修复状态 | `prosthesis_status` | ENUM | — | NONE / FIXED / REMOVABLE / IMPLANT | `UNKNOWN` | 临床检查 | 口腔医师 |

### 4.7 牙列不齐（malocclusion）

> 路径：`cases[].malocclusion`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否存在牙列不齐 | `malocclusion_present` | BOOLEAN | — | true / false | `UNKNOWN` | 临床检查 | 正畸医师 |
| 安氏分类 | `angle_class` | ENUM | — | CLASS_I / CLASS_II / CLASS_III | `UNKNOWN` | 临床检查 | 正畸医师 |
| 拥挤量 | `crowding_amount` | FLOAT | mm | 0–20 | `NOT_TESTED` | 设备测量 | 正畸医师 |
| 覆盖 | `overjet` | FLOAT | mm | 0–20 | `NOT_TESTED` | 设备测量 | 正畸医师 |
| 覆合 | `overbite` | FLOAT | mm | 0–15 | `NOT_TESTED` | 设备测量 | 正畸医师 |
| 中线偏斜 | `midline_discrepancy` | FLOAT | mm | 0–10 | `NOT_TESTED` | 设备测量 | 正畸医师 |
| 反合 | `crossbite` | BOOLEAN | — | true / false | `NOT_TESTED` | 临床检查 | 正畸医师 |

---

## 五、共同数据

### 5.1 全身疾病（systemic）

> 路径：`cases[].systemic`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 全身疾病史 | `systemic_disease_history` | ARRAY | — | NONE / DIABETES / HYPERTENSION / OSTEOPOROSIS / AUTOIMMUNE / OTHER | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 糖尿病状态 | `diabetes_status` | ENUM | — | NO / CONTROLLED / UNCONTROLLED / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 高血压 | `hypertension` | ENUM | — | NO / CONTROLLED / UNCONTROLLED / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 自身免疫病 | `autoimmune_disease` | ENUM | — | NO / YES / UNKNOWN | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 用药史 | `medication_history` | ARRAY | — | NONE / 药物代码（虚构） | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 过敏史 | `allergy_history` | ARRAY | — | NONE / 过敏原代码（虚构） | `NOT_RECORDED` | 医师问诊 | 口腔医师 |
| 吸烟状况 | `smoking_status` | ENUM | — | NEVER / FORMER / CURRENT / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |
| 饮酒状况 | `alcohol_use` | ENUM | — | NEVER / OCCASIONAL / SOCIAL / HEAVY / UNKNOWN | `UNKNOWN` | 患者自述 | 患者 |

### 5.2 饮食（diet）

> 路径：`cases[].diet`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 糖摄入频率 | `sugar_intake_frequency` | ENUM | — | NEVER / RARELY / OCCASIONAL / WEEKLY / DAILY | `UNKNOWN` | 患者自填 | 患者 |
| 酸性饮料频率 | `acidic_drink_frequency` | ENUM | — | NEVER / RARELY / OCCASIONAL / WEEKLY / DAILY | `UNKNOWN` | 患者自填 | 患者 |
| 刷牙频率 | `brushing_frequency` | ENUM | — | NEVER / ONCE_DAILY / TWICE_DAILY / GT_TWICE | `UNKNOWN` | 患者自填 | 患者 |
| 刷牙方法 | `brushing_method` | ENUM | — | BASS / HORIZONTAL / ROLL / OTHER | `UNKNOWN` | 患者自填 | 患者 |
| 牙线使用 | `flossing` | ENUM | — | NEVER / OCCASIONAL / DAILY | `UNKNOWN` | 患者自填 | 患者 |

### 5.3 唾液（saliva）

> 路径：`cases[].saliva`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 唾液流率 | `saliva_flow_rate` | FLOAT | mL/min | 0–5 | `NOT_TESTED` | 设备测量 | 研究员 |
| 唾液 pH | `saliva_ph` | FLOAT | — | 4.0–8.5 | `NOT_TESTED` | 实验室检查 | 研究员 |
| 缓冲能力 | `buffering_capacity` | ENUM | — | LOW / MEDIUM / HIGH | `NOT_TESTED` | 实验室检查 | 研究员 |
| 口干 | `xerostomia` | BOOLEAN | — | true / false | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 唾液采集方法 | `saliva_collection_method` | ENUM | — | UNSTIMULATED_WHOLE / STIMULATED_WHOLE | `NOT_APPLICABLE` | 采集操作 | 研究员 |

### 5.4 咬合（occlusion）

> 路径：`cases[].occlusion`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 咬合关系 | `occlusal_relationship` | ENUM | — | CLASS_I / CLASS_II / CLASS_III | `UNKNOWN` | 临床检查 | 口腔医师 |
| 咬合接触点数 | `occlusal_contact_count` | INTEGER | 个 | 0–32 | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 早接触 | `premature_contact` | BOOLEAN | — | true / false | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 咬合干扰 | `occlusal_interference` | BOOLEAN | — | true / false | `NOT_TESTED` | 临床检查 | 口腔医师 |
| 咀嚼功能 | `masticatory_function` | ENUM | — | NORMAL / REDUCED / IMPAIRED | `UNKNOWN` | 医师问诊 | 口腔医师 |
| 颞下颌关节症状 | `tmj_symptoms` | ARRAY | — | NONE / CLICKING / PAIN / LOCKING | `NOT_APPLICABLE` | 医师问诊 | 口腔医师 |

### 5.5 影像（imaging）

> 路径：`cases[].imaging`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 影像类型 | `imaging_type` | ENUM | — | PERIAPICAL / PANORAMIC / CBCT / NOT_TESTED | `NOT_TESTED` | 影像检查 | 放射医师 |
| 影像所见 | `imaging_findings` | TEXT | — | 诊断描述文本 | `NOT_RECORDED` | 影像诊断 | 放射医师 |
| 影像文件引用 | `imaging_image_ref` | FILE_REF | — | 虚构文件名 MOCK_IMG_*.jpg | `NOT_APPLICABLE` | 系统关联 | 系统 / 放射医师 |
| 影像龋损 | `caries_radiographic` | BOOLEAN | — | true / false | `NOT_TESTED` | 影像诊断 | 放射医师 |
| 牙槽骨吸收 | `periodontal_bone_loss` | ENUM | — | NONE / MILD / MODERATE / SEVERE / NOT_TESTED | `NOT_TESTED` | 影像诊断 | 放射医师 |
| 根尖病变 | `periapical_lesion` | BOOLEAN | — | true / false | `NOT_TESTED` | 影像诊断 | 放射医师 |

### 5.6 随访（follow_up）

> 路径：`cases[].follow_up`

| 中文名称 | 英文字段名 | 数据类型 | 单位 | 允许值 | 缺失值编码 | 采集方法 | 负责角色 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 是否需要随访 | `follow_up_required` | BOOLEAN | — | true / false | `UNKNOWN` | 医师判断 | 口腔医师 |
| 随访间隔 | `follow_up_interval` | ENUM | — | 1W / 1M / 3M / 6M / 12M | `NOT_APPLICABLE` | 医师判断 | 口腔医师 |
| 随访日期 | `follow_up_date` | DATE | — | YYYY-MM-DD | `NOT_APPLICABLE` | 系统计算 | 系统 |
| 随访结果 | `follow_up_outcome` | ENUM | — | NOT_RECORDED / IMPROVED / STABLE / WORSENED / LOST | `NOT_RECORDED` | 随访记录 | 口腔医师 |
| 患者依从性 | `patient_compliance` | ENUM | — | GOOD / FAIR / POOR | `UNKNOWN` | 随访记录 | 口腔医师 |
| 随访备注 | `follow_up_note` | TEXT | — | 备注文本 | `NOT_RECORDED` | 随访记录 | 口腔医师 |

---

## 六、字典与模拟病例一致性校验

| 校验项 | 结论 |
| --- | --- |
| 七类疾病专项字段均在 `mock_cases.json` 中有对应病例 | ✅ 通过 |
| 六类共同数据字段均被 7 例覆盖 | ✅ 通过 |
| 英文字段名与 JSON 键名一致（snake_case） | ✅ 通过 |
| 枚举允许值覆盖模拟数据中出现的全部取值 | ✅ 通过 |
| 缺失值编码体系全局统一 | ✅ 通过 |

> 说明：`mock_cases.json` 中的 `_meta`、`cases`、`case_count` 等为数据集结构/元信息键，`caries`、`periodontal`、`diet` 等为模块容器键，均非数据字段，故不在字段表中逐项定义。经脚本校验，除上述结构性键外，JSON 中全部实际数据字段均在本字典中有对应定义。

---

## 七、版本记录

| 版本 | 日期 | 变更说明 |
| --- | --- | --- |
| V1.0 | 2026-12-01 | 首版：定义 7 类疾病专项 + 6 类共同数据，每字段含八要素 |

---

> 关联文档：`../模拟病例/mock_cases.json`、`../模拟病例/MOCK_CASE_TEST_ACCEPTANCE.md`、`../项目报告/PRD_V0.2.md`
