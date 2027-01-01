"""Sync a tested Git tree to one Douyin sandbox without executing PR code."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOTS = set("""src opencard shared config feed types patches scripts server closed-domain-server
babel.config.js eslint.config.mjs package.json pnpm-lock.yaml pnpm-workspace.yaml
postcss.config.mjs project.config.json project.tt.json tsconfig.json turbo.json""".split())
MARKER = 'github-preview.json'


def managed(name):
    path = Path(name)
    if path.is_absolute() or '..' in path.parts or not path.parts:
        raise ValueError('Unsafe path')
    return path.parts[0] in ROOTS


def snapshot(revision):
    # Read blobs directly. No PR checkout, Git filters, install hooks or build scripts.
    tree = subprocess.check_output(['git', 'ls-tree', '-rz', revision, '--', *sorted(ROOTS)])
    files = {}
    for item in tree.split(b'\0')[:-1]:
        meta, raw_name = item.split(b'\t', 1)
        mode, kind, oid = meta.decode().split()
        name = raw_name.decode()
        if not managed(name) or kind != 'blob' or mode not in ('100644', '100755'):
            raise ValueError('Only regular project files can be synchronized')
        if any(p in ('.git', '.dycard', 'node_modules') or p.startswith('.env')
               for p in Path(name).parts):
            raise ValueError('Private or generated files are not allowed')
        files[name] = subprocess.check_output(['git', 'cat-file', 'blob', oid])
    if not {'package.json', 'opencard/package.json', 'feed/feed-card.json'} <= files.keys():
        raise ValueError('Incomplete project')
    return files


def fingerprint(files):
    hashes = {key: hashlib.sha256(value).hexdigest() for key, value in files.items()}
    return hashlib.sha256(json.dumps(hashes, sort_keys=True).encode()).hexdigest()


def stage(root, base, target, revision):
    # Only operate inside the fresh CLI pull. Protect manual edits between runs.
    if any(p.is_symlink() for p in root.rglob('*')):
        raise ValueError('Unexpected symbolic link')
    current = {str(p.relative_to(root)): p.read_bytes() for p in root.rglob('*')
               if p.is_file() and managed(str(p.relative_to(root)))}
    if current == target:
        return False
    marker = root / MARKER
    if current != base and (not marker.exists() or
                            json.loads(marker.read_text())['digest'] != fingerprint(current)):
        raise ValueError('Sandbox changed outside CI. Reconcile the changes before retrying.')
    changed = {name for name in current.keys() | target.keys() if current.get(name) != target.get(name)}
    for name in current.keys() - target.keys():
        (root / name).unlink()
    for name in changed & target.keys():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_bytes(target[name])
    marker.write_text(json.dumps(dict(revision=revision, digest=fingerprint(target))) + '\n')
    return any(Path(name).name in ('package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml')
               or name.startswith('patches/') for name in changed)


def cli(root, *args):
    # CLI JSON can include login links, ids, and QR content. Never print raw output.
    result = subprocess.run(['interest-card-cli', *args, '--json'], cwd=root,
                            capture_output=True, timeout=480)
    if not result.stdout:
        raise RuntimeError(f'{args[0]} returned no JSON')
    reply = json.loads(result.stdout)
    if not reply.get('ok') or result.returncode:
        code = reply.get('error', {}).get('code', '')
        if not re.fullmatch('[A-Z_0-9]+', code):
            code = 'UNKNOWN'
        print(f'{args[0]} failed ({code})', flush=True)
        if args[0] == 'verify' and code == 'CARD_VERIFY_FAILED':
            # Only include diagnostics inside the password-protected archive.
            details = reply['error'].get('details', {})
            log = str(details.get('stderr', '')) + '\n' + str(details.get('stdout', ''))
            (root / '.dycard').mkdir(parents=True, exist_ok=True)
            (root / '.dycard/verify.txt').write_text(log)
            return None
        raise RuntimeError(f'{args[0]} failed')
    return reply['data']


def render_qr(qr_content):
    cli_bin = shutil.which('interest-card-cli')
    if not qr_content or not cli_bin:
        return ''
    js = (
        'import { createRequire } from "node:module";'
        'let s = ""; for await (const c of process.stdin) s += c;'
        'const QRCode = createRequire(process.argv[1])("qrcode");'
        'process.stdout.write((await QRCode.toString(s, '
        '{ type: "terminal", small: true, errorCorrectionLevel: "L" })).trimEnd() + "\\n");'
    )
    result = subprocess.run(['node', '--input-type=module', '-e', js, os.path.realpath(cli_bin)],
                            input=qr_content, text=True, capture_output=True, timeout=15)
    return result.stdout if result.returncode == 0 else ''


def preview(project, base, revision, qr):
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / 'card'
        info = cli(tmp, 'pull', project, str(root), '--no-skills', '--caller-agent=github-actions')
        if info['projectId'] != project:
            raise ValueError('Wrong project')
        deps = stage(root, snapshot(base), snapshot(revision), revision)
        status = cli(root, 'status', '--offline')
        if status['conflicts']:
            raise ValueError('Unresolved conflicts')
        if any(status['unsynced'].values()) or status['pendingCommit']:
            pushed = cli(root, 'push', '--message', '测试 ' + revision[:8], '--caller-agent=github-actions')
            after = cli(root, 'status', '--offline')
            if (pushed.get('commitError') or pushed.get('tooLarge') or pushed.get('pulled') or
                    after['pendingCommit'] or
                    after['conflicts'] or any(after['unsynced'].values())):
                raise ValueError('Incomplete sandbox sync')
        if deps:
            cli(root, 'deps', 'install', '--no-sync')
        # Run preview first so a sleeping sandbox wakes its dev services before dynamic verify.
        preview_data = cli(root, 'preview', '--output', str(qr)) or {}
        if not qr.is_file() or not qr.read_bytes().startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('Missing preview PNG')
        terminal_qr = render_qr(str(preview_data.get('qrContent') or ''))
        if terminal_qr:
            qr.with_suffix('.qr.txt').write_text(terminal_qr)
        expires = str(preview_data.get('expiresAtText') or '').splitlines()
        if expires and expires[0].strip():
            qr.with_suffix('.expires.txt').write_text(expires[0].strip() + '\n')
        verified = cli(root, 'verify', '--full') is not None
        if not verified:
            qr.with_suffix('.txt').write_bytes((root / '.dycard/verify.txt').read_bytes())
        return verified


if __name__ == '__main__':
    project, base, revision, output = sys.argv[1:]
    if not re.fullmatch(r'card_[0-9]+_ext', project) or not re.fullmatch('[a-f0-9]{40}', revision):
        sys.exit('Invalid project or commit')
    qr_path = Path(output).resolve()
    passed = preview(project, base, revision, qr_path)
    print('已生成测试预览码。完整校验' + ('通过' if passed else '未通过'))
    if 'GITHUB_OUTPUT' in os.environ:
        with open(os.environ['GITHUB_OUTPUT'], 'a') as fd:
            print(f'verified={str(passed).lower()}', file=fd)
            print(f'qr_ready={str(qr_path.is_file()).lower()}', file=fd)
    elif not passed:
        sys.exit(1)
