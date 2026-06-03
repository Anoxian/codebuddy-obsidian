const { ItemView, Notice, Plugin, PluginSettingTab, Setting } = require("obsidian");
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const VIEW_TYPE_CODEBUDDY = "codebuddy-obsidian-view";

const DEFAULT_SETTINGS = {
  cliPath: "codebuddy",
  port: 7890,
  autoStart: false,
  extraEnv: "",
};

function normalizePort(value) {
  const port = Number.parseInt(String(value), 10);
  if (Number.isFinite(port) && port > 0 && port < 65536) {
    return port;
  }
  return DEFAULT_SETTINGS.port;
}

function parseExtraEnv(text) {
  const env = {};
  for (const rawLine of String(text || "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const equalsIndex = line.indexOf("=");
    if (equalsIndex <= 0) {
      continue;
    }
    const key = line.slice(0, equalsIndex).trim();
    const value = line.slice(equalsIndex + 1).trim();
    if (key) {
      env[key] = value;
    }
  }
  return env;
}

function buildProcessEnv(extraEnvText) {
  const env = Object.assign({}, process.env, parseExtraEnv(extraEnvText));
  const home = os.homedir();
  const nvmRoot = path.join(home, ".nvm", "versions", "node");
  const nvmBinPaths = [];
  try {
    for (const version of fs.readdirSync(nvmRoot)) {
      const binPath = path.join(nvmRoot, version, "bin");
      if (fs.existsSync(binPath)) {
        nvmBinPaths.push(binPath);
      }
    }
  } catch (error) {
    // nvm is optional.
  }
  const fallbackPaths = [
    ...nvmBinPaths,
    path.join(home, ".local", "bin"),
    path.join(home, ".npm-global", "bin"),
    path.join(home, ".volta", "bin"),
    path.join(home, ".bun", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/usr/bin",
    "/bin",
    "/usr/sbin",
    "/sbin",
  ];
  const currentPath = env.PATH || env.Path || "";
  const mergedPath = [
    ...fallbackPaths,
    ...currentPath.split(path.delimiter).filter(Boolean),
  ];
  env.PATH = Array.from(new Set(mergedPath)).join(path.delimiter);
  return env;
}

async function wait(ms) {
  return new Promise(resolve => window.setTimeout(resolve, ms));
}

class CodeBuddyView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.statusEl = null;
    this.iframeEl = null;
  }

  getViewType() {
    return VIEW_TYPE_CODEBUDDY;
  }

  getDisplayText() {
    return "CodeBuddy";
  }

  getIcon() {
    return "bot";
  }

  async onOpen() {
    const container = this.containerEl.children[1];
    container.empty();
    container.addClass("codebuddy-view");

    this.statusEl = null;
    this.iframeEl = container.createEl("iframe", {
      cls: "codebuddy-frame",
      attr: {
        sandbox: "allow-same-origin allow-scripts allow-forms allow-popups allow-downloads allow-modals",
        allow: "clipboard-read; clipboard-write; fullscreen",
      },
    });

    this.refreshFrame();
    await this.plugin.ensureServerRunning();
    await this.refreshFrame();
  }

  async refreshFrame() {
    if (!this.iframeEl) {
      return;
    }
    const url = this.plugin.getServerUrl();
    this.setStatus(`Loading ${url}`);
    this.iframeEl.src = url;
    const healthy = await this.plugin.checkServerHealth();
    this.setStatus(healthy ? `Connected to ${url}` : `Waiting for ${url}`);
  }

  setStatus(text) {
    if (this.statusEl) {
      this.statusEl.setText(text);
    }
  }
}

class CodeBuddySettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl("h2", { text: "CodeBuddy" });

    new Setting(containerEl)
      .setName("CLI path")
      .setDesc("Command or absolute path used to start CodeBuddy.")
      .addText(text => text
        .setPlaceholder("codebuddy")
        .setValue(this.plugin.settings.cliPath)
        .onChange(async value => {
          this.plugin.settings.cliPath = value.trim() || DEFAULT_SETTINGS.cliPath;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Port")
      .setDesc("Local Web UI port.")
      .addText(text => text
        .setPlaceholder("7890")
        .setValue(String(this.plugin.settings.port))
        .onChange(async value => {
          this.plugin.settings.port = normalizePort(value);
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Auto start")
      .setDesc("Start CodeBuddy when Obsidian loads this plugin.")
      .addToggle(toggle => toggle
        .setValue(Boolean(this.plugin.settings.autoStart))
        .onChange(async value => {
          this.plugin.settings.autoStart = value;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl)
      .setName("Extra environment variables")
      .setDesc("One KEY=value pair per line. Examples: CODEBUDDY_API_KEY=..., CODEBUDDY_INTERNET_ENVIRONMENT=internal")
      .addTextArea(text => {
        text.inputEl.rows = 6;
        text.inputEl.addClass("codebuddy-env-input");
        text
          .setPlaceholder("CODEBUDDY_API_KEY=...\nCODEBUDDY_INTERNET_ENVIRONMENT=internal")
          .setValue(this.plugin.settings.extraEnv)
          .onChange(async value => {
            this.plugin.settings.extraEnv = value;
            await this.plugin.saveSettings();
          });
      });

    new Setting(containerEl)
      .setName("Restart server")
      .setDesc("Stop the plugin-started process and launch CodeBuddy again with current settings.")
      .addButton(button => button
        .setButtonText("Restart")
        .onClick(async () => {
          await this.plugin.restartServer();
          new Notice("CodeBuddy restarted");
        }));
  }
}

module.exports = class CodeBuddyPlugin extends Plugin {
  async onload() {
    await this.loadSettings();
    this.process = null;
    this.serverOwnedByPlugin = false;

    this.registerView(
      VIEW_TYPE_CODEBUDDY,
      leaf => new CodeBuddyView(leaf, this),
    );

    this.addRibbonIcon("bot", "Open CodeBuddy", () => {
      this.activateView();
    });

    this.addCommand({
      id: "open-codebuddy",
      name: "Open CodeBuddy",
      callback: () => this.activateView(),
    });

    this.addCommand({
      id: "start-codebuddy-server",
      name: "Start CodeBuddy server",
      callback: () => this.ensureServerRunning(),
    });

    this.addCommand({
      id: "stop-codebuddy-server",
      name: "Stop CodeBuddy server",
      callback: () => this.stopServer(),
    });

    this.addSettingTab(new CodeBuddySettingTab(this.app, this));

    if (this.settings.autoStart) {
      this.ensureServerRunning();
    }
  }

  async onunload() {
    this.app.workspace.detachLeavesOfType(VIEW_TYPE_CODEBUDDY);
    await this.stopServer();
  }

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.settings.port = normalizePort(this.settings.port);
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  getServerUrl() {
    return `http://127.0.0.1:${normalizePort(this.settings.port)}`;
  }

  getVaultPath() {
    const adapter = this.app.vault.adapter;
    if (adapter && typeof adapter.getBasePath === "function") {
      return adapter.getBasePath();
    }
    return undefined;
  }

  async activateView() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(VIEW_TYPE_CODEBUDDY)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW_TYPE_CODEBUDDY, active: true });
    }
    workspace.revealLeaf(leaf);
  }

  async checkServerHealth() {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 1200);
    try {
      const response = await fetch(this.getServerUrl(), {
        method: "GET",
        signal: controller.signal,
      });
      return response.ok || response.status < 500;
    } catch (error) {
      return false;
    } finally {
      window.clearTimeout(timeout);
    }
  }

  async ensureServerRunning() {
    if (this.process && !this.process.killed) {
      return;
    }

    if (await this.checkServerHealth()) {
      this.serverOwnedByPlugin = false;
      new Notice("CodeBuddy is already running");
      return;
    }

    const cliPath = this.settings.cliPath || DEFAULT_SETTINGS.cliPath;
    const port = String(normalizePort(this.settings.port));
    const cwd = this.getVaultPath();
    const env = buildProcessEnv(this.settings.extraEnv);

    try {
      this.process = spawn(cliPath, ["--serve", "--port", port], {
        cwd,
        env,
        shell: process.platform === "win32",
        stdio: "ignore",
      });
      this.serverOwnedByPlugin = true;
      this.process.on("error", error => {
        new Notice(`CodeBuddy failed to start: ${error.message}`);
        this.process = null;
      });
      this.process.on("exit", () => {
        this.process = null;
        this.serverOwnedByPlugin = false;
      });
      new Notice(`Starting CodeBuddy on port ${port}`);

      for (let attempt = 0; attempt < 20; attempt += 1) {
        if (await this.checkServerHealth()) {
          new Notice("CodeBuddy is ready");
          return;
        }
        await wait(500);
      }
      new Notice("CodeBuddy is starting, but the Web UI is not ready yet");
    } catch (error) {
      new Notice(`CodeBuddy failed to start: ${error.message}`);
    }
  }

  async stopServer() {
    if (!this.process || !this.serverOwnedByPlugin) {
      this.process = null;
      return;
    }
    try {
      this.process.kill();
    } catch (error) {
      new Notice(`CodeBuddy failed to stop: ${error.message}`);
    } finally {
      this.process = null;
      this.serverOwnedByPlugin = false;
    }
  }

  async restartServer() {
    await this.stopServer();
    await this.ensureServerRunning();
  }
};
