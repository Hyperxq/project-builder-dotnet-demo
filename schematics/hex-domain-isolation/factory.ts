import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import * as csharp from "@pbuilder/sdk/csharp";
import * as msbuild from "@pbuilder/sdk/msbuild";
import type { Input, Result } from "./schema.generated.ts";

// The runner's working directory is a scratch one, so the workspace is the repository the manifest sits in.
const root = existsSync("project-builder.json") ? "." : join(import.meta.dir, "..", "..");

const OUTER_LAYERS = ["Application", "Infrastructure"];

/** "Accounts.Application.Ports" and "Bank.Api.Accounts" are outer; "Bank.Kernel" is not. */
const isOuter = (dotted: string): boolean => {
  const segments = dotted.split(".");
  return segments.some((segment) => OUTER_LAYERS.includes(segment)) || (segments[0] === "Bank" && segments[1] === "Api");
};

const domainDirs = (): string[] =>
  existsSync(join(root, "src"))
    ? readdirSync(join(root, "src"), { withFileTypes: true })
        .filter((entry) => entry.isDirectory() && entry.name.endsWith(".Domain"))
        .map((entry) => `src/${entry.name}`)
        .sort()
    : [];

const filesOf = (dir: string, extension: string): string[] =>
  readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
    .map((entry) => relative(root, join(entry.parentPath, entry.name)))
    .filter((path) => !/\/(bin|obj)\//.test(path))
    .sort();

const referencedProjects = (text: string): { include: string; line: number }[] => {
  const found: { include: string; line: number }[] = [];
  const parser = new msbuild.astLibrary.SaxesParser();
  parser.on("opentag", (tag) => {
    const include = tag.attributes.Include;
    if (tag.name === "ProjectReference" && typeof include === "string") found.push({ include, line: parser.line });
  });
  parser.write(text).close();
  return found;
};

const usings = (text: string): { namespace: string; line: number }[] => {
  const parser = new csharp.astLibrary.Parser();
  parser.setLanguage(csharp.language);
  const tree = parser.parse(text);
  try {
    return tree!.rootNode.descendantsOfType("using_directive").flatMap((node) => {
      const target = node!.namedChildren.at(-1);
      return target ? [{ namespace: target.text, line: node!.startPosition.row + 1 }] : [];
    });
  } finally {
    tree?.delete();
    parser.delete();
  }
};

export default async (_input: Input): Promise<Result> => {
  const items: Result["items"] = [];
  for (const dir of domainDirs()) {
    for (const path of filesOf(dir, ".csproj")) {
      const references = await msbuild.find(path).inspect((doc) => referencedProjects(doc.text));
      for (const { include, line } of references) {
        const project = include.split(/[\\/]/).pop()!.replace(/\.csproj$/, "");
        if (!isOuter(project)) continue;
        items.push({
          rule: "domain-references-outer-project",
          severity: "error",
          message: `the Domain project references ${project}; the Domain must not depend on Application, Infrastructure or Bank.Api`,
          path,
          range: { start: { line, column: 1 } },
        });
      }
    }
    for (const path of filesOf(dir, ".cs")) {
      const found = await csharp.find(path).inspect((doc) => usings(doc.text));
      for (const { namespace, line } of found) {
        if (!isOuter(namespace)) continue;
        items.push({
          rule: "domain-uses-outer-namespace",
          severity: "error",
          message: `the Domain uses ${namespace}; the Domain must not depend on Application, Infrastructure or Bank.Api`,
          path,
          range: { start: { line, column: 1 } },
        });
      }
    }
  }
  return { items };
};
