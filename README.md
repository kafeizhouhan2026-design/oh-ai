# OH-AI V0.2.1 模拟病例采集

口腔专科病例采集 PWA。仅限虚构病例和项目随附的合成影像。病例保存在当前浏览器的 IndexedDB。

在仓库根目录运行 `python -m http.server 3000 --bind 127.0.0.1`，打开 `http://localhost:3000/`。其他设备测试需使用受控 HTTPS 环境。首次联网打开后，Service Worker 缓存应用和示例，可断网重开已保存病例。

- 「新建病例」生成病例、患者及就诊编号。已保存病例旁的「为该患者新建就诊」复用患者编号。
- 点击 FDI 牙位记录七类临床问题、牙面表现、牙周六位点及牙髓检查。「交接包模拟病例」提供 10 例示例。
- 保存后可按编号查询、编辑和导出。V0.1 本地记录可在同来源下备份并按例升级。
- [临床数据字典 V1.2](docs/OH-AI_Clinical_Data_Dictionary_V1.2.md) · [Schema V1.2](schemas/clinical_data_schema_v1.2.json) · [升级及回退](docs/MIGRATION.md) · [测试及人工验收](TEST_LOG.md)

自动化测试在仓库根目录执行。先启动上述 HTTP 服务。

```sh
node tests/upgrade.mjs
python tests/schema.py
node tests/browser.cjs
node tests/issues.cjs
```

Python 测试依赖 `jsonschema`。浏览器测试依赖 Playwright 和 Chromium。可用 `OHAI_PLAYWRIGHT` 指定模块路径，`OHAI_CHROMIUM` 指定 Chromium 二进制，`OHAI_TEST_URL` 指定测试地址。

### 保存与问题定位

底部操作栏随表单滚动常驻。保存病例时，系统展开第一个待修正字段所在模块。点击操作栏的问题清单可定位到字段、牙位、牙面或牙周位点。待修正问题阻止保存病例，待核实提醒由医生结合检查复核。未检查状态可照常记录。

### 草稿与离线更新

「保存草稿」可保留未填写完或有待修正问题的录入，回到病例列表后可继续。私用浏览器的草稿、病例和 V0.1 历史数据均独立留存。导入功能只用于虚构 V1.2 JSON。

每次改动 PWA 预缓存资源后运行 `node tests/cache.mjs`，将生成的 Worker 与资源一并提交。发布前运行 `node tests/cache.mjs --check` 和 `node tests/pwa.cjs`。有新版本等待时，请先保存病例或草稿，关闭应用的所有标签页及已安装窗口，再重新打开。由 A04 版首次升级时，旧界面可能尚无更新提示，可以按相同步骤关闭并重开。

### 私有预览路径

私有预览从带 `oh-ai/index.html` 的归档目录运行 `python tools/preview.py --directory <归档目录>`。托管预览需绑定已配置的端口及监听地址。预览根路径和 `/oh-ai` 均转到 `/oh-ai/`。应用仍可直接从静态站点根目录启动，也可从 GitHub Pages 项目子路径启动。更新预缓存文件后运行 `node tests/cache.mjs`。

可用 `OHAI_PREVIEW_URLS` 指定待验收的入口（以空格分隔），运行 `node tests/preview.cjs`。设置 `OHAI_ENGINE=webkit` 可使用 Playwright WebKit。该用例验证资源 MIME、iPad 尺寸和触摸、旋转后保留录入、保存草稿及资源故障提示。

## V0.3 模拟测试

开发分支 `dev/v0.3-handoff` 从 `7f549f9` 提取。启动静态服务后打开 `/v03/`；历史版本仍从原入口打开。V0.3 独立 IndexedDB 保存草稿和病例，既有 V0.2.2 存储可在原入口读取。仅使用虚构病例与合成影像。

使用 `python v03/migrate.py --input <旧病例.json> --output <转换.json> --backup-dir <独立备份目录>` 运行原 R4 通用迁移程序的 A10 适配层。加 `--rollback` 并指定迁移文件为输入、新的恢复文件为输出，按原始摘要恢复字节。两条命令均拒绝覆盖。标准差量及人工验收见 [A10.1](v03/standards/A10.1.txt) 和 [验收清单](v03/ACCEPTANCE.txt)。

测试入口为 `node tests/v03-rules.mjs`、`node tests/v03-boundaries.mjs`、`python tests/v03-migration.py`、`node tests/v03.cjs`。修改离线资源后运行 `node v03/cache.mjs`，共用资源改动时也运行 `node tests/cache.mjs`。
