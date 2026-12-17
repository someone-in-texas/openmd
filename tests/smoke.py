import atexit, base64, json, os, pathlib, re, shutil, subprocess, sys, tempfile
cli = str(pathlib.Path(os.environ.get('OPENMD_CLI', pathlib.Path(__file__).resolve().parents[1] / 'openmd')).resolve())
root = pathlib.Path(tempfile.mkdtemp(prefix='openmd-check-'))
if '--keep-fixture' not in sys.argv:
    atexit.register(shutil.rmtree, root)
repo = root / 'repo space # ü'
repo.mkdir()
out = root / 'output # ü'
out.mkdir()

def run(*args, cwd=repo, env=None, ok=True):
    result = subprocess.run(args, cwd=cwd, env=env, text=True, capture_output=True)
    assert (result.returncode == 0) == ok, (args, result.stdout, result.stderr)
    return result.stdout.strip()

def git(*args):
    return run('git', *args)

def generate(path, *args, env=None):
    output = run(cli, *args, str(path), env=env or {**os.environ, 'OPENMD_OUTPUT_DIR': str(out), 'OPENMD_NO_OPEN': '1'})
    if '--print-path' not in args:
        assert output.startswith('openmd: wrote '), output
        output = output[len('openmd: wrote '):]
    preview = pathlib.Path(output)
    directory = pathlib.Path(env['OPENMD_OUTPUT_DIR']) if env else out
    assert preview.suffix == '.html' and preview.parent == directory
    html = preview.read_text()
    match = re.search(r'git: (.*),\n', html)
    return preview, json.loads(match[1]), html

def snapshots(html):
    return json.loads(re.search(r'snapshots: (.*),\n', html)[1])

