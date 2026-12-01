# sdk-update-evaluations-invoke

Objective: bring the bank demo to `builder` v0.20.1 and `@pbuilder/sdk` 0.23.0, and add what the new versions enable: evaluation schematics, a composite built with `invoke`, CI with `builder validate`, and use cases registered without a driving-port interface.
Branch: feat/sdk-0.23-update (from feat/bank-hex-demo). Delivery: local work-unit commits, ask-on-risk; push, PR and moving any public tag are the user's decisions. Test runner: `bun test schematics` (needs the gitignored `tsconfig.json` from AGENTS.md), `dotnet test`.

## Specs

- S1 — Versions: AGENTS.md and DEMO.md name `builder` v0.20.1 and `@pbuilder/sdk` 0.23.0; `project-builder.json` uses the current manifest shape (`externals` instead of `dependencies`, `glob.exclude`). Baseline (verified 2026-12-01): on v0.20.1 + 0.23.0 the seven demo `execute` calls from `demo-start` are byte-identical to `dfa8401`, `bun test schematics` 29/29, `dotnet test` 42/42 after the `45e6122` fallback.
- S2 — `hex-context` adds the new projects to `Bank.slnx` with the msbuild dialect's `addProject(path, { folder })` instead of `.modify()`; AGENTS.md drops the "`addProjectReference` rejects `.slnx`" gap.
- S3 — "Drop the I<UseCase> interfaces": "Use the new `addService` without an interface. Changes the generated code: it breaks the byte-for-byte rehearsal and requires redoing dfa8401, 45e6122 and DEMO.md." The hand-written Accounts context (the canon the templates come from), the templates, the schematic tests and the Transfers context change together; `dotnet test` stays green.
- S4 — "Hex evaluations": "Evaluation schematics in C#: the Domain must not reference Infrastructure (reads .csproj with the MSBuild dialect and `using` with the C# dialect), and every use case documented in domain-model.md has its endpoint (checks docs against code)." Each finding carries a path and line; a finding that a generator can close carries `fix` naming that schematic and its inputs.
- S5 — "Composite with invoke": "A `hex-feature` schematic that calls hex-driven-port, hex-use-case and hex-endpoint with `invoke` (Lego pieces)." Spike (2026-12-01): a composite invoking hex-context, both driven ports, both use cases and both endpoints for Transfers produced output byte-identical to `dfa8401` in one run (14 create, 3 modify). Assumption: it reads the context's ports, use cases and endpoints from `docs/<context>/domain-model.md` instead of taking them as inputs.
- S6 — "CI with validate": "GitHub Action that runs `builder validate` on every PR and annotates the findings on the line, like pbuilder-evaluations-demo."
- S7 — Demo script and docs: DEMO.md, AGENTS.md and docs/README.md describe the new flow; a clean rehearsal from the new starting point reproduces the new reference commit byte for byte, and the new finished-context fallback reaches the full suite green.

## Tasks

| ID | Specs | Route | Status | Commit |
|---|---|---|---|---|
| T1 | S1, S2 | inline | pending | |
| T2 | S3 | delegated (context backstop) | pending | |
| T3 | S4 | delegated (context backstop) | pending | |
| T4 | S5 | delegated (context backstop) | pending | |
| T5 | S6 | inline | pending | |
| T6 | S7 | inline | pending | |

## Log

- L1 (2026-12-01, user): "tenemos este demo: https://github.com/Hyperxq/project-builder-dotnet-demo pero tenemos que actualizarlo con la ultima version y con lo nuevo si fuese necesario"
- L2 (2026-12-01, user): selected all four new features: "Hex evaluations (Recommended), CI with validate, Composite with invoke, Drop the I<UseCase> interfaces".
- L3 (2026-12-01): baseline and invoke spike recorded in S1 and S5. SDK 0.23.0 `aspnet.addService` writes `Add<lifetime><service>()` when `implementation` is left out; `msbuild` has `addProject` for `.slnx`.
- L4: route evidence: T2-T4 delegated because the parent session is past the long-session backstop; T1, T5, T6 stay inline (small, or need the parent's git and publishing context).
