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
| T1 | S1, S2 | inline | done — 29/29 bun tests | b999ca4 |
| T2 | S3 | delegated (context backstop) | done — 39/39 bun, 42/42 dotnet; real-engine run matches (T6) | 4767b72 |
| T3 | S4 | delegated (context backstop) | done — validate exit 0 clean, 5 planted findings exit 6 | 7f4b904 |
| T4 | S5 | delegated (context backstop) | done — 44/44 bun; hex-feature tree == seven executes; guard rail writes nothing | 5957d46 |
| T5 | S6 | inline | done locally — not yet run on GitHub (needs a push) | eee15e9 |
| T6 | S7 | inline | done — demo-v2-start 32 pass → hex-feature → validate 0 findings → RED 10 fail → GREEN 42 pass | this commit |

## Log

- L1 (2026-12-01, user): "tenemos este demo: https://github.com/Hyperxq/project-builder-dotnet-demo pero tenemos que actualizarlo con la ultima version y con lo nuevo si fuese necesario"
- L2 (2026-12-01, user): selected all four new features: "Hex evaluations (Recommended), CI with validate, Composite with invoke, Drop the I<UseCase> interfaces".
- L3 (2026-12-01): baseline and invoke spike recorded in S1 and S5. SDK 0.23.0 `aspnet.addService` writes `Add<lifetime><service>()` when `implementation` is left out; `msbuild` has `addProject` for `.slnx`.
- L4: route evidence: T2-T4 delegated because the parent session is past the long-session backstop; T1, T5, T6 stay inline (small, or need the parent's git and publishing context).
- L5 (2026-12-01): T6 rehearsal on builder v0.20.1 + sdk 0.23.0 in worktree demo-v2: start (83b15cc, tag demo-v2-start) 32 passed and `validate` exit 6 with six docs-coverage findings; `hex-feature --context=Transfers` 14 create, 3 modify (137b52d, tag demo-v2-generated, 191 lines in 16 src files), validate exit 0; RED 10 failed / 32 passed; GREEN 42 passed (87790e6, tag demo-v2-done, 113 hand-written lines in 8 src files). The demo-v2-done tree equals this branch after ordering Bank.slnx the way addProject writes it, which also confirms T2's generated Transfers code with the real engine. `bun test schematics` 44/44 also on sdk 0.23.1; AGENTS.md and CI now name 0.23.1.
- L6: open items: CI not yet run on GitHub; tags demo-v2-* and the branch are local; the old public tag `demo-start` is left untouched. hex-docs-coverage tests pin docs line numbers (56, 57, 64, 71), so editing docs/transfers/domain-model.md breaks them. With builder v0.20.x the runner's cwd is a scratch dir (intended, R-1); the evaluations resolve the workspace from import.meta.dir until sdk#305 gives handles their path.
