import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { find } from "@pbuilder/sdk/commons";
import { pascal, paths, table } from "../_hex/lib.ts";
import type { Input, Result } from "./schema.generated.ts";

// The runner's working directory is a scratch one, so the workspace is the repository the manifest sits in.
const root = existsSync("project-builder.json") ? "." : join(import.meta.dir, "..", "..");

const bare = (cell: string): string => cell.replace(/`/g, "").trim();

/** The 1-based line of the row of `heading` whose first cell, or `cell` when given, is `name`. */
const rowLine = (model: string, heading: string, name: string, cell = 0): number => {
  const lines = model.split("\n");
  const start = lines.indexOf(`## ${heading}`);
  for (let i = start + 1; i < lines.length && !lines[i].startsWith("## "); i++) {
    if (lines[i].startsWith("|") && bare(lines[i].slice(1, -1).split(/(?<!\\)\|/)[cell]) === name) return i + 1;
  }
  return start + 1;
};

const contexts = (): string[] =>
  existsSync(join(root, "docs"))
    ? readdirSync(join(root, "docs"), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && existsSync(join(root, "docs", entry.name, "domain-model.md")))
        .map((entry) => entry.name)
        .sort()
    : [];

export default async (_input: Input): Promise<Result> => {
  const items: Result["items"] = [];
  for (const dir of contexts()) {
    const context = dir.split("-").map(pascal).join("");
    const path = `docs/${dir}/domain-model.md`;
    const model = (await find(path).read()) ?? "";
    const p = paths(context);
    const missing = async (file: string) => (await find(file).read()) === undefined;

    for (const [cell] of table(model, "Driven ports")) {
      const port = bare(cell);
      if (!(await missing(`${p.application}/Ports/I${port}.cs`))) continue;
      items.push({
        rule: "docs-driven-port-without-code",
        severity: "error",
        message: `${context}: the driven port ${port} is documented but ${p.application}/Ports/I${port}.cs does not exist`,
        path,
        range: { start: { line: rowLine(model, "Driven ports", port), column: 1 } },
        fix: { schematic: "default:hex-driven-port", inputs: { context, port } },
      });
    }

    for (const [cell] of table(model, "Use cases")) {
      const name = bare(cell);
      if (!(await missing(`${p.application}/${name}.cs`))) continue;
      items.push({
        rule: "docs-use-case-without-code",
        severity: "error",
        message: `${context}: the use case ${name} is documented but ${p.application}/${name}.cs does not exist`,
        path,
        range: { start: { line: rowLine(model, "Use cases", name), column: 1 } },
        fix: { schematic: "default:hex-use-case", inputs: { context, name } },
      });
    }

    for (const [route, useCaseCell] of table(model, "Driving adapters")) {
      const useCase = bare(useCaseCell);
      if (!(await missing(`${p.api}/${useCase}Endpoint.cs`))) continue;
      items.push({
        rule: "docs-endpoint-without-code",
        severity: "error",
        message: `${context}: the route ${bare(route)} is documented but ${p.api}/${useCase}Endpoint.cs does not exist`,
        path,
        range: { start: { line: rowLine(model, "Driving adapters", bare(route)), column: 1 } },
        fix: { schematic: "default:hex-endpoint", inputs: { context, use_case: useCase } },
      });
    }
  }
  return { items };
};
