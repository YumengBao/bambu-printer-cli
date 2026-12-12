# 第三方依赖

本项目的 CLI 代码使用 Apache-2.0，基于原有本地 bambu 2.0.0 脚本整理。本项目不是 Bambu Lab 官方产品。

安装包包含下列第三方软件及其传递依赖，原有许可证归各自作者所有：

- [bambu-mcp](https://github.com/Eyalm321/bambu-mcp)：MIT，打印机 MCP 服务。
- [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)：MIT，CLI 与 MCP 子进程通信。
- bambu-js 及其 MQTT、FTPS 等依赖：具体版本和许可证见包内各依赖的 package.json、LICENSE 文件，以及构建产物 dependencies.json。

版本以 package.json 和 package-lock.json 为准。本项目不修改上游 MCP 协议实现，bundleDependencies 会保留 npm 包随附的许可证和说明。第三方能力、机型支持和固件兼容性请同时参考包内 bambu-mcp/README.md。

## bambu-mcp 的 MIT 许可条款

发布包标注作者 Eyalm321、许可证 MIT，未附独立 LICENSE 文件。以下保留 MIT 许可条款；各软件的版权归各自权利人所有。

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.

## 独立包运行时

Mac 独立包还分发 Node.js 官方二进制，精确版本及 SHA256 见 runtime-lock.json。其完整第三方许可保存在独立包 runtime/LICENSE，CLI 的 Apache-2.0 许可不覆盖这些组件。官方来源：https://nodejs.org/ 。
