# ADR 004：目录访问端口与确定性输出
状态：成员 A 已实现。日期：2026-12-15。

DirCommand 是适配器模式的 Client；DirectoryReader 是 Target；NodeDirectoryReader 是 Adapter；Node fs.readdir/Dirent 是 Adaptee。接口向命令暴露中立的 name/kind，不泄漏 Node Dirent。

宿主提供目录服务，当前代码装配和配置装配均从 PluginContext.directory 获取。目录每次取 CLI 进程 cwd，不跟随 SVG 路径。目录、文件、链接、其他项按组排序，各组按 JavaScript 字符串比较的升序排列，不依赖 locale。标记为 [DIR]/[FILE]/[LINK]/[OTHER]，后跟两个空格。符号链接不遍历目标。列出点开头项，过滤 . 和 ..。

dir 是无需文档的 query。它只能获得克隆文档，不能调用 edit；读取失败转换为 cannot read directory: path。默认排序比本地化排序可复现，但非自然数排序。
测试：test/dir.test.ts 的替身/真实适配器；test/assembly.test.ts 的相同目录双装配；scripts/verify-assemblies.mjs 的独立 Git 提交双装配对比。

插件包还提供自己的 npm test 入口（从根目录 npm run test:dir），只运行包内 3 项最小上下文测试，不初始化宿主或其他插件。工程构建和历史指标排除该 .test.ts 文件。
