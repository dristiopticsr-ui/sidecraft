from __future__ import annotations

import json
import os
import platform
import queue
import shutil
import subprocess
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from tkinter import Tk, StringVar, filedialog, messagebox, ttk

import keyring

SERVICE_NAME = "BREVIMO-JARVIS-Windows-Companion"
RUNTIME = "https://brevimo-agent-runtime.dristiopticsr.workers.dev"
APPDATA = Path(os.environ.get("APPDATA", str(Path.home() / "AppData" / "Roaming")))
DATA_DIR = APPDATA / "BREVIMO" / "JARVIS"
SETTINGS_FILE = DATA_DIR / "settings.json"
SAFE_TEXT_EXTENSIONS = {".txt", ".md", ".csv", ".json", ".html", ".htm", ".css", ".js", ".ts", ".py", ".xml", ".yaml", ".yml", ".log"}
BLOCKED_PARTS = {".ssh", ".aws", ".azure", ".gnupg", ".config", "cookies", "login data", "web data", "wallet"}
BLOCKED_EXTENSIONS = {".env", ".pem", ".key", ".p12", ".pfx", ".kdbx", ".db", ".sqlite", ".sqlite3"}
SAFE_SHORTCUTS = {
    "ctrl+l": ("ctrl", "l"), "ctrl+t": ("ctrl", "t"), "ctrl+w": ("ctrl", "w"),
    "ctrl+f": ("ctrl", "f"), "ctrl+s": ("ctrl", "s"), "ctrl+a": ("ctrl", "a"),
    "ctrl+c": ("ctrl", "c"), "ctrl+z": ("ctrl", "z"),
    "ctrl+y": ("ctrl", "y"), "alt+tab": ("alt", "tab"), "win+e": ("win", "e"),
    "f5": ("f5",), "enter": ("enter",), "escape": ("esc",)
}
APP_COMMANDS = {
    "notepad": ["notepad.exe"],
    "calculator": ["calc.exe"],
    "file-explorer": ["explorer.exe"],
    "paint": ["mspaint.exe"]
}


