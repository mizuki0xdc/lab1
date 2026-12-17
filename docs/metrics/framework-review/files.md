# CLI file inventory (script generated)

Baseline: 1ba8f9243564bd01e01fda31926e74530febee3a

Target: 74534deb7677a653d0e7fb8010d3d2ef9089f67c

| File | Category | Responsibility | Lines | Cyclomatic |
|---|---|---|---:|---:|
| plugins/builtin-shapes/BuiltinProvider.ts | plugin | 校验节点内容并复用内置图形的创建与读入规则 | 44 | 22 |
| plugins/builtin-shapes/BuiltinShapesPlugin.ts | plugin | 向宿主注册六个基础图形提供者 | 22 | 2 |
| plugins/builtin-shapes/Circle.ts | plugin | 维护圆心、半径与几何变换 | 10 | 1 |
| plugins/builtin-shapes/Ellipse.ts | plugin | 维护椭圆中心、双轴半径与几何变换 | 10 | 1 |
| plugins/builtin-shapes/GeometricShape.ts | plugin | 复用几何数值属性校验、初始值处理和坐标变换 | 47 | 27 |
| plugins/builtin-shapes/Line.ts | plugin | 维护直线两端点和几何变换 | 13 | 3 |
| plugins/builtin-shapes/Rect.ts | plugin | 维护矩形位置、宽高与几何变换 | 11 | 1 |
| plugins/builtin-shapes/Text.ts | plugin | 维护文字内容、基准位置和样式 | 31 | 8 |
| plugins/builtin-shapes/index.ts | plugin | 向装配入口提供内置图形插件实例 | 2 | 0 |
| plugins/command-dir/DirCommand.ts | plugin | 通过目录服务列出当前目录并格式化输出 | 20 | 10 |
| plugins/command-dir/activate.ts | plugin | 为动态加载导出目录插件实例 | 2 | 0 |
| plugins/command-dir/index.ts | plugin | 注入目录读取服务并注册 dir 命令 | 6 | 3 |
| plugins/command-stats/StatsCommand.ts | plugin | 按首次出现顺序统计叶子类型并单独计算容器数 | 25 | 6 |
| plugins/command-stats/StatsPlugin.ts | plugin | 向命令注册表添加 stats 查询 | 8 | 1 |
| plugins/command-stats/activate.ts | plugin | 为动态加载导出统计插件实例 | 2 | 0 |
| plugins/command-stats/index.ts | plugin | 向代码装配入口导出统计插件类 | 1 | 0 |
| plugins/shape-box/Box.ts | plugin | 维护复合框的子部件约束、深拷贝与反馈 | 77 | 33 |
| plugins/shape-box/BoxAttribute.ts | plugin | 把 fill 和 label 定位到对应子部件并处理读写 | 18 | 5 |
| plugins/shape-box/BoxPlugin.ts | plugin | 组合注册复合框、两个属性处理器和类型标签 | 13 | 1 |
| plugins/shape-box/BoxProvider.ts | plugin | 按派生标识创建框体和文字并从分组恢复复合框 | 38 | 10 |
| plugins/shape-box/BoxTypeLabel.ts | plugin | 为复合框的树行追加类型标签 | 7 | 2 |
| plugins/shape-box/index.ts | plugin | 向两种装配提供复合框插件实例 | 2 | 0 |
| plugins/tree-modified-star/ModifiedStar.ts | plugin | 比较保存点与当前树并把变更标记传播到祖先 | 52 | 25 |
| plugins/tree-modified-star/ModifiedStarPlugin.ts | plugin | 注册保存点修改标记装饰器 | 8 | 1 |
| plugins/tree-modified-star/index.ts | plugin | 向两种装配提供修改标记插件实例 | 2 | 0 |
| src/application/Editor.ts | kernel | 调度命令并协调会话、存储和历史 | 134 | 45 |
| src/application/EditorSession.ts | kernel | 维护活动文档和默认保存路径 | 25 | 8 |
| src/application/History.ts | kernel | 管理编辑草稿、撤销和重做栈及历史阻断点 | 56 | 11 |
| src/application/HistoryEntry.ts | kernel | 保存一项编辑的前后快照与双向反馈 | 11 | 1 |
| src/application/ShapeFactory.ts | kernel | 集中处理图形创建和读入构造 | 26 | 11 |
| src/application/TreeFormatter.ts | kernel | 排列整树、子树和单节点的文字输出 | 36 | 11 |
| src/application/commands/AddToCommand.ts | plugin | 把图形移入指定容器并记录原位置反馈 | 17 | 4 |
| src/application/commands/Command.ts | plugin | 定义一次编辑和对应撤销反馈的协议 | 6 | 0 |
| src/application/commands/CommandArguments.ts | plugin | 统一检查命令参数个数并解析数值 | 15 | 8 |
| src/application/commands/CreateCommand.ts | plugin | 解析父组与创建参数并将新图形加入文档 | 24 | 5 |
| src/application/commands/DeleteCommand.ts | plugin | 删除目标子树并说明恢复位置 | 18 | 4 |
| src/application/commands/GroupCommand.ts | plugin | 把多个图形组成新分组 | 15 | 3 |
| src/application/commands/MoveCommand.ts | plugin | 平移目标并生成逆向位移提示 | 17 | 3 |
| src/application/commands/ReorderCommand.ts | plugin | 调整同级图形的前后次序 | 17 | 4 |
| src/application/commands/ScaleCommand.ts | plugin | 校验缩放因子并缩放图形或子树 | 20 | 6 |
| src/application/commands/SetCommand.ts | plugin | 读取旧值并处理属性修改与恢复提示 | 21 | 5 |
| src/application/commands/UngroupCommand.ts | plugin | 解除分组并恢复子节点的同级关系 | 13 | 3 |
| src/application/ports/DocumentStore.ts | kernel | 定义文档读取及写出端口 | 8 | 0 |
| src/cli/Repl.ts | assembly | 逐行读取终端输入并分离正常输出和错误 | 29 | 8 |
| src/cli/Tokenizer.ts | assembly | 按空白、引号和转义规则拆分命令参数 | 29 | 14 |
| src/domain/EditorError.ts | kernel | 表示可向用户报告的编辑错误并校验数字 | 12 | 5 |
| src/domain/SvgDocument.ts | kernel | 维护画布、整树标识约束和结构编辑操作 | 117 | 50 |
| src/domain/shapes/Group.ts | kernel | 封装子节点次序、父子关系与组合变换 | 40 | 18 |
| src/domain/shapes/Shape.ts | kernel | 定义统一图形接口、样式和树操作默认行为 | 72 | 37 |
| src/extensions/AttributeHandler.ts | kernel | 定义属性匹配、旧值读取和修改协议 | 7 | 0 |
| src/extensions/Command.ts | kernel | 声明命令名称、帮助语法、文档前提和执行策略 | 8 | 0 |
| src/extensions/DirectoryReader.ts | kernel | 隔离目录条目读取接口与具体文件系统 | 8 | 0 |
| src/extensions/ExecutionContext.ts | kernel | 限定命令执行时可用的查询、编辑和会话操作 | 16 | 0 |
| src/extensions/ExtensionRegistry.ts | kernel | 暂存并核对注册项，分发命令、图形、属性和树标签 | 140 | 100 |
| src/extensions/Plugin.ts | kernel | 声明激活入口、贡献清单和注册上下文 | 24 | 0 |
| src/extensions/ShapeProvider.ts | kernel | 约定图形构造与 SVG 记录读入协议 | 16 | 0 |
| src/extensions/TreeDecorator.ts | kernel | 约定树行标签、渲染上下文和成功事件回调 | 20 | 0 |
| src/host/BuiltinCommand.ts | assembly | 把内置操作和命令元数据封装为注册项 | 7 | 2 |
| src/host/BuiltinCommandsPlugin.ts | assembly | 注册基础命令并注入编辑构造和属性分发逻辑 | 50 | 24 |
| src/host/PluginLoader.ts | assembly | 解析配置与模块路径并将插件交给统一激活入口 | 65 | 31 |
| src/host/bootstrap.ts | assembly | 创建默认宿主，装配服务并激活基础图形和命令 | 39 | 6 |
| src/infrastructure/FileDocumentStore.ts | assembly | 在文件与文档之间传递 SVG 文本并处理读写错误 | 38 | 9 |
| src/infrastructure/NodeDirectoryReader.ts | assembly | 把 Node 文件系统条目适配为目录服务数据 | 11 | 7 |
| src/infrastructure/SvgCodec.ts | assembly | 解析受支持的 SVG 子集、分配标识并编码文档 | 101 | 52 |
| src/main.ts | assembly | 选择装配方式并启动命令行会话 | 26 | 1 |
| src/public.ts | kernel | 集中导出插件可依赖的类型和领域对象 | 12 | 0 |

Physical lines; AST cyclomatic sum per implemented function: 1 + if/conditional/loops/catch/case/&&/||/??. Nested functions counted separately. Baseline concrete leaves and command implementations classify as plugin for before/after comparability; structural Group remains kernel.
