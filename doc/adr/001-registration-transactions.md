# ADR 001：共享注册路径与原子加载
A 于 2026-12-15 实现。B 侧已复验加载故障和回滚，详见[复核记录](../member-b-review.md)。

## 背景与选项
直接 activate 后立即写全局注册表，失败会残留部分能力；另一选择是各插件自行撤销，难以覆盖所有失败点。

## 决定
ExtensionRegistry.activate 为 shapes/commands/decorators/attributes 创建四份暂存 Map。注册时检查同类重复名及基本接口契约；activate 完成后比较 contributes 的类别及名称集合，缺省为空，不依赖声明顺序。全部成功才一次提交，失败丢弃暂存并报告错误，先前成功插件保留。激活结束后关闭注册上下文，拒绝延迟注册。

代码装配直接调用该方法；配置加载器动态解析、读取 package.json、import 默认实例后调用同一方法。按配置顺序 await 激活，enabled=false 完全跳过，options 原样传给 activate。

## 约束和代价
activate 只能注册能力，不得修改文档、启动不可撤销后台任务或依赖其他未声明副作用。框架只能回滚自己管理的注册，不能撤销任意第三方 I/O。
相对路径基于配置文件目录。目录插件沿用 `createRequire.resolve` 以解析包的 main。包名通过 `import-meta-resolve` 从配置文件的 URL 出发，优先解析 import 导出条件，包只提供 require 条件时回退到 Node 的 CommonJS 解析。运行 tsx 时入口可为 .ts，编译产物入口为 .js。依赖和锁文件仅在框架维护提交 `17672b6` 新增。解析模块路径和实际导入分成两步，以区别不存在的包和包内部依赖错误。
找不到顶层模块与模块内部求值/依赖失败分开处理。前者 not found，后者 failed to activate。无默认导出单独报告，主程序继续。

## 验证
test/loader.test.ts 覆盖四类失败、重复、部分注册回滚、先前能力保留、后续有效插件、禁用项、options 与非法配置。test/extensions.test.ts 检查延迟注册和纯查询契约。