def request_json(path: str, method: str = "GET", body: dict | None = None, token: str | None = None, timeout: int = 15) -> dict:
    data = None if body is None else json.dumps(body).encode("utf-8")
    headers = {"Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(RUNTIME + path, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read(1024 * 1024)
            return json.loads(raw.decode("utf-8")) if raw else {}
    except urllib.error.HTTPError as exc:
        detail = exc.read(4096).decode("utf-8", errors="replace")
        try:
            message = json.loads(detail).get("error", "Request failed.")
        except Exception:
            message = "Request failed (" + str(exc.code) + ")."
        raise RuntimeError(str(message)) from exc
    except urllib.error.URLError as exc:
        raise RuntimeError("Could not reach BREVIMO Agent Runtime. Check your internet connection.") from exc


class DesktopActions:
    def __init__(self, workspace: Path):
        self.workspace = workspace.resolve()
        self._playwright = None
        self._context = None
        self._page = None

    def _safe_path(self, relative: str) -> Path:
        candidate = (self.workspace / relative).resolve()
        try:
            candidate.relative_to(self.workspace)
        except ValueError as exc:
            raise ValueError("That path is outside the selected BREVIMO workspace.") from exc
        if any(part.lower() in BLOCKED_PARTS for part in candidate.parts):
            raise ValueError("This protected folder cannot be accessed.")
        if candidate.suffix.lower() in BLOCKED_EXTENSIONS or candidate.name.lower() in {".env", "credentials", "secrets.json"}:
            raise ValueError("This sensitive file type is blocked.")
        return candidate

    def _browser_page(self):
        if self._page and not self._page.is_closed():
            return self._page
        try:
            from playwright.sync_api import sync_playwright
        except Exception as exc:
            raise RuntimeError("Browser automation dependency is missing. Reinstall the BREVIMO Companion.") from exc
        if self._playwright is None:
            self._playwright = sync_playwright().start()
        profile = DATA_DIR / "EdgeProfile"
        profile.mkdir(parents=True, exist_ok=True)
        try:
            self._context = self._playwright.chromium.launch_persistent_context(
                user_data_dir=str(profile), channel="msedge", headless=False,
                args=["--disable-features=Translate"]
            )
        except Exception as exc:
            raise RuntimeError("Microsoft Edge could not be started. Install or update Edge, then retry.") from exc
        self._page = self._context.pages[0] if self._context.pages else self._context.new_page()
        return self._page

    def execute(self, name: str, data: dict) -> dict:
        if name == "desktop_check_pc":
            return {
                "ok": True, "computer": platform.node(), "system": platform.platform(),
                "workspace": str(self.workspace), "browser": "Microsoft Edge · BREVIMO-only profile"
            }

        if name == "desktop_open_app":
            app = str(data.get("app", ""))
            if app in APP_COMMANDS:
                import subprocess
                subprocess.Popen(APP_COMMANDS[app], close_fds=True)
            elif app in {"edge", "chrome", "vscode"}:
                candidates = {
                    "edge": ["msedge.exe", str(Path(os.environ.get("PROGRAMFILES(X86)", "C:/Program Files (x86)")) / "Microsoft/Edge/Application/msedge.exe"),
                             str(Path(os.environ.get("PROGRAMFILES", "C:/Program Files")) / "Microsoft/Edge/Application/msedge.exe")],
                    "chrome": ["chrome.exe", str(Path(os.environ.get("PROGRAMFILES", "C:/Program Files")) / "Google/Chrome/Application/chrome.exe")],
                    "vscode": ["Code.exe", str(Path(os.environ.get("LOCALAPPDATA", "")) / "Programs/Microsoft VS Code/Code.exe")]
                }[app]
                executable = next((shutil.which(candidate) or candidate for candidate in candidates
                                   if shutil.which(candidate) or Path(candidate).is_file()), None)
                if not executable:
                    raise RuntimeError("The " + app + " application was not found on this Windows PC.")
                subprocess.Popen([executable], close_fds=True)
            else:
                raise ValueError("That application is not on the allowed app list.")
            return {"ok": True, "opened": app}

        if name == "desktop_open_url":
            url = str(data.get("url", "")).strip()
            parsed = urllib.parse.urlparse(url)
            if parsed.scheme not in {"https", "http"} or not parsed.netloc or len(url) > 2048:
                raise ValueError("Only valid HTTP or HTTPS websites can be opened.")
            page = self._browser_page()
            page.goto(url, wait_until="domcontentloaded", timeout=25000)
            return {"ok": True, "url": page.url, "title": page.title()[:180]}

        if name == "desktop_browser_read_page":
            page = self._browser_page()
            return {"ok": True, "url": page.url, "title": page.title()[:180],
                    "text": page.locator("body").inner_text(timeout=8000)[:6000]}

        if name == "desktop_browser_click_text":
            page = self._browser_page()
            text = str(data.get("text", "")).strip()
            if not text or len(text) > 120:
                raise ValueError("Enter the visible text to click.")
            target = page.get_by_role("button", name=text, exact=True)
            if target.count() == 0:
                target = page.get_by_role("link", name=text, exact=True)
            if target.count() == 0:
                target = page.get_by_text(text, exact=True)
            if target.count() != 1:
                raise ValueError("The text did not identify exactly one visible browser control.")
            target.click(timeout=10000)
            return {"ok": True, "clicked": text, "url": page.url}

        if name == "desktop_browser_type":
            page = self._browser_page()
            target_name = str(data.get("target", "")).strip()
            value = str(data.get("text", ""))
            if not target_name or len(value) > 1200:
                raise ValueError("The browser field or text is invalid.")
            if any(word in target_name.lower() for word in ("password", "passcode", "otp", "one-time", "secret", "token", "recovery")):
                raise ValueError("BREVIMO does not type passwords, OTPs, tokens or recovery codes.")
            locator = page.get_by_label(target_name, exact=True)
            if locator.count() == 0:
                locator = page.get_by_placeholder(target_name, exact=True)
            if locator.count() != 1:
                raise ValueError("The field label or placeholder did not identify exactly one browser field.")
            locator.fill(value, timeout=10000)
            return {"ok": True, "field": target_name, "typedCharacters": len(value)}

        if name == "desktop_file_list":
            relative = str(data.get("directory", "")).strip()
            target = self._safe_path(relative) if relative else self.workspace
            if not target.exists() or not target.is_dir():
                raise ValueError("That workspace folder does not exist.")
            items = []
            for child in sorted(target.iterdir(), key=lambda item: (not item.is_dir(), item.name.lower()))[:100]:
                items.append({"name": child.name, "type": "folder" if child.is_dir() else "file"})
            return {"ok": True, "directory": str(target.relative_to(self.workspace)), "items": items}

        if name == "desktop_file_search":
            query = str(data.get("query", "")).strip().lower()
            if not query:
                raise ValueError("Enter a file name to search for.")
            found = []
            for root, dirs, files in os.walk(self.workspace):
                dirs[:] = [d for d in dirs if d.lower() not in BLOCKED_PARTS and not d.startswith(".")]
                for item in dirs + files:
                    if query in item.lower():
                        full = (Path(root) / item).resolve()
                        try:
                            relative = str(full.relative_to(self.workspace))
                        except ValueError:
                            continue
                        found.append(relative)
                        if len(found) >= 60:
                            break
                if len(found) >= 60:
                    break
            return {"ok": True, "matches": found, "count": len(found)}

        if name == "desktop_file_read":
            path = self._safe_path(str(data.get("path", "")))
            if not path.is_file() or path.suffix.lower() not in SAFE_TEXT_EXTENSIONS:
                raise ValueError("Only supported text files inside the selected workspace can be read.")
            if path.stat().st_size > 250000:
                raise ValueError("That file is larger than the 250 KB read limit.")
            return {"ok": True, "path": str(path.relative_to(self.workspace)),
                    "content": path.read_text(encoding="utf-8", errors="replace")[:20000]}

        if name == "desktop_file_write":
            path = self._safe_path(str(data.get("path", "")))
            content = str(data.get("content", ""))
            if path.suffix.lower() not in SAFE_TEXT_EXTENSIONS or len(content.encode("utf-8")) > 20000:
                raise ValueError("Only supported text files up to 20 KB can be written.")
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(content, encoding="utf-8")
            return {"ok": True, "path": str(path.relative_to(self.workspace)), "bytes": len(content.encode("utf-8"))}

        if name == "desktop_type_text":
            value = str(data.get("text", ""))
            if not value or len(value) > 2500:
                raise ValueError("Text must contain 1 to 2,500 characters.")
            import pyautogui
            import pyperclip
            try:
                previous_clipboard = pyperclip.paste()
            except Exception:
                previous_clipboard = None
            pyperclip.copy(value)
            time.sleep(0.12)
            pyautogui.hotkey("ctrl", "v", interval=0.08)
            time.sleep(0.18)
            if previous_clipboard is not None:
                try:
                    pyperclip.copy(previous_clipboard)
                except Exception:
                    pass
            return {"ok": True, "typedCharacters": len(value)}

        if name == "desktop_keyboard_shortcut":
            shortcut = str(data.get("shortcut", "")).lower()
            if shortcut not in SAFE_SHORTCUTS:
                raise ValueError("That keyboard shortcut is not allowed.")
            import pyautogui
            pyautogui.hotkey(*SAFE_SHORTCUTS[shortcut], interval=0.08)
            return {"ok": True, "shortcut": shortcut}

        if name == "desktop_mouse_click":
            import pyautogui
            x, y = int(data.get("x", -1)), int(data.get("y", -1))
            width, height = pyautogui.size()
            if x < 0 or y < 0 or x >= width or y >= height:
                raise ValueError("The click coordinate is outside the screen.")
            pyautogui.click(x=x, y=y)
            return {"ok": True, "clicked": {"x": x, "y": y}}

        raise ValueError("This desktop action is not supported by the installed Companion.")


class BREVIMOCompanion:
    def __init__(self, root: Tk):
        self.root = root
        self.root.title("BREVIMO JARVIS · Windows Companion")
        self.root.geometry("520x430")
        self.root.minsize(460, 390)
        self.root.protocol("WM_DELETE_WINDOW", self.close)
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        self.events: queue.Queue = queue.Queue()
        self.stop_event = threading.Event()
        self.worker: threading.Thread | None = None
        self.token = keyring.get_password(SERVICE_NAME, "device-token") or ""
        self.workspace = self._load_workspace()
        self.actions = DesktopActions(self.workspace)

        self.status = StringVar(value="Paired and starting…" if self.token else "Not paired")
        self.pairing_key = StringVar()
        self.workspace_label = StringVar(value=str(self.workspace))
        self._build_ui()
        if self.token:
            self._start_polling()
        self.root.after(250, self._drain_events)

    def _load_workspace(self) -> Path:
        default = Path.home() / "Documents" / "BREVIMO-JARVIS"
        try:
            settings = json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))
            chosen = Path(settings.get("workspace", str(default))).expanduser()
            if chosen.exists() and chosen.is_dir():
                return chosen.resolve()
        except Exception:
            pass
        default.mkdir(parents=True, exist_ok=True)
        return default.resolve()

    def _save_settings(self):
        SETTINGS_FILE.write_text(json.dumps({"workspace": str(self.workspace)}, indent=2), encoding="utf-8")

    def _build_ui(self):
        outer = ttk.Frame(self.root, padding=18)
        outer.pack(fill="both", expand=True)
        ttk.Label(outer, text="BREVIMO JARVIS", font=("Segoe UI", 18, "bold")).pack(anchor="w")
        ttk.Label(outer, text="Secure link between your BREVIMO account and this Windows PC.").pack(anchor="w", pady=(2, 14))
        status_frame = ttk.LabelFrame(outer, text="Connection", padding=10)
        status_frame.pack(fill="x")
        ttk.Label(status_frame, textvariable=self.status, wraplength=450).pack(anchor="w")
        ttk.Label(outer, text="Pairing key from BREVIMO → Agent → Plugins → Windows PC").pack(anchor="w", pady=(16, 4))
        pair_row = ttk.Frame(outer)
        pair_row.pack(fill="x")
        ttk.Entry(pair_row, textvariable=self.pairing_key).pack(side="left", fill="x", expand=True)
        ttk.Button(pair_row, text="Pair this PC", command=self.pair).pack(side="left", padx=(8, 0))
        ttk.Label(outer, text="Workspace folder").pack(anchor="w", pady=(16, 4))
        work_row = ttk.Frame(outer)
        work_row.pack(fill="x")
        ttk.Label(work_row, textvariable=self.workspace_label, wraplength=340).pack(side="left", fill="x", expand=True)
        ttk.Button(work_row, text="Choose…", command=self.choose_workspace).pack(side="right")
        ttk.Separator(outer).pack(fill="x", pady=16)
        ttk.Label(outer, text="The Agent can only access this workspace for file tasks. Browser automation uses a separate BREVIMO Edge profile. Sign into websites yourself; never share passwords or OTPs in chat.", wraplength=470).pack(anchor="w")
        ttk.Label(outer, text="Commands are sent over outbound HTTPS. No inbound Windows port is opened.", wraplength=470).pack(anchor="w", pady=(8, 0))
        footer = ttk.Frame(outer)
        footer.pack(fill="x", side="bottom", pady=(18, 0))
        ttk.Button(footer, text="Disconnect", command=self.disconnect).pack(side="left")
        ttk.Button(footer, text="Quit", command=self.close).pack(side="right")

    def choose_workspace(self):
        selected = filedialog.askdirectory(title="Choose the folder BREVIMO JARVIS may access", initialdir=str(self.workspace))
        if selected:
            self.workspace = Path(selected).resolve()
            self.workspace.mkdir(parents=True, exist_ok=True)
            self.actions.workspace = self.workspace
            self.workspace_label.set(str(self.workspace))
            self._save_settings()

    def pair(self):
        key = self.pairing_key.get().strip()
        if not key or len(key) > 100:
            messagebox.showerror("Pairing key required", "Generate a fresh key on the BREVIMO website and paste it here.")
            return
        try:
            result = request_json("/desktop/pair/claim", "POST", {"pairingKey": key, "deviceName": platform.node()})
            token = str(result.get("deviceToken", ""))
            if not token:
                raise RuntimeError("The server did not return a device credential.")
            keyring.set_password(SERVICE_NAME, "device-token", token)
            self.token = token
            self.pairing_key.set("")
            self.status.set("Connected to BREVIMO. Waiting for approved PC tasks…")
            self._start_polling()
            messagebox.showinfo("BREVIMO JARVIS paired", "This Windows PC is now paired. Return to BREVIMO and ask Jarvis to check your PC.")
        except Exception as exc:
            messagebox.showerror("Pairing failed", str(exc))

    def _start_polling(self):
        if self.worker and self.worker.is_alive():
            return
        self.stop_event.clear()
        self.worker = threading.Thread(target=self._poll_loop, daemon=True)
        self.worker.start()

    def _poll_loop(self):
        self.events.put(("status", "Online · securely polling for approved tasks"))
        while not self.stop_event.is_set() and self.token:
            try:
                data = request_json("/desktop/commands/poll", token=self.token, timeout=22)
                command = data.get("command")
                if command:
                    command_id = str(command.get("id", ""))
                    name = str(command.get("name", ""))
                    payload = command.get("input") if isinstance(command.get("input"), dict) else {}
                    self.events.put(("status", "Working · " + name))
                    try:
                        result = self.actions.execute(name, payload)
                        request_json("/desktop/commands/" + command_id + "/result", "POST",
                                     {"success": True, "result": result}, token=self.token)
                        self.events.put(("status", "Completed · " + name))
                    except Exception as exc:
                        try:
                            request_json("/desktop/commands/" + command_id + "/result", "POST",
                                         {"success": False, "result": {"error": str(exc)[:400]}}, token=self.token)
                        except Exception:
                            pass
                        self.events.put(("status", "Action failed · " + str(exc)[:180]))
                else:
                    self.events.put(("status", "Online · waiting for an approved task"))
                    self.stop_event.wait(0.2)
            except Exception as exc:
                message = str(exc)
                if "not paired" in message.lower() or "disconnected" in message.lower():
                    self.events.put(("status", "Disconnected · pair this PC again"))
                    break
                self.events.put(("status", "Connection issue · retrying"))
                self.stop_event.wait(3)
        self.events.put(("status", "Stopped"))

    def _drain_events(self):
        try:
            while True:
                kind, value = self.events.get_nowait()
                if kind == "status":
                    self.status.set(value)
        except queue.Empty:
            pass
        if self.root.winfo_exists():
            self.root.after(250, self._drain_events)

    def disconnect(self):
        self.stop_event.set()
        self.token = ""
        try:
            keyring.delete_password(SERVICE_NAME, "device-token")
        except Exception:
            pass
        self.status.set("Disconnected. Generate a new pairing key in BREVIMO to reconnect.")

    def close(self):
        self.stop_event.set()
        try:
            if self._playwright:
                self._playwright.stop()
        except Exception:
            pass
        self.root.destroy()


def main():
    root = Tk()
    try:
        ttk.Style().theme_use("vista")
    except Exception:
        pass
    BREVIMOCompanion(root)
    root.mainloop()


if __name__ == "__main__":
    main()
