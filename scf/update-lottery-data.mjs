import https from "node:https";
import COS from "cos-nodejs-sdk-v5";

const DEFAULT_PAGE_SIZE = Number(process.env.PAGE_SIZE || 120);

const LOTTERIES = {
  dlt: {
    name: "大乐透",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=85&provinceId=0&pageSize={count}&isVerify=1&pageNo=1"
  },
  ssq: {
    name: "双色球",
    endpoint:
      "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&pageNo=1&pageSize={count}&systemType=PC"
  },
  pl3: {
    name: "排列三",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=35&provinceId=0&pageSize={count}&isVerify=1&pageNo=1"
  },
  pl5: {
    name: "排列五",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=350133&provinceId=0&pageSize={count}&isVerify=1&pageNo=1"
  }
};

export const main_handler = async () => {
  const updatedAt = new Date().toISOString();
  const data = {
    meta: {
      name: "Official latest data",
      updatedAt,
      source: "Tencent SCF scheduled snapshot"
    },
    dlt: await fetchLottery("dlt"),
    ssq: await fetchLottery("ssq"),
    pl3: await fetchLottery("pl3"),
    pl5: await fetchLottery("pl5")
  };

  await putJson("data/latest.json", data);
  await putJson("data/dlt.json", { meta: data.meta, dlt: data.dlt });
  await putJson("data/ssq.json", { meta: data.meta, ssq: data.ssq });
  await putJson("data/pl3.json", { meta: data.meta, pl3: data.pl3 });
  await putJson("data/pl5.json", { meta: data.meta, pl5: data.pl5 });

  return {
    ok: true,
    updatedAt,
    count: {
      dlt: data.dlt.length,
      ssq: data.ssq.length,
      pl3: data.pl3.length,
      pl5: data.pl5.length
    }
  };
};

async function fetchLottery(lottery) {
  const url = LOTTERIES[lottery].endpoint.replace("{count}", String(DEFAULT_PAGE_SIZE));
  const payload = JSON.parse(await request(url));
  const rows = parseOfficialPayload(lottery, payload);
  if (!rows.length) throw new Error(`${LOTTERIES[lottery].name} did not return draw rows`);
  return rows.slice(0, DEFAULT_PAGE_SIZE);
}

function parseOfficialPayload(lottery, payload) {
  const list = findBestArray(payload);
  return list.map((row, index) => parseOfficialRow(lottery, row, index)).filter(Boolean);
}

function findBestArray(payload) {
  const arrays = [];
  walk(payload, (value) => {
    if (Array.isArray(value) && value.length && typeof value[0] === "object") {
      const sample = value[0] || {};
      const keys = Object.keys(sample).join("|");
      const score = [
        /issue|code|draw|lottery/i.test(keys),
        /date|time/i.test(keys),
        /red|blue|result|number|ball/i.test(keys)
      ].filter(Boolean).length;
      arrays.push({ value, score, length: value.length });
    }
  });
  arrays.sort((a, b) => b.score - a.score || b.length - a.length);
  return arrays[0]?.value || [];
}

function walk(value, visitor, depth = 0) {
  if (depth > 6 || value == null) return;
  visitor(value);
  if (Array.isArray(value)) {
    value.forEach((item) => walk(item, visitor, depth + 1));
  } else if (typeof value === "object") {
    Object.values(value).forEach((item) => walk(item, visitor, depth + 1));
  }
}

