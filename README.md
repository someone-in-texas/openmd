# openmd

`openmd` is a small Bash CLI that turns a Markdown file into a polished local HTML preview.

It keeps the input file untouched, writes a temporary `.html` file, and opens it in your browser unless you tell it not to.

## Install

On macOS or Linux with Bash, Python 3, and curl:

```bash
curl --proto '=https' --tlsv1.2 -fsSL https://github.com/someone-in-texas/openmd/releases/latest/download/install.sh | bash
```

Installs the release to `~/.local/bin` without sudo and verifies the executable’s SHA-256 checksum before replacing an existing installation. Add the directory to your shell’s PATH if needed:

```bash
export PATH="$HOME/.local/bin:$PATH"
openmd --version
openmd notes.md
```

To choose a directory or pin a version, pass environment variables to **bash**:

```bash
curl --proto '=https' --tlsv1.2 -fsSL https://github.com/someone-in-texas/openmd/releases/download/v0.5.2/install.sh | OPENMD_INSTALL_DIR="$HOME/bin" OPENMD_VERSION=0.5.2 bash
```

You can also download `install.sh` from [GitHub Releases](https://github.com/someone-in-texas/openmd/releases), inspect it, and run `bash install.sh`. Rerun the installer to upgrade; remove the installed `openmd` file to uninstall. The installer does not modify your shell configuration. Manual executable and archive downloads are available below.

## Features

- GitHub-flavored Markdown rendering
- Syntax highlighting and a **Copy** button for each code block
- Light, dark, and system themes with the active choice highlighted
- A collapsible sticky header with the source path and generation time
- Local links and images resolved from the Markdown file’s directory, including raw HTML `<img src>` and `srcset`
- Git status and a selector for the working copy, staged changes, HEAD, and local branches
- Section links that support Unicode headings and keep the selected Git version
- Quick actions to save as PDF, copy the Markdown, or copy the file path
- Script-friendly options for printing the preview path and skipping Git or the browser

## Requirements

- `bash`
- `python3`
- `git` (optional, enables version selection for tracked files)
- A browser launcher such as `open`, `xdg-open`, or `start` if you want automatic opening
- Network access in the browser for the CDN-hosted CSS and JavaScript assets

## Usage

```bash
./openmd [options] <markdown-file>
```

### Options

| Option | Effect |
| --- | --- |
| `--title TEXT` | Set a custom HTML `<title>`. |
| `--no-open` | Generate the preview without launching a browser. |
| `--print-path` | Print only the generated HTML path and skip launching a browser. |
| `--no-git` | Skip Git commands and include only the Markdown on disk. |
| `--version` | Print the installed version. |
| `-h`, `--help` | Print usage information. |

### Environment

- `OPENMD_NO_OPEN=1`: skip opening the generated preview
- `OPENMD_OUTPUT_DIR=/path/to/dir`: choose where the temporary HTML file is written

## Examples

Preview a file and open it in your browser:

```bash
./openmd notes/today.md
```

Generate a preview without launching a browser:

```bash
./openmd --no-open docs/spec.md
```

Set a custom page title:

```bash
./openmd --title "Release Notes Preview" CHANGELOG.md
```

Write the generated preview into a specific directory.

```bash
mkdir -p "$PWD/tmp"
OPENMD_OUTPUT_DIR="$PWD/tmp" ./openmd README.md
```

Capture the preview path in a script and omit Git snapshots.

```bash
preview=$(./openmd --print-path --no-git README.md)
test -s "$preview" && printf 'Preview saved at %s\n' "$preview"
```

Use the environment variable to suppress the browser in CI.

```bash
OPENMD_NO_OPEN=1 ./openmd README.md
```

## Output

`openmd` prints the path to the generated HTML file:

```text
openmd: wrote /tmp/openmd.ABC123.html
```

Open the generated `.html` file in your browser. Choose **Collapse** to hide the path, controls and Git details while reading. **Expand** brings them back. The **Copy** button beside a code block copies its text. **Save PDF** uses the browser's print dialog with a light theme and the controls hidden.

The HTML contains the source path and Markdown, including any captured Git versions. Use `--no-git` to leave out Git status and other versions. Keep the source directory available for local links and images.

## Local links and images

Relative paths start in the directory containing the input Markdown, even when the preview is written elsewhere. In `docs/report.md`, the following links point to a neighboring document, a data file one directory up, and two local images.

```markdown
[Read the appendix](appendix.md)
[Download the data](../data/results.csv)
![Chart](images/chart.png)
<img src="images/chart%20%231.png" alt="Chart 1">
```

Spaces and Unicode in the source directory work as usual. In link destinations, encode a space as `%20`, a literal `#` as `%23`, and a literal `%` as `%25`. You can also put a path with spaces inside angle brackets, as in `[Notes](<meeting notes.md>)`.

Both `[Results](#results)` and `[Results](./report.md#results)` stay in the preview of `docs/report.md`. A link to `../data/report.md#results` still targets the other file. Absolute URLs keep their usual meaning.

The browser opens or downloads other files according to their type. A linked Markdown file opens as source. Run `openmd docs/appendix.md` for its own rendered preview.

## Git versions

For a Git-tracked input file, the header shows:

- The current branch, or the commit when HEAD is detached.
- Repository status, distinguishing staged changes, unstaged changes, and untracked files.
- Status for the input file itself.
- A **View** selector, defaulting to **Working copy** (the file on disk, including uncommitted edits).

Choose **Staged changes** to review the file Git would commit, even if you've edited it again since `git add`. This option appears when the file has a staged change with readable content. Choose **Last committed version (HEAD)** for the current commit or **Branch: &lt;name&gt;** for a local branch's tip.

**Copy Markdown** copies the selected version. Switching **View** returns to the top of the page and clears the previous section anchor. Opening a section link in another tab of the same preview keeps the selected version.

All Git operations are read-only. Branches missing the same file path appear as unavailable. The preview does not follow renames or fetch remote branches. Links and images in every version use the current source directory, so an attachment that exists only on another branch will be unavailable.

`openmd` captures versions and status when it runs and stores identical Markdown only once. Run it again to refresh them. Files outside Git, untracked files, and systems without Git still get the normal preview. A newly staged file in a repository with no commits has working and staged views.

## Notes

- The generated preview reflects the file contents at generation time. Reloading the page does not re-read the source file.
- The preview uses CDN assets for Marked, highlight.js, and GitHub Markdown CSS. If those are unavailable, Markdown rendering falls back to a plain escaped `<pre>` block.
- `.html` files are ignored by this repository's `.gitignore`.

## Downloads and releases

Download the executable or archive from [GitHub Releases](https://github.com/someone-in-texas/openmd/releases). The executable works on macOS and Linux with the requirements above; after downloading, run `chmod +x openmd` and `./openmd --version`. Each release includes `SHA256SUMS` for verifying downloads (`shasum -a 256 -c SHA256SUMS` on macOS, or `sha256sum -c SHA256SUMS` on Linux, with all assets downloaded).

See [RELEASE.md](RELEASE.md) for the tested release process and [CHANGELOG.md](CHANGELOG.md) for changes.
