# 第二部分验收入口

当前结果在 [member-b](member-b/) 下。用 Node.js 24 在包含全部分支的完整克隆中执行 `npm ci`、`npm run typecheck`、`npm test`、`npm run verify:b` 和 `npm run demo:undo`。测试总数以当次测试输出为准。

- [verification.json](member-b/verification.json) 记录当前输入、输出和 SVG 的摘要，以及四对历史演示的基线、提交、变更清单与包对象。`verify:b` 会重新执行并核对文件。只有明确运行 `node scripts/verify-b.mjs --record` 才会更新它，更新前应先构建并人工核实差异。
- `node scripts/check-extension-diffs.mjs` 检查四对接入提交。`node scripts/verify-assemblies.mjs` 单独重放 dir 的代码和配置接入，仍支持 `--code` 和 `--config`。两个入口共用同一份提交清单，均不写入历史结果。
- [流程图](member-b/flowchart-box.svg) 与 [撤销演示](member-b/undo-demo.html) 对应[人工评审记录](../../doc/member-b-review.md)。自动回放与人工确认分别记录。

## 已归档的早期快照

[historical/member-a](historical/member-a/) 原样保留 A 交接时的六个文件，仅用于追溯。当时的 48 项测试和 B 尚未接入的状态已过期。旧 dir 配置提交 `fbb97f0` 不在交接包内。当前用 `9b4a358` 为共同起点，对照 `46191ba` 和独立配置接入 `7c542a5`，两侧插件包的 Git 树对象必须相同。这项演示不能证明缺失提交的内容。
