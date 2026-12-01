# Demo script — docs-first hexagonal .NET with Project Builder schematics

About 15 minutes. The story: in a hexagonal backend, one endpoint means touching six or seven files across four projects, in the right order, without breaking the dependency rule. The docs say what the business wants, evaluation schematics check the code against the docs and the dependency rule, one composite schematic generates the plumbing, and the developer writes only the business rules.

Rehearsed on 2026-12-01 with `builder` v0.20.1 and `@pbuilder/sdk` 0.23.0 from a clean checkout of `demo-v2-start`: `hex-feature` produced exactly `demo-v2-generated`, the same tree as running the seven generators one by one, and the suite went from 32 passing to 10 failing to 42 passing.

## Before the audience arrives

```sh
git switch -c live-demo demo-v2-start   # Transfers is documented but has no code yet
dotnet test                             # 32 passed: health + the accounts context
```

Prerequisites and one-time setup are in [AGENTS.md](AGENTS.md). Open in the editor: `docs/README.md`, `docs/transfers/domain-model.md`, `docs/transfers/transfer-money.feature`.

## 1. The docs come first (3 min)

- `docs/README.md`: the layers, the context map, and the table of what each schematic reads.
- `docs/transfers/domain-model.md`: the rules, the errors, and the three tables the schematics parse (Use cases, Driven ports, Driving adapters).
- `docs/transfers/transfer-money.feature`: the behaviour in business language, tagged `@draft`.
- The features are the acceptance suite; nothing is copied:

```sh
dotnet test --filter Category=draft --list-tests   # the 10 transfer scenarios, still pending
```

Now ask the repo what the docs promise and the code lacks. One command per shell call, never chained. `BUILDER_MANIFEST=$PWD` makes `builder` read this repo's manifest.

```sh
BUILDER_MANIFEST=$PWD builder validate
```

Exit 6 with six findings from `hex-docs-coverage`, each on the line of `domain-model.md` that documents it: two use cases, two driven ports, two endpoints. Each names the generator that closes it, for example `default:hex-use-case --context=Transfers --name=TransferMoney`. Say: these are evaluation schematics: they read the code through the same C# and MSBuild dialects the generators write with, and they never write.

## 2. Generate the context in one command (3 min)

```sh
BUILDER_MANIFEST=$PWD builder execute default:hex-feature --context=Transfers
```

`14 create, 3 modify`, in one run. Open `schematics/hex-feature/factory.ts`: it reads the three tables and calls the generators with `invoke`, like Lego pieces: `hex-context`, then `hex-driven-port` for each port, `hex-use-case` for each use case, `hex-endpoint` for each route, skipping what already exists. Then it invokes both evaluations and refuses to write anything if either reports an error.

Show the diff: three new projects in `Bank.slnx` and `Bank.Api.csproj` (MSBuild dialect), `Program.cs` (C# dialect), `ITransferLog.cs` with methods and summary from the Driven ports row, `TransferMoney.cs` with command, result and driven ports from the Use cases row and `Handle` left to the developer, `TransferMoneyEndpoint.cs` with route, 201, problem responses and the OpenAPI summary from the docs. Use cases are registered directly, `AddScoped<TransferMoney>()`, with no interface in between.

```sh
BUILDER_MANIFEST=$PWD builder validate   # exit 0, no findings
```

Optional, the guard rail: add a `<ProjectReference>` to `Accounts.Infrastructure` in `src/Accounts.Domain/Accounts.Domain.csproj` on a fresh `demo-v2-start` and run `hex-feature` again. It fails with `Transfers breaks the hexagon rules, nothing was written`, `hex-domain-isolation` points at the line, and `git status` shows nothing but the planted reference.

Optional, the pieces: `hex-endpoint --context=Transfers --use_case=ReverseTransfer` refuses, because the docs have no such route: `Driving adapters has no route for ReverseTransfer in domain-model.md — document the route first`.

## 3. RED (3 min)

Remove `@draft` from both transfer features, add the steps and write the domain. Live typing is optional; the fallback takes the final versions:

```sh
git checkout demo-v2-done -- tests/Bank.Acceptance/Steps/TransfersSteps.cs docs/transfers src/Transfers.Domain
dotnet test   # 10 failed, 32 passed: the generated Handle bodies throw NotImplementedException
```

## 4. GREEN: only the rules are written by hand (4 min)

Write the two `Handle` bodies, `InMemoryTransferLog` and `AccountsContextGateway`, the anti-corruption layer that calls Accounts' `MoveMoney` and translates its error codes. Fallback:

```sh
git checkout demo-v2-done -- src/Transfers.Application src/Transfers.Infrastructure
dotnet test   # 42 passed
```

The numbers, in `src/`: 191 lines in 16 files were generated (`demo-v2-generated`); 113 lines in 8 files were written by hand (`demo-v2-done`).

## 5. It runs (1 min)

```sh
dotnet run --project src/Bank.Api
```

Send the requests in `src/Bank.Api/Accounts/Accounts.http` and `src/Bank.Api/Transfers/Transfers.http` (replace the zero ids with the ones the responses return), and open `http://localhost:5069/openapi/v1.json`.

## 6. The same checks on every PR (1 min)

`.github/workflows/ci.yml` runs the schematic tests, `builder validate` and `dotnet test`. Each finding becomes an annotation on the line it points at, with the fix command.

## If something goes wrong

| Symptom | Cause | Fix |
| --- | --- | --- |
| `execute` reads another manifest | a global `BUILDER_MANIFEST` | prefix the command with `BUILDER_MANIFEST=$PWD` |
| the engine dies with a system fault | commands chained with `&&` or a loop | run each `execute` alone |
| `warn_sdk_root_ambient` | the SDK comes from `BUILDER_SDK_ROOT` | expected, not an error |
| anything else | — | `git switch -C live-demo demo-v2-generated`, or `demo-v2-done` for the finished context |

## Reset

```sh
git switch feat/bank-hex-demo && git branch -D live-demo
```
