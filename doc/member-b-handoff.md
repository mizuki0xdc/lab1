# 成员 B 接入指南

> 此文件保留成员 A 交接时的接口约定。接入后的实现、评审和最新验收入口见[第二部分报告](README.md)和[复验指南](member-b-review.md)。

起点：phase2/member-a。phase2/member-a-config 仅用于配置接入的差异证明，不作为日常开发基线。不要把本报告的 A 测试替身算成 B 的生产成果。

## 公开入口

插件实现仅导入 src/public.ts。该入口导出 Shape、Group、SvgDocument、EditorError 及四类接口、Plugin/PluginContext、ExecutionContext、DirectoryReader。不要导入 host、main 或 ExtensionRegistry。

PluginContext：
- registerShape/registerCommand/registerDecorator/registerAttribute：仅 activate 期间允许，名称须与 contributes 集合一致；
- createShape(type,id,args)：调用已注册 Provider 创建子部件；复合 Provider 可保存该服务作为构造依赖；
- directory：公开目录端口，只有需要目录能力的插件使用。

默认六种图形通过 CompatibilityShapesPlugin 适配。B 可创建独立 Provider 后修改默认宿主装配来替换兼容实现，但不得同名重复注册。迁移完成并通过基线测试后，再单独接入 box，以保留“新增 box 不改内核/既有插件”的差异证明。

## 图形提供器

ShapeProvider 有 type、可选 syntax、create(id,args)、read(record,children)。syntax 会追加到 help，默认兼容 Provider 不添加内容，以保留原 help。

box 建议 type='box'、SVG shape.type='g'、shape.kind='box'。返回完整子树，子 ID 按作业规则派生。read 收到已读回的 children，检查必要子部件后返回完整对象；不支持的输入抛 EditorError。通过 getSerializationAttributes 返回 data-kind。

复合类必须覆盖 clone、validate、assertChildRemoval 和 assertUngroup。clone 要保留具体类和领域字段；守卫用于防止必要子部件被删或移走；validate 用于每次事务提交前验证结构。公开 Group 提供 append/remove/children，不需访问私有字段。test/provider.test.ts 给出了 ProbeGroup 独立替身，用来证明这些机制可用。

## 属性处理器

handles(shape,attr) 是纯 boolean 查询。apply(document,id,attr,value) 只修改传入副本文档。read(shape,attr) 可选，为撤销反馈提供原领域属性值。

fill 只针对 box 命中，修改内部 rect；label 命中 box 后修改内部 text。普通 rect 的 fill 继续走默认逻辑，不要扩张内核 label 白名单。多个命中直接报冲突，不能靠注册顺序覆盖。一次 set 内的全部部件变化由快照作为一个 undo 单元。

## 查询命令 stats

实现公开 Command，提供 name/syntax/requiresDocument/mode/execute。stats 应为 query；是否无文档时报 no document 与原编辑器规则一致，空画布则输出空统计。document() 返回克隆，适合只读遍历；不需要 edit。普通 g/box 都是容器，可用 isContainer，不按类型名单枚举。按 DFS 首次类型顺序输出。

编辑型新命令 mode='edit'，在 execute 中仅调用一次 context.edit(EditCommand)，把所有修改放进同一个副本 execute。查询不能调用 edit。help 自动读取命令注册，不要修改内核帮助表。

## 树标签

decorate(shape|undefined,context) 返回单行字符串；undefined 表示 SVG 根。多个标签按注册顺序以一个空格拼接，空串略过。不得返回换行。每次传入隔离的文档/保存基线克隆，不能借装饰修改真实文档。

onEvent 可选，通知 kind 为 init/read/save/edit/undo/redo/canvas。成功之后才通知，失败无事件；document 和 savedDocument 均为克隆。savedDocument 在 init 后未定义，在成功 read/save 后更新；undo/redo 后基线不变。B 可以按内容与保存基线比较实现 dirty。状态须放实例字段，不要模块级变量；自行在 ADR 明确祖先传播、新建节点和标签顺序。事件回调应先计算后原子更新自己的状态，不得依赖“抛错就回滚插件私有状态”。

## 包格式和独立测试

每包有 package.json，main 指向源入口（构建脚本会复制并转为 .js），默认导出 Plugin 实例。contributes 中的四类名单须与实际注册完全一致。options 原样传入 activate。

插件测试用最小 PluginContext 替身捕获注册，createShape 可用明确测试实现；无需导入其他插件。生产装配再通过公共接口调用默认提供器。

## 提交顺序

1. 检查 A 的接口和 ADR，提出具体问题/失败用例，完成约定。
2. 六类提供器迁移独立提交，基线回归通过。
3. 框架稳定后，box/属性/类型标签作为插件接入提交，不改内核。
4. stats、modified-star 独立包/提交，可单独启停。
5. 用同一批插件、顺序、options、初始文件和 cwd 完成两种装配对比。
6. 补全 box/dirty ADR、扩展点清单、独立测试和 doc/transcript 会话。

A 没有代写 B 的实现或假造共同评审。完成后各自记录真实提交、检查与纠错。