function parseOfficialRow(lottery, row, index) {
  const issue =
    row.issue ||
    row.code ||
    row.drawNo ||
    row.drawNum ||
    row.lotteryDrawNum ||
    row.lotteryDrawIssue ||
    `ROW-${index + 1}`;
  const date =
    row.date ||
    row.drawDate ||
    row.drawTime ||
    row.lotteryDrawTime ||
    row.lotteryDrawDate ||
    row.openTime ||
    "";

  if (lottery === "ssq") {
    const all = numberList(row.lotteryDrawResult || row.number || row.result || row.winNumber);
    const explicitRed = numberList(row.red || row.redBalls || row.redBall);
    const explicitBlue = numberList(row.blue || row.blueBalls || row.blueBall);
    const red = (explicitRed.length ? explicitRed : all).slice(0, 6);
    const blue = explicitBlue.length ? explicitBlue.slice(0, 1) : all.slice(6, 7);
    return red.length >= 6
      ? { issue: String(issue), date: String(date), red, blue, source: "auto" }
      : null;
  }

  const nums = numberList(
    row.lotteryDrawResult || row.result || row.number || row.winNumber || row.prizeNumbers || row.openCode
  );

  if (lottery === "dlt" && nums.length >= 7) {
    return {
      issue: String(issue),
      date: String(date),
      front: nums.slice(0, 5),
      back: nums.slice(5, 7),
      source: "auto"
    };
  }

  const digitCounts = { pl3: 3, pl5: 5 };
  if ((lottery === "pl3" || lottery === "pl5") && nums.length >= digitCounts[lottery]) {
    return { issue: String(issue), date: String(date), digits: nums.slice(0, digitCounts[lottery]), source: "auto" };
  }

  return null;
}

function numberList(value) {
  if (Array.isArray(value)) return value.map(Number).filter((item) => Number.isFinite(item));
  if (value == null) return [];
  return (
    String(value)
      .match(/\d+/g)
      ?.map(Number)
      .filter((item) => Number.isFinite(item)) || []
  );
}

function request(url, redirectCount = 0, cookie = "") {
  return new Promise((resolve, reject) => {
    const headers = {
      "User-Agent": "Mozilla/5.0",
      Accept: "application/json,text/plain,*/*",
      Referer: "https://www.cwl.gov.cn/"
    };

    if (cookie) headers.Cookie = cookie;

    const req = https.get(url, { headers, timeout: 12000 }, (res) => {
      const status = res.statusCode || 0;
      const nextCookie = mergeCookie(cookie, res.headers["set-cookie"]);

      if ([301, 302, 303, 307, 308].includes(status)) {
        if (redirectCount >= 8) {
          reject(new Error("too many redirects"));
          return;
        }

        const location = res.headers.location;
        if (!location) {
          reject(new Error(`redirect without location: HTTP ${status}`));
          return;
        }

        const nextUrl = new URL(location, url).toString();
        request(nextUrl, redirectCount + 1, nextCookie).then(resolve).catch(reject);
        return;
      }

      let data = "";
      res.setEncoding("utf8");
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        if (status >= 400) {
          reject(new Error(`HTTP ${status}: ${data.slice(0, 120)}`));
          return;
        }
        resolve(data);
      });
    });

    req.on("timeout", () => {
      req.destroy(new Error("request timeout"));
    });

    req.on("error", reject);
  });
}

function mergeCookie(existing, setCookie) {
  const jar = new Map();

  if (existing) {
    existing.split(";").forEach((part) => {
      const [key, ...rest] = part.trim().split("=");
      if (key && rest.length) jar.set(key, rest.join("="));
    });
  }

  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const item of list) {
    const first = String(item).split(";")[0];
    const [key, ...rest] = first.trim().split("=");
    if (key && rest.length) jar.set(key, rest.join("="));
  }

  return [...jar.entries()].map(([key, value]) => `${key}=${value}`).join("; ");
}

async function putJson(key, payload) {
  const bucket = requiredEnv("BUCKET");
  const region = requiredEnv("REGION");
  const cos = new COS({
    SecretId: requiredEnv("SECRET_ID"),
    SecretKey: requiredEnv("SECRET_KEY")
  });

  await new Promise((resolve, reject) => {
    cos.putObject(
      {
        Bucket: bucket,
        Region: region,
        Key: key,
        Body: JSON.stringify(payload, null, 2),
        ContentType: "application/json; charset=utf-8",
        CacheControl: "no-cache"
      },
      (error, data) => {
        if (error) reject(error);
        else resolve(data);
      }
    );
  });
}

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env ${name}`);
  return value;
}
