# 微信读书导出助手 (weread-dl)

微信读书电子书导出浏览器插件，参考 [wrx](https://github.com/jooooock/wrx) 项目实现。

## 功能

- 在微信读书网页版阅读页面自动添加「导出本书数据」和「清理缓存」按钮
- 拦截微信读书 API 请求，自动缓存章节数据到 IndexedDB
- 目录红点标识已缓存/未缓存章节状态
- 自动翻页功能，逐页阅读缓存所有章节
- 一键导出 JSON 格式书籍数据
- 导出后可前往 [ebook-exporter.deno.dev](https://ebook-exporter.deno.dev) 解密转换为 HTML/EPUB

## 安装

1. 打开 Chrome，进入 `chrome://extensions/`
2. 开启右上角「开发者模式」
3. 点击「加载已解压的扩展程序」，选择本项目的 `src` 目录

## 使用

1. 登录 [微信读书网页版](https://weread.qq.com)
2. 打开一本书的阅读页面
3. 页面右上角会出现以下按钮：
   - **自动阅读开关** — 开启后自动翻页缓存所有章节
   - **导出本书数据** — 导出已缓存的书籍数据为 JSON 文件
   - **清理缓存** — 清除当前书籍的缓存数据
   - **进度显示** — 显示已缓存章节数/总章节数
4. 打开目录弹框，红点表示未缓存，绿点表示已缓存
5. 全部缓存完成后按钮变为绿色「已完整」状态
6. 点击「导出本书数据」下载 JSON 文件
7. 前往 [ebook-exporter.deno.dev](https://ebook-exporter.deno.dev) 上传 JSON 文件解密转换

## 文件结构

```
src/
├── manifest.json           # 插件配置
├── background.js           # 后台服务
├── popup.html              # 弹出面板
├── assets/
│   ├── icon.svg            # 图标
│   └── popup.js            # 弹出面板逻辑
├── common/
│   ├── inject.js           # 注入脚本（将 xhr-fetch 加载到页面上下文）
│   ├── utils.js            # 公共工具函数
│   └── xhr-fetch.js        # XHR/Fetch 拦截器（运行在 MAIN world）
├── rules/
│   └── weread.json         # (可扩展) declarativeNetRequest 规则
└── sites/weread/
    ├── auto.js             # 自动翻页功能
    ├── content.js          # 主内容脚本（按钮+数据接收）
    ├── crypto-js@4.2.0.min.js  # CryptoJS 库
    ├── store.js            # IndexedDB 存储层
    ├── toc.css             # 目录样式
    └── utils.js            # 微信读书专用工具（hash 等）
```

## 注意事项

- ⚠️ 使用本插件有封号风险，建议使用小号
- VIP 专享内容需要 VIP 权益才能缓存导出
- 数据是加密格式，需配合解密端使用
- 缓存数据存储在浏览器 IndexedDB 中，可手动清除

## 工作原理

1. `common/xhr-fetch.js` 注入到页面上下文（MAIN world），拦截 XHR 和 Fetch 请求
2. 拦截到的书籍相关 API 数据通过 `postMessage` 发送给 content script
3. content script 将数据存储到 IndexedDB
4. 目录页面显示红绿点标识缓存进度
5. 用户点击导出时，从 IndexedDB 读取数据并生成为 JSON 文件下载
6. 自动翻页通过模拟点击翻页按钮实现逐页阅读缓存