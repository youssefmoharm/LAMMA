// Writes types.ts from the database itself: tables for Kysely, and what each
// function takes and returns.

const types = {
  bool: "boolean", bytea: "Buffer", int2: "number", int4: "number", int8: "number", jsonb: "Json",
  numeric: "number", text: "string", timestamptz: "Date", uuid: "string", void: "void",
};
const pascal = (name) => name.replace(/(?:^|_)([a-z])/g, (_, letter) => letter.toUpperCase());

export async function generateTypes(client) {
  const rows = async (sql) => (await client.query(sql)).rows;
  // One query at a time: they share a connection.
  const enums = await rows(`
    select t.typname as name, array_agg(e.enumlabel::text order by e.enumsortorder) as labels
    from pg_type t join pg_enum e on e.enumtypid = t.oid
    where t.typnamespace = 'public'::regnamespace group by t.typname order by t.typname`);
  const columns = await rows(`
    select c.relname as owner, c.relkind = 'c' as composite, a.attname as name, t.typname as type,
      a.attnotnull as required, a.atthasdef or a.attidentity <> '' as filled, a.attgenerated <> '' or a.attidentity = 'a' as computed
    from pg_class c
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    join pg_type t on t.oid = a.atttypid
    where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'c')
    order by c.relname, a.attnum`);
  const functions = await rows(`
    select p.proname as name, p.proretset as many, r.typname as returns, p.pronargs as inputs, p.pronargdefaults as defaults,
      coalesce(p.proargnames, '{}') as names,
      array(select t.typname::text from unnest(coalesce(p.proallargtypes, p.proargtypes::oid[])) with ordinality as a (id, n)
        join pg_type t on t.oid = a.id order by a.n) as types
    from pg_proc p join pg_type r on r.oid = p.prorettype
    where p.pronamespace = 'public'::regnamespace and p.prokind = 'f' and r.typname <> 'trigger'
    order by p.proname`);

  const composites = [...new Set(columns.filter((column) => column.composite).map((column) => column.owner))];
  const known = new Set([...enums.map((row) => row.name), ...composites]);
  const type = (name) => {
    if (name.startsWith("_")) return `${type(name.slice(1))}[]`;
    if (known.has(name)) return pascal(name);
    if (!types[name]) throw new Error(`generate-types.mjs does not know the type ${name}`);
    return types[name];
  };
  const byOwner = (composite) => Map.groupBy(columns.filter((column) => column.composite === composite), (column) => column.owner);
  const column = ({ type: name, required, filled, computed }) => {
    const value = `${type(name)}${required ? "" : " | null"}`;
    return computed ? `Computed<${value}>` : filled && required ? `Default<${value}>` : value;
  };

  const lines = [
    "// Written by `pnpm db:types` from the database itself. Change a migration instead.",
    'import type { ColumnType } from "kysely";',
    "",
    "/** Filled in by the database when left out. */",
    "type Default<T> = ColumnType<T, T | undefined, T>;",
    "/** Always worked out by the database. */",
    "type Computed<T> = ColumnType<T, never, never>;",
    "",
    "export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];",
    "",
    ...enums.map((row) => `export type ${pascal(row.name)} = ${row.labels.map((label) => JSON.stringify(label)).join(" | ")};`),
  ];
  for (const [name, fields] of byOwner(true)) {
    // PostgreSQL promises nothing about the parts of a composite type.
    lines.push("", `export interface ${pascal(name)} {`, ...fields.map((field) => `  ${field.name}: ${type(field.type)} | null;`), "}");
  }
  lines.push("", "export interface Tables {");
  for (const [name, fields] of byOwner(false)) {
    lines.push(`  ${name}: {`, ...fields.map((field) => `    ${field.name}: ${column(field)};`), "  };");
  }
  lines.push("}", "", "/** Every argument may be null: it is up to the function what that means. */", "export interface Functions {");
  for (const { name, many, returns, inputs, defaults, names, types: all } of functions) {
    const args = all.slice(0, inputs).map((argument, index) => `${names[index]}${index >= inputs - defaults ? "?" : ""}: ${type(argument)} | null`);
    const table = returns === "record" ? `{ ${all.slice(inputs).map((field, index) => `${names[inputs + index]}: ${type(field)}`).join("; ")} }` : type(returns);
    lines.push(`  ${name}: {`, `    args: ${args.length > 0 ? `{ ${args.join("; ")} }` : "Record<never, never>"};`, `    returns: ${table}${many ? "[]" : ""};`, "  };");
  }
  lines.push("}", "");
  return lines.join("\n");
}
