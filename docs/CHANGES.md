# A04 修改记录

| 文件 | 内容 |
| --- | --- |
| `index.html`、`app.mjs`、`fields.mjs`、`styles.css` | 保留新建病例入口及编号自动生成。增加响应式病例表单、FDI 恒牙图、七类临床问题、牙髓和随访录入、合成影像、查找与导出 |
| `repository.mjs`、`validation.mjs` | IndexedDB 保存、读取、编辑、删除及导出。Schema 前置校验、主键保护、写入冲突处理和随访逻辑校验 |
| `migration.mjs`、`docs/MIGRATION.md` | V1.1 转换、V0.1 本地历史记录显式升级、备份与回退 |
| `manifest.json`、`sw.js`、`assets/` | PWA 安装元数据、作用域内离线缓存、192/512 PNG 图标、合成图形样例 |
| `schemas/`、`fixtures/` | Schema V1.2、升级后的 10 例模拟病例、原样留存的 V1.1 Schema 及 V1.0/V1.1 病例 |
| `docs/OH-AI_Clinical_Data_Dictionary_*.md` | V1.2 字典及历史两版 |
| `tests/`、`TEST_LOG.md` | 可重复的数据升级、独立 Schema 校验、Chromium 自动化、测试结果与人工验收 |
| `README.md` | 启动方式、功能入口及相关文档 |

基线为 GitHub `main` 的 `fbc50ebc74ad339fba5334df427481894ac566fb`。本地开发分支为 `dev/v0.2-handoff`。

## A06.1 发布前修复

增加草稿持久化、完整的离开判断、本地模拟 JSON 导入和临床矛盾反馈。缺失牙现有龋病或牙髓历史可移动到历史字段保留。PWA 使用资源摘要分版本缓存，待旧窗口关闭后启用新版，并按应用作用域清理历史缓存。详见 [A06.1 测试报告](../TEST_LOG.md#a061-发布前缺陷回归)。
