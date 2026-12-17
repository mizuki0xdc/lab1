# CLI 历史指标

[成员 B 文件及职责](member-b/files.md)和[分类增量](member-b/metrics.json)使用 Phase 1 基线 `1ba8f92` 与 B 复核后的运行源码 `5402738`。另保留[框架阶段](framework/files.md)和[A 交接阶段](member-a/files.md)的对照。本次按原始提交重新生成两份早期清单，逐文件检查路径、类别、物理行数与复杂度均未变化。

[脚本](../../scripts/metrics.mjs)从 Git 历史取数，用[职责表](../../scripts/metric-roles.json)按文件路径补充中文说明。职责是按源码记录的文字，不参与数字计算。遇到新文件未说明职责时脚本会指出路径。生成结果的 JSON 保留两端完整哈希、全部明细、汇总与增量，Markdown 按目标版本列出文件。

```powershell
$base = '1ba8f9243564bd01e01fda31926e74530febee3a'
npm run metrics -- --from $base --to 9b4a358f9d52d97b99ca1724d9eb2eebf73f1799 --output docs/metrics/framework
npm run metrics -- --from $base --to ef2f4cc93ff8c73ef5c291284441703aa93f4fbe --output docs/metrics/member-a
npm run metrics -- --from $base --to 5402738 --output docs/metrics/member-b
npm run metrics -- --from $base --to 74534de --output docs/metrics/framework-review
```

本分支另有[框架候选文件清单](framework-review/files.md)和[候选增量](framework-review/metrics.json)，包含 B 复核结果、四项拟交由 A 评审的框架修改及二次复查后的路径与类型修正。比较起点仍为同一个 Phase 1 提交。

## 分类与计算

- 只统计 `src/` 和 `plugins/` 的已跟踪 .ts、.js、.mjs 运行源码。排除类型声明、测试、依赖、构建产物、文档、指标脚本与 VS Code 扩展。
- `kernel` 包含领域对象、通用的 Shape 和 Group、扩展契约、注册表及应用层的通用逻辑。`assembly` 包含宿主、基础设施、命令行入口。`plugin` 包含插件目录、原有具体叶子和编辑命令目录。沿用 A 的口径，内核中旧的 GeometricShape 迁移到插件目录后归入插件。分类迁移影响增量。
- 物理行数按去掉末尾空白后的源码计，文件内部空行和注释计入。每个有实现的函数从 1 开始，每个 if、三元表达式、循环、catch、非 default 的 case 和 &&、||、?? 各加 1，嵌套函数独立计数。复杂度按类别求和。

## 小组发布

离线包没有 `final` 与 `p2`。以上均为阶段数据。小组核实标签后执行以下命令，检查新文件的说明并将结果另存到 release 目录。标签缺失时脚本会失败。

```powershell
npm run metrics -- --from final --to p2 --output docs/metrics/release
```
