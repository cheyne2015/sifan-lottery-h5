# 思帆彩票选号分析H5

一个零构建的静态 H5 应用，可直接托管到 HTTPS 静态站点。功能包括：

- 大乐透、双色球、排列五选号
- 开奖与历史开奖数据查询
- JSON 数据导入、导出和本地缓存
- 热号、冷号、遗漏值统计
- 均衡模型、热号倾向、冷号倾向、遗漏补位、纯随机选号
- 浏览器端 Canvas 图表，无需后端和 npm 构建

> 说明：冷热号、遗漏值和概率权重模型只做历史统计与随机权重组合，不会提高中奖概率。

## 文件结构

```text
.
├── index.html
├── styles.css
├── app.js
├── data/
│   └── sample-lottery.json
└── README.md
```

## 本地预览

静态模块脚本不能稳定通过 `file://` 读取本地 JSON，建议用任意静态服务器预览：

```powershell
python -m http.server 8080
```

然后访问：

```text
http://localhost:8080
```

## 数据格式

可以导入如下 JSON：

```json
{
  "meta": { "name": "我的开奖数据" },
  "dlt": [
    { "issue": "2026055", "date": "2026-05-24", "front": [8, 19, 21, 26, 33], "back": [5, 8] }
  ],
  "ssq": [
    { "issue": "2026055", "date": "2026-05-24", "red": [5, 10, 12, 20, 21, 30], "blue": [15] }
  ],
  "pl5": [
    { "issue": "2026135", "date": "2026-05-24", "digits": [4, 1, 9, 6, 1] }
  ]
}
```

## 在线开奖接口

页面内置了常见官方接口适配器：

- 大乐透、排列五：体育彩票开奖接口
- 双色球：中国福利彩票开奖接口

这些接口是否能在浏览器中直接访问，取决于目标站点当时的 CORS、反爬和 HTTPS 策略。若部署后查询失败，建议增加一个只允许白名单 URL 的代理服务，例如 Cloudflare Worker、服务器函数或自有 API，再把代理前缀填到页面的“CORS 代理前缀”。

代理支持两种形式：

```text
https://example.com/proxy?url={url}
https://example.com/proxy?url=
```

第一种会替换 `{url}`，第二种会把目标 URL 编码后追加在末尾。

## 部署到静态 HTTPS 平台

把这些文件提交到仓库根目录，并启用静态页面服务即可：

```text
index.html
styles.css
app.js
data/sample-lottery.json
README.md
```

适合的平台包括 Gitee Pages、GitHub Pages、Cloudflare Pages、Netlify、Vercel 静态部署等。若平台要求入口目录，选择仓库根目录或包含这些文件的目录。
