# Open-source dependency notices

This runtime installs dependencies through npm. The following direct dependencies were selected after checking their public repository metadata and license files.

| Package | Repository | Selected version | License |
| --- | --- | --- | --- |
| \`agents\` | https://github.com/cloudflare/agents | 0.39.0 | MIT |
| \`@cloudflare/ai-chat\` | https://github.com/cloudflare/agents/tree/main/packages/ai-chat | 0.13.1 | MIT |
| \`ai\` | https://github.com/vercel/ai | 7.1.23 | Apache-2.0 |
| \`@ai-sdk/provider\` | https://github.com/vercel/ai | ^4.0.22 | Apache-2.0 |
| \`zod\` | https://github.com/colinhacks/zod | 4.6.7 | MIT |

Keep the upstream license files and notices when redistributing. The final installed dependency tree may contain additional transitive packages with their own license terms; review the generated lockfile and notices before publishing a binary or redistributing the bundled application.
