import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runFactoryForTest } from "@pbuilder/sdk/testing";
import factory from "./factory.ts";

const cwd = process.cwd();
let scratch: string | undefined;

afterEach(() => {
  process.chdir(cwd);
  if (scratch) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

const csproj = (...references: string[]): string =>
  `<Project Sdk="Microsoft.NET.Sdk">\n  <ItemGroup>\n${references.map((r) => `    <ProjectReference Include="${r}" />\n`).join("")}  </ItemGroup>\n</Project>\n`;

const clean: Record<string, string> = {
  "src/Accounts.Domain/Accounts.Domain.csproj": csproj("..\\Bank.Kernel\\Bank.Kernel.csproj"),
  "src/Accounts.Domain/Errors.cs": "using Bank.Kernel;\n\nnamespace Accounts.Domain;\n\npublic sealed class Errors;\n",
  "src/Accounts.Application/Open.cs": "using Accounts.Domain;\n\nnamespace Accounts.Application;\n\npublic sealed class Open;\n",
};

/** The files are written to a scratch workspace too, because the schematic lists them with node:fs. */
const run = (files: Record<string, string>) => {
  scratch = mkdtempSync(join(tmpdir(), "hex-domain-isolation-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(scratch, dirname(path)), { recursive: true });
    writeFileSync(join(scratch, path), text);
  }
  writeFileSync(join(scratch, "project-builder.json"), "{}");
  process.chdir(scratch);
  return runFactoryForTest(factory, {}, { packageDir: import.meta.dir, seed: files, role: "evaluation", name: "default:hex-domain-isolation" });
};

describe("hex-domain-isolation", () => {
  test("a clean tree has no findings", async () => {
    const { error, result } = await run(clean);
    expect(error).toBeUndefined();
    expect(result?.items).toEqual([]);
  });

  test("a Domain project referencing Infrastructure is an error on the reference's line", async () => {
    const { error, result } = await run({
      ...clean,
      "src/Accounts.Domain/Accounts.Domain.csproj": csproj("..\\Bank.Kernel\\Bank.Kernel.csproj", "..\\Accounts.Infrastructure\\Accounts.Infrastructure.csproj"),
    });
    expect(error).toBeUndefined();
    expect(result?.items).toEqual([
      {
        rule: "domain-references-outer-project",
        severity: "error",
        message: "the Domain project references Accounts.Infrastructure; the Domain must not depend on Application, Infrastructure or Bank.Api",
        path: "src/Accounts.Domain/Accounts.Domain.csproj",
        range: { start: { line: 4, column: 1 } },
        source: "default:hex-domain-isolation",
      },
    ]);
  });

  test("a Domain project referencing Bank.Api or Application is an error", async () => {
    const { result } = await run({
      ...clean,
      "src/Accounts.Domain/Accounts.Domain.csproj": csproj("../Bank.Api/Bank.Api.csproj", "../Accounts.Application/Accounts.Application.csproj"),
    });
    expect(result?.items.map((item) => item.message.split(";")[0])).toEqual([
      "the Domain project references Bank.Api",
      "the Domain project references Accounts.Application",
    ]);
  });

  test("a using of an Application namespace is an error on the using's line", async () => {
    const { error, result } = await run({
      ...clean,
      "src/Accounts.Domain/Account.cs": "using Bank.Kernel;\nusing Accounts.Application.Ports;\n\nnamespace Accounts.Domain;\n\npublic sealed class Account;\n",
    });
    expect(error).toBeUndefined();
    expect(result?.items).toEqual([
      {
        rule: "domain-uses-outer-namespace",
        severity: "error",
        message: "the Domain uses Accounts.Application.Ports; the Domain must not depend on Application, Infrastructure or Bank.Api",
        path: "src/Accounts.Domain/Account.cs",
        range: { start: { line: 2, column: 1 } },
        source: "default:hex-domain-isolation",
      },
    ]);
  });

  test("a using of Infrastructure or Bank.Api, aliased or static, is an error", async () => {
    const { result } = await run({
      ...clean,
      "src/Accounts.Domain/Sub/Leak.cs":
        "using Infra = Accounts.Infrastructure;\nusing static Bank.Api.Accounts.Endpoints;\nusing System;\n\nnamespace Accounts.Domain.Sub;\n\npublic sealed class Leak;\n",
    });
    expect(result?.items.map((item) => [item.path, item.range?.start.line])).toEqual([
      ["src/Accounts.Domain/Sub/Leak.cs", 1],
      ["src/Accounts.Domain/Sub/Leak.cs", 2],
    ]);
  });

  test("outer layers may use each other and Domain: only Domain projects are checked", async () => {
    const { result } = await run({
      ...clean,
      "src/Accounts.Application/Leak.cs": "using Accounts.Infrastructure;\n\nnamespace Accounts.Application;\n\npublic sealed class Leak;\n",
    });
    expect(result?.items).toEqual([]);
  });
});
