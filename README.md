# CodeBuddy for Obsidian

Open the CodeBuddy CLI Web UI inside an Obsidian sidebar.

This is a tiny desktop-only Obsidian plugin inspired by the release-style installation flow of [Claudian](https://github.com/YishenTu/claudian): create one plugin folder, drop in `main.js`, `manifest.json`, and `styles.css`, then enable it in Obsidian.

It does not reimplement the CodeBuddy agent. Instead, your vault becomes the working directory and the plugin launches:

```bash
codebuddy --serve --port 7890
```

Then it embeds the local Web UI at:

```text
http://127.0.0.1:7890
```

## Features

- Opens CodeBuddy in an Obsidian sidebar.
- Starts the local CodeBuddy Web UI from Obsidian.
- Uses the current vault as CodeBuddy's working directory.
- Supports custom CLI path, port, auto-start, and environment variables.
- Keeps the visible Obsidian shell minimal, so the sidebar is focused on the CodeBuddy UI.

## Requirements

- Obsidian 1.7.2 or newer.
- Desktop only: macOS, Linux, or Windows.
- CodeBuddy CLI installed and authenticated.

Install CodeBuddy CLI from the official documentation:

- https://www.codebuddy.cn/cli/
- https://www.codebuddy.cn/docs/cli/installation

## Installation

### From GitHub Release

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release.
2. Create a folder called `codebuddy-obsidian` in your vault's plugin folder:

```text
/path/to/vault/.obsidian/plugins/codebuddy-obsidian/
```

3. Copy the downloaded files into the `codebuddy-obsidian` folder.
4. Enable the plugin in Obsidian:

```text
Settings -> Community plugins -> Enable "CodeBuddy"
```

### From Source

Clone this repository into your vault's plugin folder:

```bash
cd /path/to/vault/.obsidian/plugins
git clone https://github.com/YOUR_NAME/codebuddy-obsidian.git
```

Then enable "CodeBuddy" in Obsidian.

## Settings

Open Obsidian settings and find the CodeBuddy plugin tab.

- **CLI path**: command or absolute path used to start CodeBuddy. Default: `codebuddy`.
- **Port**: local Web UI port. Default: `7890`.
- **Auto start**: start CodeBuddy when Obsidian loads the plugin.
- **Extra environment variables**: one `KEY=value` pair per line.

Examples:

```text
CODEBUDDY_API_KEY=your-api-key
CODEBUDDY_INTERNET_ENVIRONMENT=internal
```

If Obsidian cannot find `codebuddy` but your terminal can, set **CLI path** to the absolute executable path. This often happens when CodeBuddy is installed through `nvm`, because desktop apps do not always inherit your shell environment.

Example:

```text
/Users/you/.nvm/versions/node/v24.15.0/bin/codebuddy
```

## Troubleshooting

### `spawn codebuddy ENOENT`

Obsidian cannot find the `codebuddy` executable. Set the plugin's **CLI path** to the absolute path of your CodeBuddy CLI.

Useful checks:

```bash
which codebuddy
codebuddy --version
```

### Sidebar is blank

Check whether the Web UI is running:

```text
http://127.0.0.1:7890
```

If another process already uses port `7890`, change the plugin port setting.

### CodeBuddy starts but cannot access expected files

The plugin starts CodeBuddy with the current Obsidian vault as its working directory. Confirm you opened the intended vault before starting the plugin.

## Privacy and Data Use

This plugin does not provide its own AI model and does not send telemetry. It starts your local CodeBuddy CLI and displays its local Web UI. Data handling, authentication, model requests, logs, and agent behavior are owned by CodeBuddy CLI and your CodeBuddy configuration.

Local plugin settings are saved by Obsidian in `data.json`. This file is ignored by Git because it may contain local paths or environment variables.

## Relationship to CodeBuddy

This is an independent wrapper plugin for using CodeBuddy CLI inside Obsidian. It is not an official Tencent Cloud CodeBuddy product.

## License

MIT
