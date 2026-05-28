# 腾讯云定时更新开奖数据

这个目录用于腾讯云 SCF 定时函数。函数每天抓取官方开奖接口，并写入 COS：

- `data/latest.json`
- `data/dlt.json`
- `data/ssq.json`
- `data/pl3.json`
- `data/pl5.json`

H5 打开时会优先读取 `./data/latest.json`，所以用户不用手动点击“查询开奖”。

## 函数配置

运行环境选择 `Node.js 20.19`，执行方法填：

```text
index.main_handler
```

如果腾讯云文件名是 `index.mjs`，把 `update-lottery-data.mjs` 的内容复制进去即可。

定时触发器建议：

```text
0 10 0 * * * *
```

表示每天北京时间 00:10 执行。

## 环境变量

在云函数环境变量里配置：

```text
SECRET_ID=你的腾讯云 SecretId
SECRET_KEY=你的腾讯云 SecretKey
BUCKET=h5-1321487370
REGION=ap-hongkong
PAGE_SIZE=120
```

`BUCKET` 要用 COS 控制台里的完整 Bucket 名，通常是 `桶名-APPID`。你的 COS 静态站域名是 `h5-1321487370.cos-website.ap-hongkong.myqcloud.com`，所以通常填 `h5-1321487370`。

## 依赖

函数需要依赖：

```text
cos-nodejs-sdk-v5
```

如果控制台支持终端，在函数代码目录运行：

```bash
npm install
```

如果不支持在线安装，就在本地进入 `scf` 目录运行 `npm install`，再把 `index.mjs`、`package.json`、`node_modules` 一起打包上传。

## 验证

手动测试函数，成功返回类似：

```json
{
  "ok": true,
  "count": {
    "dlt": 120,
    "ssq": 120,
    "pl3": 120,
    "pl5": 120
  }
}
```

然后访问：

```text
https://h5.0cy.top/data/latest.json
```

能看到 JSON 就说明 H5 会自动读取最新快照。
