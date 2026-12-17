# Lab1 Phase 2　SVG CLI 插件式重构报告

2026-12-16 · [小组仓库](https://github.com/mizuki0xdc/lab1) · 分支 `phase2/member-b`

本报告覆盖第二部分。Phase 1 基线记录在 [phase1-baseline.json](../phase1-baseline.json)，当前核对的是提交 `1ba8f92`。离线仓库没有 `final` 和 `p2` 标签。最终版本、教师权限和其他部分由小组统一处理。

## 1. 变化点与职责

编辑器需要稳定地管理文档、历史和命令执行。新增一种图形、一条命令、一种属性语义或一项显示标记时，变化可以限制在插件包与装配入口。以流程图为例，`box` 拥有矩形和文本部件，普通 `group`、`move`、`stats` 只使用公开树结构。只有插件需要了解部件 id 和属性转发规则。

| 范围 | 职责和依赖 |
|---|---|
| `src/domain` | `Shape`、`Group` 和 `SvgDocument` 提供统一的树操作、克隆、校验和受保护的子部件移除入口 |
| `src/extensions`、`src/public.ts` | 定义公开契约。注册表按扩展类别暂存、校验和分发，无具体插件导入 |
| `src/application` | 会话、快照、命令执行、工厂委托与树排版。原有编辑命令通过宿主注册 |
| `src/host`、`src/main.ts` | 宿主创建基础能力，选择插件并传入服务。配置加载器只负责解析和装入 |
| `src/infrastructure` | 文件读写、SVG 编解码、目录适配器 |
| `plugins` | 内置图形和可选插件。外部依赖限于公开的 `src/public.ts`，包之间通过上下文协作 |

### Phase 1 的依赖

```plantuml
@startuml
left to right direction
[main] --> [Editor]
[Editor] --> [Concrete edit commands]
[Editor] --> [History]
[Editor] --> [ShapeFactory]
[ShapeFactory] --> [Six concrete shapes]
[SvgCodec] --> [ShapeFactory]
@enduml
```

### Phase 2 的依赖

```plantuml
@startuml
left to right direction
package "Host" {
  [main] --> [createHost]
  [main] --> [PluginLoader]
  [main] --> [Optional plugin instances] : code
  [PluginLoader] --> [Optional plugin instances] : config
  [createHost] --> [BuiltinShapesPlugin]
  [createHost] --> [BuiltinCommandsPlugin]
}
package "CLI core" {
  [Editor] --> [ExtensionRegistry]
  [ShapeFactory] --> [ExtensionRegistry]
  [TreeFormatter] --> [ExtensionRegistry]
  [SetCommand] ..> [ExtensionRegistry] : applyAttribute / attributeValue via injected functions
  [ExtensionRegistry] --> [Public contracts]
  [Editor] --> [History]
  [History] --> [SvgDocument]
  [SvgDocument] --> [Group]
}
[main] --> [ExtensionRegistry] : activate
[PluginLoader] --> [ExtensionRegistry] : activate
[createHost] --> [ExtensionRegistry] : activate
[Optional plugin instances] --> [Public contracts]
[BuiltinShapesPlugin] --> [Public contracts]
[BuiltinCommandsPlugin] --> [SetCommand] : inject functions
[BuiltinCommandsPlugin] --> [ExtensionRegistry]
[Box] --|> [Group]
[Group] --|> [Shape]
[SvgCodec] --> [ShapeFactory]
[BoxProvider] --> [PluginContext] : createShape
[ModifiedStar] ..|> [TreeDecorator]
[BoxTypeLabel] ..|> [TreeDecorator]
[StatsCommand] ..|> [Command]
[DirCommand] ..|> [Command]
[DirCommand] --> [DirectoryReader]
[NodeDirectoryReader] ..|> [DirectoryReader]
@enduml
```

### 依赖约束与一致性自查

实线表示直接依赖或继承，虚线表示接口实现或经注入发生的运行时调用。`BuiltinCommandsPlugin.activate` 把两个函数传给 `SetCommand`。后者只知道函数签名，无需引入注册表或任何属性插件。图中的 Public contracts 指 `src/public.ts` 对外导出的契约集合。

- 新的插件只从公开入口导入宿主类型与领域抽象。框体通过 `PluginContext.createShape` 请求子部件，目录命令接收 `DirectoryReader`。具体插件名称只在装配处、清单和实现包中出现。
- 核对插件的跨目录导入，再检查领域层、应用层、注册表和加载器有无具体可选插件的导入或分支。接入前后的差异还要核对文件名与实际内容，见第 6 节。只靠名称搜索无法证明开闭原则。
- 能独立扩展的是既有四类行为。引入新的持久化状态、全新的事件源或一种未覆盖的命令策略可能仍需扩展契约。关键字 `locked` 若只来自已有属性，可作为标签规则。可撤销且需保存的锁定行为还涉及序列化、权限与历史，当前没有这种功能。

## 2. 扩展点清单

接口位于 `src/extensions/` 下对应的同名文件。表中的内核与宿主路径相对 `src/`。全部注册经过 `extensions/ExtensionRegistry.ts` 的 `activate`，违约注册只撤回当前插件，调用失败由 REPL 输出单行 `error: ...`。

| 接口与职责 | 具体调用位置 | 实现和注册名 | 缺省或禁用 | 违约时的行为 |
|---|---|---|---|---|
| `ShapeProvider` 创建完整子树并读回 | `application/ShapeFactory.ts` 的 `create/read`，`ExtensionRegistry.ts` 的 `createShape`，`infrastructure/SvgCodec.ts` 的 `decode` | `BuiltinProvider` 六个实例对应 rect、circle、ellipse、line、text、g。`BoxProvider` 提供 box | 默认六种保持可用。未装 box 时创建报 `unknown shape type`，读入带标记的 g 退回普通组 | 类型、create/read、syntax 和可选验证方法校验失败则拒绝注册。可选的 validateContent 在解析子标签前检查内容。读回的 id、标签、类型不符或结构非法则拒绝操作 |
| `Command` 命令名、语法、文档要求、执行策略 | `application/Editor.ts` 的 `execute/help` 查询 `ExtensionRegistry.getCommand/commandList` | `BuiltinCommandsPlugin` 注册原命令，`StatsCommand` 对应 stats，`DirCommand` 对应 dir | 未注册时从 help 消失，执行报 `unknown command: <name>` | 元数据不合法拒绝注册。返回值必须是字符串。编辑、历史和文档命令失败恢复会话与历史。每条命令只暂存一个保存目标 |
| `AttributeHandler` 为已有 set 提供领域语义 | `host/BuiltinCommandsPlugin.ts` 的 `activate` 注入回调。`application/commands/SetCommand.ts` 的 `execute/undoMessage` 调用 `ExtensionRegistry.applyAttribute/attributeValue` | `BoxAttribute` 两个实例，`box-fill` 和 `box-label` | 没有命中使用原图形白名单。普通矩形不能设置 label | 多命中拒绝。查询应为纯布尔判断，处理失败丢弃副本且不回退 |
| `TreeDecorator` 生成单行标签，可监听成功事件 | `application/TreeFormatter.ts` 的 `tree/children` 使用 `ExtensionRegistry.prepareTree` 生成的逐行函数。`Editor.ts` 的 `notify/execute` 在成功后触发 `ExtensionRegistry.notify` | `BoxTypeLabel` 注册为 `box-type-label`，`ModifiedStar` 注册为 `modified-star` | 无标签时保持原树输出。空字符串不占空格 | 返回多行或非字符串、抛错均拒绝这次树渲染。事件异常报告 `tree decorator event failed`，已提交编辑保留 |

## 3. 模式与设计取舍

- **命令模式**　`Editor` 查找并执行命令。编辑命令在文档副本上完成一次操作，`History` 管理前后快照。`stats` 是只读命令，按 `SvgDocument.all()` 的深度优先顺序和 Map 首次插入顺序计数。`isContainer` 区分叶子和容器，根 SVG 不计入，嵌套框的矩形和文字分别计数。
- **组合模式**　`Box` 继承 `Group` 并保留 `type=g` 和 `kind=box`。它通过上下文调用矩形和文本提供器。分组、移动和遍历无需识别具体复合类型。
- **装饰器的应用**　树格式化器保留行的基础内容，注册表依次收集独立的尾缀规则，类似课件中的 Eclipse 标签示例。这里用有序规则列表组合结果，未逐层包装同接口的渲染器对象。星号插件还通过成功事件观察编辑状态。
- **适配器模式**　`DirCommand` 是客户端，`DirectoryReader` 是按客户端需求定义的目标接口，`NodeDirectoryReader` 把 Node 的 `fs.readdir` 和 `Dirent` 转为 `name/kind`。命令可以直接接受测试替身，真实目录集成测试另行验证。
- **开闭原则**　框架阶段为创建、设置属性与恢复原值补充通用反馈方法，保留原有默认文案。框架准备提交为 `814d052`，实际接入 box 在后续独立提交完成。第 6 节提供两个入口的差异证据。

`dir` 在没有文档时也可使用，读取进程工作目录，不跟随 SVG 路径。只列直接子项，包含隐藏项，过滤 `.` 与 `..`。分组顺序为 `[DIR]`、`[FILE]`、`[LINK]`、`[OTHER]`，组内按名称升序，标记后两个空格，不遍历符号链接。空目录显示 `(empty directory)`，读取失败显示 `error: cannot read directory: <path>`。两条查询命令都不写历史。

## 4. 两种装配

[启动说明](../README.md)列出了源码与编译版命令。`src/host/bootstrap.ts` 先装入默认图形和原命令。`src/main.ts` 在代码模式显式选择模块，在配置模式调用 `src/host/PluginLoader.ts` 的 `loadConfig/loadModule`。两边都使用包的真实 `package.json`、同一插件入口和 `ExtensionRegistry.activate`。目录服务由宿主注入，两种方式的插件均从 `PluginContext.directory` 获取。

```json
{
  "plugins": [
    { "module": "./plugins/command-dir" },
    { "module": "./plugins/command-stats" },
    { "module": "./plugins/shape-box" },
    { "module": "./plugins/tree-modified-star" }
  ]
}
```

[默认配置](../plugins.config.json)与代码装配顺序一致。[禁用配置](../plugins.disabled.json)只保留默认能力。`module` 是包名或相对于配置文件的路径。按数组顺序加载，`enabled: false` 跳过解析和求值，`options` 作为第二个参数原样传给插件。当前四个包都无需额外选项。构建时复制配置和包清单，并把入口改为编译后的 `.js`。

`contributes` 分别声明 shapes、commands、decorators、attributes 四类名称，缺项视为空集合。暂存完成后比较类别和名称集合，成功才提交。重复名称、清单不符或激活抛错撤销当前插件的暂存，保留之前的成功注册，继续下一个。配置本身非法时以默认能力启动。顶层模块未找到与依赖或模块求值失败分别报告。[加载器测试](../test/loader.test.ts)和[注册表测试](../test/extensions.test.ts)核对异常文案与回滚。

## 5. 架构决策记录

1. [加载事务与清单校验](adr/001-registration-transactions.md)
2. [属性处理、冲突与撤销边界](adr/002-attribute-transactions.md)
3. [复合图形读回、降级和结构保护](adr/003-provider-readback.md)
4. [目录适配器与稳定排序](adr/004-directory-adapter.md)
5. [未保存状态、祖先传播与标签顺序](adr/005-modified-star.md)
6. [命令、快照和成功事件的职责](adr/006-command-history.md)

## 6. 验收、指标和过程

| 插件 | 代码接入 | 配置接入 | 复验证据 |
|---|---|---|---|
| dir | `46191ba` | `7c542a5` | A 的原代码提交与 B 在同一框架上的配置复验 |
| stats | `7c7a27e` | `a70e701` | 基于上面两个 dir 版本单独追加同一统计包 |
| box、属性、类型标签 | `a32bd85` | `66e1297` | 共同父提交 `fa5065e`，分别接入，再合并为 `3dcf783` |
| modified-star | `4c1aef4` | `61b62ba` | 共同父提交 `3dcf783`，分别接入，再合并为 `f004647` |

`npm run verify:b` 按各自父提交检查实际目录、旧插件和运行源码的差异，核对新增包的 Git 树对象相同。代码方式只改 `src/main.ts`，配置方式只改 `plugins.config.json`。包内清单负责声明入口和注册名，包内测试使用替身。额外的 `test/box.test.ts`、`test/tree-plugins.test.ts`、A 的 `test/dir.test.ts` 用于集成验收，`46191ba` 附带框架指标。各演示均未借助锁文件变更。

[机器生成的差异和输出摘要](../docs/evidence/member-b/verification.json)列出每个父提交、实际变更文件、插件树和输出哈希。脚本使用 Git 和 tar 还原不同提交，固定工作目录，结果保存在目录外。四个[回放输入](transcript)分别验证 §6 基础会话、§6.1 版本 B、stats/dir 查询以及保存与撤销。输入只有命令和注释，[预期输出](transcript/expected)与 [other.svg](transcript/other.svg) 独立保存。比较标准输出、错误输出和 SVG 原始字节。

关闭全部可选插件后，`test/assembly.test.ts` 从真实历史导出 Phase 1，比较帮助、三组会话和保存的 SVG。其中[第三组](transcript/cli-review.txt)取自 DeepSeek 独立审查生成的 87 条命令，含非法参数、历史操作与文件错误。保留原 CLI 的树间距以及显式设置的 `stroke=black`。启用星号时，首次保存前的新节点带星。禁用该插件即可单独观察原题中的 `(box)` 标签。

### 质量保证

`npm run typecheck` 覆盖实现和测试。`npm test` 包含插件独立测试、宿主集成和真实 Phase 1 命令行对照。`test/assembly.test.ts` 还比较了分组混入文本、CDATA、嵌套标签、错误标记与合法空白。`test/readback.test.ts` 在读入失败后继续执行重做、撤销和无参数保存，检查会话是否仍指向原文件。`test/stats.test.ts` 用两个共享 SVG 标签的测试插件类型验证统计边界。最后用 `npm run verify:b` 复验不同装配和历史差异并核对[当前验收记录](../docs/evidence/README.md)。

[指标清单](../docs/metrics/member-b/files.md)和[分类增量](../docs/metrics/member-b/metrics.json)由 [metrics.mjs](../scripts/metrics.mjs) 读取 `1ba8f92` 与 `5402738` 生成。框架引入注册、校验与事务成本，插件区承担图形、命令和显示规则。旧几何基类随插件迁移，分类变化会影响数字。评估扩展成本应同时看每个接入提交的差异。正式 `final` 到 `p2` 数据须在小组确认标签后生成。

[协作、人工评审、AI 建议纠正和待办](member-b-review.md) · [流程图](../docs/evidence/member-b/flowchart-box.svg) · [交互回放](../docs/evidence/member-b/undo-demo.html)
