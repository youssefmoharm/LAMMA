// Checks the live site and keeps one alert open while something is wrong.
// The repository is public, so an alert says what kind of trouble it is and
// nothing more. Staff read the details in the site's own admin pages.
import { setTimeout as wait } from "node:timers/promises";

const { SITE, OWNER, GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = "https://api.github.com" } = process.env;
const everything = process.env.EVERYTHING === "true";
const rehearsal = process.env.REHEARSAL === "true";
const pause = Number(process.env.RETRY_SECONDS ?? 30) * 1000;
const label = "site-alert";

const troubles = {
  site: { title: "لَمّة: الموقع مش بيفتح", text: "الموقع ما فتحش 3 مرات ورا بعض." },
  database: { title: "لَمّة: قاعدة البيانات مش بترد", text: "الموقع بيفتح، بس الحاجات المحفوظة والمنتجات مش بتظهر." },
  failures: { title: "لَمّة: أعطال كتير على الموقع", text: `الموقع شغال، بس فيه حاجة بتتكرر وبتعطل مع الناس. التفاصيل هنا: ${SITE}/ar/admin/failures` },
};

/** Three tries, because one slow answer is not an outage. */
async function insist(check) {
  let trouble;
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    if (attempt > 1) await wait(pause);
    trouble = await check().catch((error) => {
      console.log(`Try ${attempt}: ${error.cause?.code ?? error.name}`);
      return "site";
    });
    if (!trouble) return null;
  }
  return trouble;
}

const open = (path) => fetch(`${SITE}${path}`, { signal: AbortSignal.timeout(25_000), headers: { "User-Agent": "lamma-watch" } });

async function checkPage() {
  const response = await open("/ar");
  console.log(`Page: ${response.status}`);
  return response.ok && (await response.text()).includes("لَمّة") ? null : "site";
}

async function checkHealth() {
  const response = await open("/api/health");
  const health = await response.json().catch(() => ({}));
  console.log(`Health: ${response.status}`, health);
  if (response.ok) return null;
  return health.failures === "many" ? "failures" : "database";
}

async function github(path, method = "GET", body) {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
    method,
    headers: { Authorization: `Bearer ${GITHUB_TOKEN}`, Accept: "application/vnd.github+json" },
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`GitHub answered ${response.status} to ${method} ${path}`);
  return response.json();
}

const alert = (title, text) => github("/issues", "POST", { title, body: `@${OWNER}\n\n${text}`, labels: [label], assignees: [OWNER] });
const say = (issue, text) => github(`/issues/${issue.number}/comments`, "POST", { body: text });
const close = (issue) => github(`/issues/${issue.number}`, "PATCH", { state: "closed" });

if (rehearsal) {
  const issue = await alert("لَمّة: تجربة التنبيه", "دي تجربة بس، الموقع شغال. لو الرسالة دي وصلتك على الإيميل يبقى التنبيهات شغالة.");
  await close(issue);
  console.log(`Rehearsed with #${issue.number}`);
} else {
  // Only the repository's own people can add a label, so nobody else can fake or hide an alert.
  const [issue] = await github(`/issues?state=open&labels=${label}`);
  // An open alert may be about the database, so look at everything before closing it.
  const trouble = (await insist(checkPage)) ?? (everything || issue ? await insist(checkHealth) : null);
  if (trouble) {
    const { title, text } = troubles[trouble];
    if (!issue) await alert(title, `${text}\n\nالرسالة دي هتتقفل لوحدها لما الموقع يرجع يشتغل كويس.`);
    else if (issue.title !== title) {
      await github(`/issues/${issue.number}`, "PATCH", { title });
      await say(issue, text);
    }
    console.log(`Trouble: ${trouble}`);
  } else {
    if (issue) {
      await say(issue, "كله رجع يشتغل كويس.");
      await close(issue);
    }
    console.log("All well");
  }
}
