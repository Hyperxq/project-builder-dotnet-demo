import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runFactoryForTest } from "@pbuilder/sdk/testing";
import { repoFiles } from "../_hex/seed.ts";
import contextFactory from "../hex-context/factory.ts";
import docsCoverage from "../hex-docs-coverage/factory.ts";
import domainIsolation from "../hex-domain-isolation/factory.ts";
import portFactory from "../hex-driven-port/factory.ts";
import endpointFactory from "../hex-endpoint/factory.ts";
import useCaseFactory from "../hex-use-case/factory.ts";
import factory, { plan } from "./factory.ts";

const cwd = process.cwd();
let scratch: string | undefined;

afterEach(() => {
  process.chdir(cwd);
  if (scratch) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

const dir = (name: string) => join(import.meta.dir, "..", name);
const children = {
  "default:hex-context": { factory: contextFactory, packageDir: dir("hex-context") },
  "default:hex-driven-port": { factory: portFactory, packageDir: dir("hex-driven-port") },
  "default:hex-use-case": { factory: useCaseFactory, packageDir: dir("hex-use-case") },
  "default:hex-endpoint": { factory: endpointFactory, packageDir: dir("hex-endpoint") },
  "default:hex-docs-coverage": { factory: docsCoverage, packageDir: dir("hex-docs-coverage"), role: "evaluation" as const },
  "default:hex-domain-isolation": { factory: domainIsolation, packageDir: dir("hex-domain-isolation"), role: "evaluation" as const },
};

const MODEL = "docs/transfers/domain-model.md";
const withoutTransfers = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !line.includes("Transfers"))
    .join("\n");

/** The workspace before the Transfers context exists, with only its docs written. */
const before = (): Record<string, string> => {
  const repo = repoFiles(MODEL, "src/Bank.Api/Program.cs", "src/Bank.Api/Bank.Api.csproj", "Bank.slnx");
  return {
    [MODEL]: repo[MODEL],
    "src/Bank.Api/Program.cs": withoutTransfers(repo["src/Bank.Api/Program.cs"]),
    "src/Bank.Api/Bank.Api.csproj": withoutTransfers(repo["src/Bank.Api/Bank.Api.csproj"]),
    "Bank.slnx": withoutTransfers(repo["Bank.slnx"]),
  };
};

const domainProject = (...references: string[]): string =>
  `<Project Sdk="Microsoft.NET.Sdk">\n  <ItemGroup>\n${references.map((r) => `    <ProjectReference Include="${r}" />\n`).join("")}  </ItemGroup>\n</Project>\n`;

/** The evaluations list files with node:fs, so the seed is written to a scratch workspace too. */
const run = (files: Record<string, string>, context = "Transfers") => {
  scratch = mkdtempSync(join(tmpdir(), "hex-feature-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(scratch, dirname(path)), { recursive: true });
    writeFileSync(join(scratch, path), text);
  }
  writeFileSync(join(scratch, "project-builder.json"), "{}");
  process.chdir(scratch);
  return runFactoryForTest(factory, { context }, { packageDir: import.meta.dir, seed: files, children });
};

describe("hex-feature", () => {
  test("reads the ports, the use cases and the routes' use cases from the domain model", () => {
    expect(plan(repoFiles(MODEL)[MODEL])).toEqual({
      ports: ["AccountsGateway", "TransferLog"],
      useCases: ["TransferMoney", "GetTransfer"],
      routes: ["TransferMoney", "GetTransfer"],
    });
  });

  test("builds the context, its ports, use cases and endpoints in one run", async () => {
    const { error, tree } = await run(before());
    expect(error).toBeUndefined();
    for (const path of [
      "src/Transfers.Application/Transfers.Application.csproj",
      "src/Transfers.Application/Ports/IAccountsGateway.cs",
      "src/Transfers.Application/Ports/ITransferLog.cs",
      "src/Transfers.Application/TransferMoney.cs",
      "src/Transfers.Application/GetTransfer.cs",
      "src/Bank.Api/Transfers/TransferMoneyEndpoint.cs",
      "src/Bank.Api/Transfers/GetTransferEndpoint.cs",
    ]) {
      expect(tree.has(path)).toBe(true);
    }
    expect(tree.get("src/Bank.Api/Program.cs")).toContain("builder.Services.AddTransfers();");
    expect(tree.get("src/Transfers.Infrastructure/TransfersServiceCollectionExtensions.cs")).toContain("ITransferLog");
  });

  test("changes nothing for a context whose documented code already exists", async () => {
    const first = await run(before());
    const second = await run({ ...before(), ...Object.fromEntries(first.tree) });
    expect(second.error).toBeUndefined();
    expect(second.tree.size).toBe(0);
  });

  test("fails and writes nothing when an evaluation reports an error", async () => {
    const files = {
      ...before(),
      "src/Accounts.Domain/Accounts.Domain.csproj": domainProject("..\\Accounts.Infrastructure\\Accounts.Infrastructure.csproj"),
    };
    const { error, tree } = await run(files);
    expect(String(error)).toContain("the Domain project references Accounts.Infrastructure");
    expect(String(error)).toContain("src/Accounts.Domain/Accounts.Domain.csproj:3");
    expect(tree.size).toBe(0);
  });

  test("refuses a context with no domain model", async () => {
    const { error } = await run(before(), "Loans");
    expect(String(error)).toContain("document the context first: docs/loans/domain-model.md does not exist");
  });
});
