type Rule = { allow: boolean; path: string };

/** `*` stands for anything and a final `$` for the end. Plain searching, so no pattern can make it slow. */
function matches(rule: string, path: string): boolean {
  const anchored = rule.endsWith("$");
  const [start = "", ...parts] = (anchored ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(start)) return false;
  if (!parts.length) return !anchored || path.length === start.length;
  const last = anchored ? parts.pop() ?? "" : "";
  let at = start.length;
  for (const part of parts) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return path.length - last.length >= at && path.endsWith(last);
}

/** Whether a site's robots.txt lets this robot read a path (RFC 9309). */
export function robotsAllow(text: string, robot: string, path: string): boolean {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let open = false;
  for (const line of text.split(/\r\n?|\n/)) {
    const [, name, value] = /^\s*([a-z-]+)\s*:\s*([^#]*?)\s*(?:#.*)?$/i.exec(line) ?? [];
    if (!name || value === undefined) continue;
    const field = name.toLowerCase();
    if (field === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      open = true;
      groups.at(-1)?.agents.push(value.toLowerCase());
    } else if (field === "allow" || field === "disallow") {
      open = false;
      // An empty rule means nothing.
      if (value) groups.at(-1)?.rules.push({ allow: field === "allow", path: value.slice(0, 500) });
    }
  }
  const named = groups.filter((group) => group.agents.includes(robot.toLowerCase()));
  const rules = (named.length ? named : groups.filter((group) => group.agents.includes("*"))).flatMap((group) => group.rules);
  // The longest matching rule wins, and a tie goes to "allow".
  const [winner] = rules
    .filter((rule) => matches(rule.path, path))
    .sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return winner?.allow ?? true;
}
