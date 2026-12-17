# SVG 编辑器 CLI · Phase 2

这个分支集成了命令行编辑器、六种默认图形和四个可选插件包。可选能力包括目录浏览、图形统计、带标题的复合框、属性转发和树标签。

**直接查看效果**　[两节点流程图](docs/evidence/member-b/flowchart-box.svg) · [撤销与重做回放](docs/evidence/member-b/undo-demo.html) · [人工评审记录](doc/member-b-review.md)

## 启动

建议使用 Node.js 22 或更高版本，验收采用 Node.js 24。在仓库根目录执行 `npm ci`，然后选择一种方式启动。

| 操作 | 命令 |
|---|---|
| 代码装配 | `npm run cli` |
| 配置装配 | `npm run cli -- --config plugins.config.json` |
| 仅启用 Phase 1 能力 | `npm run cli -- --config plugins.disabled.json` |
| 编译后启动 | `npm run build` 后执行 `node dist/src/main.js` |
| 编译后配置启动 | `node dist/src/main.js --config dist/plugins.config.json` |

## 观察撤销

在默认 CLI 中逐行输入下面的命令。`save` 会写入当前目录，请在空目录或确认目标文件可写时使用。两次 `set` 之间不要保存，保存会清空历史。

```text
init
create box n2 520 100 160 60 "处理数据"
save baseline.svg
set n2 fill #f5a623
set n2 label "处理数据 v2"
tree n2
undo
tree n2
undo
tree n2
redo
tree n2
stats
```

第一次撤销恢复标题，第二次恢复蓝色并清除星号。`redo` 重新应用填色。`stats` 统计内部矩形、文本和外层容器，无需额外启用统计规则。

## 复验

```powershell
npm run typecheck
npm test
npm run verify:cli
npm run verify:b
```

- `npm test` 同时跑工程和插件包测试。仅测某个包可以执行 `npm run test:shapes`、`test:stats`、`test:dir`、`test:box`、`test:star` 对应脚本。
- `verify:cli` 会构建并比对源码版、编译版两种装配的输出及 SVG。`verify:b` 还会用 Git、tar 核对四组独立接入提交，需保留演示分支历史。见[复验与交接](doc/member-b-review.md)。
- `npm run demo:undo` 从实际 CLI 重新导出撤销回放。页面本地运行，无需联网。

[第二部分报告与扩展点清单](doc/README.md) · [输入会话](doc/transcript) · [独立审查复核](doc/review-followup.md) · [验收证据](docs/evidence/README.md) · [历史指标](docs/metrics/README.md)

当前范围为 Phase 2 第二部分。小组还需共同确认 Phase 1 的 `final` 基线、汇总其他部分并发布 `p2`。
