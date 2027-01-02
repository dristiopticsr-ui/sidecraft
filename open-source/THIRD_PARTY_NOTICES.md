# BREVIMO JARVIS · Open-source integrations and notices

BREVIMO uses its own Agent Runtime and Windows Companion. The projects below are independent optional engines or building blocks. Their source code is not vendored into the BREVIMO repository in this integration; install and update each only from its official project.

| Project | Purpose | Licence / boundary | Official source |
|---|---|---|---|
| Dodaios (formerly Personal Jarvis) | Voice-first local desktop assistant and multi-agent coding workspace | Apache-2.0 from release 5.8.0 onward. Earlier releases had different terms; use current official releases and notices. | https://github.com/Dodaios/Dodaios |
| Open Interpreter | Desktop and terminal agent; native sandboxing and agent protocols | Apache-2.0 | https://github.com/openinterpreter/openinterpreter |
| Interpreter Workstation | Windows desktop application, browser and computer-use workspace | Apache-2.0. Dependencies and downloaded runtimes retain their own licenses. | https://github.com/openinterpreter/interpreter-workstation |
| Cua Driver | Native desktop and browser automation for Windows, macOS and Linux | MIT for Cua Driver. Cua Spaces and optional perception components have separate terms; they are not included here. | https://github.com/trycua/cua |
| agent-browser | Browser automation CLI for AI agents | Apache-2.0 | https://github.com/vercel-labs/agent-browser |
| Cloudflare Agents SDK | Stateful Cloudflare Agent runtime and Durable Objects | MIT | https://github.com/cloudflare/agents |
| Vercel AI SDK | Model orchestration and tool schemas | Apache-2.0 | https://github.com/vercel/ai |
| Zod | Runtime schema validation | MIT | https://github.com/colinhacks/zod |

## Attribution and distribution

- No upstream project logo, trademark, bundled installer or source files are copied into the BREVIMO Windows Companion.
- BREVIMO does not claim that upstream maintainers endorse BREVIMO.
- When redistributing upstream source or binaries, include the exact licence and NOTICE files required by that project's release and its transitive dependency inventory.
- The BREVIMO Companion itself is BREVIMO code; its Python dependencies have their own package licences. Review the generated SBOM/dependency notices before distributing a packaged installer.
- Personal Jarvis was renamed to Dodaios upstream. BREVIMO uses the official, current Dodaios source rather than copying an outdated PersonalJarvis fork.
