# Changelog

## 0.5.2

- Preview staged changes alongside the working copy, HEAD and local branches. Store identical versions only once.
- Capture Git status before writing the preview so it won't count itself as an untracked file.
- Add `--no-git` to omit Git data and `--print-path` to print the preview path without launching a browser.
- Keep the selected Git version when opening a section link in another tab. Recognize links back to the current Markdown file and handle Unicode, underscores and duplicate headings.
- Fix blank previews for some HTML examples and missing first headings in UTF-8 files with a byte order mark.
- Apply the selected theme to Markdown and highlighted code, show the active mode, and use a light theme for printing.
- Add a collapsible header, wrap long paths on narrow screens, and provide a copy button for each code block.
- Test local Markdown links, images and downloads from separate output directories. Check Bash syntax for the CLI and installer independently.

## 0.5.1

- Add a curl installer at the top of the README, available as a release download.
- Install to `~/.local/bin` or a custom directory, with optional version selection.
- Verify SHA-256 and executable version before atomically replacing an installation.
- Test successful installs, upgrades, and failed downloads/checksums on Linux and macOS; verify the public curl install after release publication.

## 0.5

- Resolve local links and images relative to the Markdown source, including CSV downloads and raw HTML images.
- Show Git branch, staged/unstaged changes, and untracked-file status.
- Select the working copy, HEAD, or another local branch without checking out files.
- Return to the top when switching views, clearing stale section anchors.
- Preserve section links, selected-version copying, themes, and the offline fallback.
- Add `--version`, automated smoke/browser checks, and GitHub release downloads with SHA-256 checksums.
