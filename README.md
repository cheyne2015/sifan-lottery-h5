# 思帆彩票选号分析H5

一个零构建的静态 H5 应用，可直接托管到 HTTPS 静态站点。功能包括：

- 大乐透、双色球、排列三、排列五选号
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
│   ├── latest.json
│   └── sample-lottery.json
├── scf/
│   ├── update-lottery-data.mjs
│   ├── package.json
│   └── README.md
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

页面打开时会优先读取 `data/latest.json`。如果该文件不存在或读取失败，会回退到浏览器缓存或 `data/sample-lottery.json`。

可以导入或由定时函数生成如下 JSON：

```json
{
  "meta": { "name": "Official latest data" },
  "dlt": [
    { "issue": "26058", "date": "2026-05-27", "front": [7, 12, 13, 18, 34], "back": [1, 5] }
  ],
  "ssq": [
    { "issue": "2026059", "date": "2026-05-26(二)", "red": [8, 16, 26, 28, 29, 30], "blue": [15] }
  ],
  "pl3": [
    { "issue": "26137", "date": "2026-05-27", "digits": [5, 4, 4] }
  ],
  "pl5": [
    { "issue": "26137", "date": "2026-05-27", "digits": [5, 4, 4, 3, 6] }
  ]
}
```

## 自动更新数据

推荐使用 `scf/update-lottery-data.mjs` 部署腾讯云 SCF 定时函数，每天自动抓取官方数据并写入 COS 的 `data/latest.json`。部署细节见 `scf/README.md`。

## 在线开奖接口

页面内置了常见官方接口适配器：

- 大乐透、排列三、排列五：体育彩票开奖接口
- 双色球：中国福利彩票开奖接口

这些接口是否能在浏览器中直接访问，取决于目标站点当时的 CORS、反爬和 HTTPS 策略。若部署后查询失败，建议使用白名单代理、定时函数快照或手动导入 JSON。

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
data/latest.json
data/sample-lottery.json
README.md
```

如果使用腾讯云 COS，把 `cos-upload` 目录中的文件上传到存储桶根目录。
