import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { runFactoryForTest } from "@pbuilder/sdk/testing";
import { repoFiles } from "../_hex/seed.ts";
import factory from "./factory.ts";

const cwd = process.cwd();
let scratch: string | undefined;

afterEach(() => {
  process.chdir(cwd);
  if (scratch) rmSync(scratch, { recursive: true, force: true });
  scratch = undefined;
});

const MODEL = "docs/transfers/domain-model.md";
const code = [
  "src/Transfers.Application/Ports/IAccountsGateway.cs",
  "src/Transfers.Application/Ports/ITransferLog.cs",
  "src/Transfers.Application/TransferMoney.cs",
  "src/Transfers.Application/GetTransfer.cs",
  "src/Bank.Api/Transfers/TransferMoneyEndpoint.cs",
  "src/Bank.Api/Transfers/GetTransferEndpoint.cs",
];
const complete = (): Record<string, string> => ({ ...repoFiles(MODEL), ...Object.fromEntries(code.map((path) => [path, "// code\n"])) });

/** The files are written to a scratch workspace too, because the schematic lists the docs with node:fs. */
const run = (files: Record<string, string>) => {
  scratch = mkdtempSync(join(tmpdir(), "hex-docs-coverage-"));
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(scratch, dirname(path)), { recursive: true });
    writeFileSync(join(scratch, path), text);
  }
  writeFileSync(join(scratch, "project-builder.json"), "{}");
  process.chdir(scratch);
  return runFactoryForTest(factory, {}, { packageDir: import.meta.dir, seed: files, role: "evaluation", name: "default:hex-docs-coverage" });
};

const without = (path: string): Record<string, string> => {
  const files = complete();
  delete files[path];
  return files;
};

describe("hex-docs-coverage", () => {
  test("a context whose documented code all exists has no findings", async () => {
    const { error, result } = await run(complete());
    expect(error).toBeUndefined();
    expect(result?.items).toEqual([]);
  });

  test("a documented driven port without its interface points at its row and names hex-driven-port", async () => {
    const { error, result } = await run(without("src/Transfers.Application/Ports/ITransferLog.cs"));
    expect(error).toBeUndefined();
    expect(result?.items).toEqual([
      {
        rule: "docs-driven-port-without-code",
        severity: "error",
        message: "Transfers: the driven port TransferLog is documented but src/Transfers.Application/Ports/ITransferLog.cs does not exist",
        path: MODEL,
        range: { start: { line: 64, column: 1 } },
        fix: { schematic: "default:hex-driven-port", inputs: { context: "Transfers", port: "TransferLog" } },
        source: "default:hex-docs-coverage",
      },
    ]);
  });

  test("a documented use case without its class points at its row and names hex-use-case", async () => {
    const { result } = await run(without("src/Transfers.Application/GetTransfer.cs"));
    expect(result?.items).toEqual([
      {
        rule: "docs-use-case-without-code",
        severity: "error",
        message: "Transfers: the use case GetTransfer is documented but src/Transfers.Application/GetTransfer.cs does not exist",
        path: MODEL,
        range: { start: { line: 57, column: 1 } },
        fix: { schematic: "default:hex-use-case", inputs: { context: "Transfers", name: "GetTransfer" } },
        source: "default:hex-docs-coverage",
      },
    ]);
  });

  test("a documented route without its endpoint points at its row and names hex-endpoint", async () => {
    const { result } = await run(without("src/Bank.Api/Transfers/GetTransferEndpoint.cs"));
    expect(result?.items).toEqual([
      {
        rule: "docs-endpoint-without-code",
        severity: "error",
        message: "Transfers: the route GET /api/transfers/{transferId} is documented but src/Bank.Api/Transfers/GetTransferEndpoint.cs does not exist",
        path: MODEL,
        range: { start: { line: 71, column: 1 } },
        fix: { schematic: "default:hex-endpoint", inputs: { context: "Transfers", use_case: "GetTransfer" } },
        source: "default:hex-docs-coverage",
      },
    ]);
  });
});
