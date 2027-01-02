# BREVIMO JARVIS · Windows Companion

The Windows Companion links a signed-in BREVIMO Agent to the Windows PC you own. It is a separate desktop process because a website cannot safely or directly control Windows applications and files.

## Current capabilities

- Pair one Windows PC to the signed-in BREVIMO account with a 5-minute, single-use pairing key.
- Outbound HTTPS polling only. The Companion does not open an inbound port or expose an HTTP server on your PC.
- Open a limited allowlist of common Windows apps.
- Control a dedicated Microsoft Edge profile created for BREVIMO browser tasks. Your normal browser profile and its cookies are not read.
- Read visible page text, click visible links/buttons and fill non-secret fields.
- Browse, search, read and write text files only inside a folder you explicitly select in the Companion.
- Paste non-secret Unicode text into the active Windows app after exact approval.
- Send a small allowlist of keyboard shortcuts and click coordinates after the exact task is approved in BREVIMO.
- Store the device token in Windows Credential Manager through Python Keyring. The token is not stored in browser localStorage or in this repository.

## Install from source

Requirements: Windows 10/11 x64, Python 3.11 or newer, current Microsoft Edge, and an internet connection.

1. Open this folder in PowerShell.
2. Run:

   `Set-ExecutionPolicy -Scope Process Bypass`

   `./build.ps1`

3. Start `dist/BREVIMO-JARVIS.exe`.
4. In BREVIMO, sign in, open Agent → Plugins → Windows PC and generate a pairing key.
5. Paste the key into the Companion and click **Pair this PC**.
6. Choose the only folder the Agent is allowed to read or write.

The Python packages and the PyInstaller bundle are downloaded from their normal package indexes during build. The official BREVIMO GitHub Actions workflow can also build a Windows artifact from this folder.

## Voice

Use the microphone control in the BREVIMO Agent webpage (Chrome or Edge speech recognition). Pick Marathi, Hindi or English, speak the task, and it is sent to the Persistent Cloud Agent. The Agent can optionally speak replies using the browser speech engine. This is tap-to-talk, not an always-listening wake-word service.

Enable **Auto-run safe actions** only when you want low-risk checks, app launches, browser navigation and workspace reads/searches to run without a separate approval click. Typing, clicking, file changes, keyboard shortcuts and destructive actions always require a separate approval.

## Open-source desktop engines

BREVIMO lists optional official desktop apps, not repackaged binaries:

- **Dodaios** (formerly Personal Jarvis): https://github.com/Dodaios/Dodaios — Apache-2.0 from v5.8.0 onward.
- **Open Interpreter**: https://github.com/openinterpreter/openinterpreter — Apache-2.0.
- **Interpreter Workstation**: https://github.com/openinterpreter/interpreter-workstation — Apache-2.0.
- **Cua Driver**: https://github.com/trycua/cua — MIT for Cua Driver; do not confuse this with the separately licensed Cua Spaces products.
- **agent-browser**: https://github.com/vercel-labs/agent-browser — Apache-2.0.

These upstream apps are optional companion engines. BREVIMO does not bundle or rename their executables. Follow each upstream project's own install instructions and preserve its licence notices.

## Security and scope

The Companion intentionally does not expose arbitrary PowerShell, terminal or shell execution, administrator elevation, registry editing, hidden browser-profile access, credential vault access, password/OTP typing, or whole-disk file scanning. Destructive or write-capable tasks use the BREVIMO one-action approval workflow. Disconnect the device in BREVIMO Agent → Plugins to revoke it.

This first release uses a dedicated Edge profile. Sign into websites yourself in that profile. Never paste passwords, OTPs, API keys, private keys or recovery codes into BREVIMO chat.


## Voice and safety behavior

The BREVIMO Agent page supports explicit tap-to-talk input in Marathi, Hindi and English and can speak Agent replies using the browser's speech engine. It is not an always-listening wake-word application. Keep the browser open while using web-based voice control.

The Agent can paste normal non-secret text into the active Windows app after the exact action is approved; the Companion temporarily uses the clipboard and attempts to restore its previous contents. The Agent is explicitly blocked from entering passwords, one-time codes, API tokens and recovery secrets. File edits, native text entry, keyboard shortcuts, mouse clicks and browser control continue to require approval even when safe auto-run is switched on.
