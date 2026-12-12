# 鹿途AI智能体

鹿先森的个人站点，分享 AI 工作流、视频创作和智能体协作的实战手记。首页还保留了个人行动日志和微信公众号入口。

## 本地预览

直接打开 `index.html`。也可以在项目根目录运行 `python -m http.server 8000 --bind 127.0.0.1`，然后在浏览器打开 `http://127.0.0.1:8000/`。

## 文件结构

- `index.html` 为首页，`notes/` 包含 Coze、Gemini 和 OpenClaw 三篇手记。
- `style.css` 负责首页和文章的响应式样式，`site.js` 处理导航、阅读布局和文本复制。
- `mark.svg` 为站点标识，`ai-blogger-personal-site-assets/` 存放插画、头像、二维码及字形子集。
- 手写签名使用 Ma Shan Zheng，标题使用 Noto Sans SC。授权文件见资源目录内的两份 OFL 文档。增改标题时，未收录的字会使用系统字体。

## 发布

本站是纯静态 HTML，无需构建。Vercel 使用 `vercel.json` 中的简洁网址配置。发布前请检查首页、三篇手记、移动端导航、复制按钮和二维码。
