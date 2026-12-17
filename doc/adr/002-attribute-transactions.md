# ADR 002　属性处理器的选择、编辑副本与撤销

A 提供事务机制，B 在 `shape-box` 中接入并测试。2026-12-16 更新。

## 问题

普通矩形的 `fill` 就在节点上。对 `box` 设置同名属性要修改内部矩形，`label` 则映射到子节点的文本。内核如果了解部件的命名规则，每新增一种复合图形都需要修改 `set`。

## 决定

1. `SetCommand.execute` 交给 `ExtensionRegistry.applyAttribute` 分派。`handles(shape, attribute)` 接收克隆，只做查询。框架比较调用前后的序列化属性、文字和子树，拒绝可检测的修改以及非布尔结果。这一检查无法隔离任意第三方副作用。
2. 零个命中时调用 `shape.set`，沿用 Phase 1 白名单。比如对普通矩形设置 `fill` 成功，设置 `label` 报 `error: unknown attribute: label`。多个命中时统一拒绝，错误为 `error: conflicting attribute handlers: <id>/<attr>`。按先后顺序选一个会使同一命令的含义随配置顺序变化。
3. `BoxPlugin.activate` 分别注册 `box-fill` 和 `box-label`。`BoxAttribute.apply` 只使用传入的编辑副本，按 id 找到 `Box`，调用 `setPart` 修改指定部件。`read` 通过 `readPart` 取得原值，供撤销反馈使用。处理器既不捕获会话，也不直接写字段。
4. `History.execute` 克隆当前文档，执行命令并验证整棵树，成功后才写入一对前后快照。一条 `set` 即使同时改动多个部件也只占一条历史。`undo` 和 `redo` 分别恢复这两个版本。
5. 处理器抛错时丢弃副本，不再尝试默认规则。`Editor.execute` 还会在编辑命令后半段抛错时恢复历史检查点，只在整条命令成功后才向装饰器广播事件。

## 代价和验证

快照会增加内存和复制开销，换来多部件更新的整体回滚。冲突拒绝使两个有意协作的处理器必须先协商组合方式。

- [真实 box 集成测试](../../test/box.test.ts) 对 fill、label 分别撤销和重做。故障处理器先改两个部件再抛错，核对树与撤销、重做两个方向。冲突测试检查第二个处理器未执行。
- [框架测试](../../test/extensions.test.ts) 进一步覆盖一条属性命令多次写入、查询违规、失败无成功事件，以及编辑后抛错。
- [插件独立测试](../../plugins/shape-box/box.test.ts) 通过替身证明只修改传入副本。
