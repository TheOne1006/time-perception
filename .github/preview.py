"""Sync a tested Git tree to one Douyin sandbox without executing PR code."""
import hashlib
import json
import os
from pathlib import Path
import re
import struct
import subprocess
import sys
import tempfile
import zlib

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


def non_lock(files):
    return {key: value for key, value in files.items() if Path(key).name != 'pnpm-lock.yaml'}


def fingerprint(files, ignore_locks=True):
    items = non_lock(files) if ignore_locks else files
    hashes = {key: hashlib.sha256(value).hexdigest() for key, value in items.items()}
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
    if non_lock(current) != non_lock(base):
        if not marker.exists():
            raise ValueError('Sandbox changed outside CI. Reconcile the changes before retrying.')
        saved = json.loads(marker.read_text()).get('digest')
        with_base_locks = {**current, **{k: v for k, v in base.items() if Path(k).name == 'pnpm-lock.yaml'}}
        if saved not in (fingerprint(current), fingerprint(with_base_locks, ignore_locks=False)):
            raise ValueError('Sandbox changed outside CI. Reconcile the changes before retrying.')
    changed = {name for name in current.keys() | target.keys() if current.get(name) != target.get(name)}
    for name in current.keys() - target.keys():
        (root / name).unlink()
    for name in changed & target.keys():
        (root / name).parent.mkdir(parents=True, exist_ok=True)
        (root / name).write_bytes(target[name])
    marker.write_text(json.dumps(dict(revision=revision, digest=fingerprint(target))) + '\n')
    return any(Path(name).name in ('package.json', 'pnpm-workspace.yaml')
               or name.startswith('patches/')
               or (Path(name).name == 'pnpm-lock.yaml' and target.get(name) != base.get(name))
               for name in changed)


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


def render_qr(png_bytes):
    if not png_bytes.startswith(b'\x89PNG\r\n\x1a\n'):
        return ''
    pos, w, h, ct, idat = 8, 0, 0, 0, bytearray()
    while pos + 8 <= len(png_bytes):
        length, ctype = struct.unpack('>I4s', png_bytes[pos:pos + 8])
        chunk = png_bytes[pos + 8:pos + 8 + length]
        if ctype == b'IHDR':
            w, h, bd, ct, _, _, inter = struct.unpack('>IIBBBBB', chunk)
            if bd != 8 or inter != 0 or ct not in (0, 2, 4, 6):
                return ''
        elif ctype == b'IDAT':
            idat.extend(chunk)
        elif ctype == b'IEND':
            break
        pos += 12 + length
    if not w or not h or not idat:
        return ''
    bpp = {0: 1, 2: 3, 4: 2, 6: 4}[ct]
    raw = zlib.decompress(bytes(idat))
    stride = w * bpp
    rows, prev, idx = [], bytearray(stride), 0
    for _ in range(h):
        flt = raw[idx]
        cur = bytearray(raw[idx + 1:idx + 1 + stride])
        idx += 1 + stride
        for x in range(stride):
            a = cur[x - bpp] if x >= bpp else 0
            b = prev[x]
            c = prev[x - bpp] if x >= bpp else 0
            if flt == 1:
                cur[x] = (cur[x] + a) & 0xff
            elif flt == 2:
                cur[x] = (cur[x] + b) & 0xff
            elif flt == 3:
                cur[x] = (cur[x] + ((a + b) >> 1)) & 0xff
            elif flt == 4:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[x] = (cur[x] + pr) & 0xff
        rows.append([cur[px * bpp] < 128 for px in range(w)])
        prev = cur
    x0 = y0 = x1 = -1
    for y, row in enumerate(rows):
        if any(row):
            if y0 < 0:
                y0, x0 = y, row.index(True)
            x1 = max(x1, w - 1 - row[::-1].index(True))
    if y0 < 0:
        return ''
    run = 0
    while x0 + run < w and rows[y0][x0 + run]:
        run += 1
    scale = max(1, run // 7)
    size = max(1, round((x1 - x0 + 1) / scale))
    pad = [False] * (size + 4)
    grid = [pad, pad]
    for r in range(size):
        py = min(h - 1, y0 + r * scale + scale // 2)
        line = [rows[py][min(w - 1, x0 + c * scale + scale // 2)] for c in range(size)]
        grid.append([False, False] + line + [False, False])
    grid.extend([pad, pad])
    chars = {(True, True): ' ', (True, False): '▄', (False, True): '▀', (False, False): '█'}
    lines = []
    for r in range(0, len(grid), 2):
        top = grid[r]
        bot = grid[r + 1] if r + 1 < len(grid) else [True] * len(top)
        lines.append(''.join(chars[(t, b)] for t, b in zip(top, bot)))
    return '\n'.join(lines) + '\n'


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
        if not qr.is_file():
            raise ValueError('Missing preview PNG')
        png_bytes = qr.read_bytes()
        if not png_bytes.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError('Missing preview PNG')
        terminal_qr = render_qr(png_bytes)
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