git('init', '-b', 'main')
git('config', 'user.email', 'test@example.invalid')
git('config', 'user.name', 'Test')
(repo/'docs').mkdir()
(repo/'data').mkdir()
(repo/'docs/images').mkdir()
image = repo/'docs/images/chart # ü.svg'
image.write_text('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="red"/></svg>')
pixel = repo/'data/1x1+pixel & icon.png'
pixel.write_bytes(base64.b64decode(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='))
(repo/'data/results final.csv').write_text('name,value\na,42\n')
other = repo/'docs/more # ü (100%).md'
other.write_text('# Linked document\n\n## Results\n')
same_name = repo/'data/report [1].md'
same_name.write_text('# Another report\n')
md = repo/'docs/report [1].md'
links = '''
[CSV](../data/results%20final.csv)
[Nearby](<./more %23 ü (100%25).md>)
[Other report](../data/report%20%5B1%5D.md#results)
[Here](./report%20%5B1%5D.md#results)
<a href="report [1].md#results">Raw self</a>
[Section](#results)
[Malformed](#bad%ZZ)
[External](https://example.com/test)
![Markdown image](images/chart%20%23%20%C3%BC.svg)
![With title](<images/chart %23 ü.svg> "Local chart")
<img alt="HTML image" src="images/chart%20%23%20%C3%BC.svg">
<img alt="Srcset image" srcset="images/chart%20%23%20%C3%BC.svg 1x">
![PNG reference][pixel]

[pixel]: <../data/1x1+pixel & icon.png>

```js
const answer = 42;
```

## Results
Literal __FILE_JSON__ and </script> remain text.

An HTML example with `<!--` followed by `<script>`.
'''
md.write_text('\ufeff# Committed\n'+links)
git('add', '.')
git('commit', '-m', 'initial')
git('checkout', '-b', 'feature/docs')
md.write_text('# Branch version\n'+links)
git('commit', '-am', 'branch')
git('checkout', '-b', 'missing')
git('rm', str(md))
git('commit', '-m', 'remove')
git('checkout', 'main')
git('branch', 'duplicate')
md.write_text('\ufeff# Staged\n'+links)
git('add', str(md))
md.write_text('\ufeff# Working copy\n'+links)
(repo/'untracked.txt').write_text('untracked')
before = git('status', '--porcelain=v1')
preview, data, html = generate(md)
assert before == git('status', '--porcelain=v1')
assert data['branch'] == 'main'
assert data['repositoryStatus'] == 'staged changes, unstaged changes, untracked files', data
assert data['fileStatus'] == 'staged changes, unstaged changes'
versions = {v['label']:v['snapshot'] for v in data['versions']}
texts = snapshots(html)
assert len(texts) == 4 and len(set(texts)) == 4
assert texts[versions['Working copy']] == '# Working copy\n' + links
assert texts[versions['Staged changes']] == '# Staged\n' + links
assert texts[versions['Last committed version (HEAD)']] == '# Committed\n' + links
assert texts[versions['Branch: feature/docs']] == '# Branch version\n' + links
assert versions['Branch: main'] == versions['Branch: duplicate'] == versions['Last committed version (HEAD)']
assert versions['Branch: missing'] is None
assert html.count('# Working copy') == html.count('# Committed') == 1
assert '<!--' not in html
assert 'repo%20space%20%23%20%C3%BC/docs/' in html
plain, plain_git, plain_html = generate(md, '--no-git', '--print-path')
assert plain_git is None and snapshots(plain_html) == [texts[0]]
assert '# Staged' not in plain_html and 'feature/docs' not in plain_html
# Detached HEAD, clean status, linked worktree, untracked, and non-repository input.
git('checkout', '--detach', 'HEAD')
_, detached, _ = generate(md)
assert detached['branch'].startswith('Detached HEAD at ')
git('reset', '--hard', 'HEAD')
(repo/'untracked.txt').unlink()
_, clean, clean_html = generate(md)
assert clean['repositoryStatus'] == clean['fileStatus'] == 'clean'
assert all(v['label'] != 'Staged changes' for v in clean['versions'])
assert len(snapshots(clean_html)) == 2
# An output file inside the repository must not mark its own preview dirty.
local, inside, _ = generate(md, '--print-path', env={**os.environ, 'OPENMD_OUTPUT_DIR': str(repo)})
assert inside['repositoryStatus'] == 'clean'
local.unlink()
worktree = root/'linked worktree'
git('worktree', 'add', str(worktree), 'feature/docs')
_, wt, _ = generate(worktree/'docs/report [1].md')
assert wt['branch'] == 'feature/docs'
(repo/'new.md').write_text('# New')
assert generate(repo/'new.md')[1] is None
outside = root/'outside.md'
outside.write_text(
    '[Contents](#content) [Status](#git-status) [Accent](#café) [Japan](#東京) '
    '[Underscore](#foo_bar) [Repeat](#build-1) [Numbered](#build-1-1)\n\n'
    + 'Paragraph above headings.\n\n' * 25
    + '## Content\n## Git Status\n## Café\n## 東京\n## foo_bar\n'
    + '## Build\n## Build\n## Build-1\n'
    + 'Paragraph below headings.\n\n' * 25)
headings, outside_git, _ = generate(outside)
assert outside_git is None
# Staged addition before first commit.
unborn = root/'unborn'
unborn.mkdir()
run('git', 'init', '-b', 'new', cwd=unborn)
(unborn/'new.md').write_text('# New')
run('git', 'add', 'new.md', cwd=unborn)
_, fresh, _ = generate(unborn/'new.md')
assert fresh['branch'] == 'new (no commits yet)'
assert [v['label'] for v in fresh['versions']] == ['Working copy', 'Staged changes']
assert all(v['snapshot'] == 0 for v in fresh['versions'])
# No launcher may run for any suppression mechanism.
bin_dir = root/'bin'
bin_dir.mkdir()
marker = root/'launcher-called'
for launcher in ('open', 'xdg-open', 'start'):
    path = bin_dir/launcher
    path.write_text('#!/bin/sh\ntouch "'+str(marker)+'"\n')
    path.chmod(0o755)
env = {**os.environ, 'PATH': str(bin_dir)+os.pathsep+os.environ['PATH'], 'OPENMD_OUTPUT_DIR':str(out)}
env.pop('OPENMD_NO_OPEN', None)
generate(outside, '--no-open', '--title', 'Custom title', env=env)
generate(outside, env={**env, 'OPENMD_NO_OPEN':'1'})
git_stub = bin_dir/'git'
git_stub.write_text('#!/bin/sh\ntouch "' + str(marker) + '"\nexit 1\n')
git_stub.chmod(0o755)
generate(md, '--print-path', '--no-git', env=env)
assert not marker.exists()
help_text = run(cli, '--help')
assert all(option in help_text for option in ('Git working-copy', '--print-path', '--no-git'))
for args in ([], ['--bad'], ['--title'], ['missing.md'], [str(md), str(md)]):
    run(cli, *args, ok=False)
run(cli, '--no-open', str(md), env={**env, 'OPENMD_OUTPUT_DIR':str(root/'missing')}, ok=False)
# Git absent from PATH is supported (supply only existing runtime tools).
minimal = root/'minimal-bin'
minimal.mkdir()
for command in ('bash', 'python3', 'basename', 'date'):
    (minimal/command).symlink_to(shutil.which(command))
_, no_git, _ = generate(md, env={**env, 'PATH':str(minimal), 'OPENMD_NO_OPEN':'1'})
assert no_git is None
(root/'manifest.json').write_text(json.dumps({
    'preview': str(preview), 'plain': str(plain), 'root': str(root), 'source': str(md),
    'csv': str(repo/'data/results final.csv'), 'image': str(image), 'pixel': str(pixel),
    'other': str(other), 'sameName': str(same_name), 'headings': str(headings),
}))
print('PASS: CLI, Git snapshots and staging, detached HEAD, unborn branch, linked worktree, no Git, no browser launch, path output, invalid arguments')
print(root/'manifest.json')
