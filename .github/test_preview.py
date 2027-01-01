import struct
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
import zlib

import preview


def make_qr_png():
    # Minimal valid 11x11 grayscale PNG with a 7x7 top-left finder square (2px quiet margin).
    size = 11
    raw = bytearray()
    for y in range(size):
        raw.append(0)
        for x in range(size):
            in_outer = 2 <= x <= 8 and 2 <= y <= 8
            in_ring = 3 <= x <= 7 and 3 <= y <= 7
            in_core = 4 <= x <= 6 and 4 <= y <= 6
            dark = in_outer and (not in_ring or in_core)
            raw.append(0 if dark else 255)
    def chunk(tag, body):
        return struct.pack('>I4s', len(body), tag) + body + struct.pack('>I', zlib.crc32(tag + body) & 0xffffffff)
    ihdr = struct.pack('>IIBBBBB', size, size, 8, 0, 0, 0, 0)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(bytes(raw))) + chunk(b'IEND', b'')


class PreviewTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.base = {'src/file': b'base'}
        (self.root / 'src').mkdir()
        (self.root / 'src/file').write_bytes(b'base')

    def test_only_runtime_files(self):
        files = preview.snapshot('HEAD')
        self.assertIn('opencard/src/pages/index/index.tsx', files)
        self.assertIn('src/pages/index/index.tsx', files)
        self.assertIn('shared/time-perception/use-game-controller.ts', files.keys())
        for name in ('.agents', '.github', '.dycard', 'README.md', 'docs', '.scratch', 'tests'):
            self.assertFalse(preview.managed(name))
        with self.assertRaises(ValueError):
            preview.managed('src/../../secret')

    def test_noop_and_manual_edits(self):
        self.assertFalse(preview.stage(self.root, self.base, self.base, 'a'))
        self.assertFalse((self.root / preview.MARKER).exists())
        (self.root / 'src/file').write_text('manual')
        with self.assertRaises(ValueError):
            preview.stage(self.root, self.base, {'src/file': b'new'}, 'b')
        self.assertEqual((self.root / 'src/file').read_text(), 'manual')

    def test_switch_pr_and_protect_manual_edits(self):
        self.assertTrue(preview.stage(self.root, self.base, {'package.json': b'{}'}, 'a'))
        self.assertFalse((self.root / 'src/file').exists())
        self.assertTrue(preview.stage(self.root, self.base, {'src/new': b'pr2'}, 'b'))
        self.assertFalse((self.root / 'package.json').exists())
        (self.root / 'src/new').write_bytes(b'edited')
        with self.assertRaises(ValueError):
            preview.stage(self.root, self.base, self.base, 'c')

    def test_symlink_rejected(self):
        (self.root / 'src/link').symlink_to('/tmp')
        with self.assertRaises(ValueError):
            preview.stage(self.root, self.base, self.base, 'b')

    def test_incomplete_push_blocks_preview(self):
        status = dict(conflicts=[], pendingCommit=False, unsynced=dict(changed=['src/file']))
        with patch.object(preview, 'snapshot', return_value=self.base), \
             patch.object(preview, 'stage', return_value=False), \
             patch.object(preview, 'cli', side_effect=[{'projectId': 'id'}, status, {}, status]) as cli:
            with self.assertRaisesRegex(ValueError, 'Incomplete'):
                preview.preview('id', 'base', 'head', self.root / 'qr')
            self.assertEqual([call.args[1] for call in cli.call_args_list],
                             ['pull', 'status', 'push', 'status'])

    def test_preview_runs_before_verify_and_writes_terminal_qr(self):
        status = dict(conflicts=[], pendingCommit=False, unsynced={})
        qr = self.root / 'preview.png'

        def fake_cli(cwd, *args):
            cmd = args[0]
            if cmd == 'pull':
                (Path(cwd) / 'card/.dycard').mkdir(parents=True, exist_ok=True)
                return {'projectId': 'id'}
            if cmd == 'status':
                return status
            if cmd == 'preview':
                qr.write_bytes(make_qr_png())
                return {'expiresAtText': '1月2日 12:00（北京时间）'}
            if cmd == 'verify':
                return {'status': 'completed', 'exitCode': 0}
            raise AssertionError(f'Unexpected command: {args}')

        with patch.object(preview, 'snapshot', return_value=self.base), \
             patch.object(preview, 'stage', return_value=False), \
             patch.object(preview, 'cli', side_effect=fake_cli) as cli:
            self.assertTrue(preview.preview('id', 'base', 'head', qr))
            self.assertEqual([call.args[1] for call in cli.call_args_list],
                             ['pull', 'status', 'preview', 'verify'])
            qr_txt = qr.with_suffix('.qr.txt').read_text()
            self.assertTrue(any(ch in qr_txt for ch in ('█', '▄', '▀')))
            self.assertEqual(qr.with_suffix('.expires.txt').read_text().strip(),
                             '1月2日 12:00（北京时间）')

    def test_verify_failure_preserves_qr_and_writes_verify_log(self):
        status = dict(conflicts=[], pendingCommit=False, unsynced={})
        qr = self.root / 'preview.png'

        def fake_cli(cwd, *args):
            cmd = args[0]
            if cmd == 'pull':
                (Path(cwd) / 'card/.dycard').mkdir(parents=True, exist_ok=True)
                return {'projectId': 'id'}
            if cmd == 'status':
                return status
            if cmd == 'preview':
                qr.write_bytes(make_qr_png())
                return {}
            if cmd == 'verify':
                (Path(cwd) / '.dycard/verify.txt').write_text('port 10086 failed\n')
                return None
            raise AssertionError(f'Unexpected command: {args}')

        with patch.object(preview, 'snapshot', return_value=self.base), \
             patch.object(preview, 'stage', return_value=False), \
             patch.object(preview, 'cli', side_effect=fake_cli):
            self.assertFalse(preview.preview('id', 'base', 'head', qr))
            self.assertTrue(qr.is_file())
            self.assertTrue(qr.with_suffix('.qr.txt').is_file())
            self.assertIn('port 10086 failed', qr.with_suffix('.txt').read_text())

    def test_sandbox_wakeup_lockfile_drift_allowed_while_source_edits_blocked(self):
        pr1 = {'src/file': b'pr1', 'opencard/pnpm-lock.yaml': b'lock-v1'}
        preview.stage(self.root, self.base, pr1, 'rev1')
        # Simulate Douyin container supervisor mutating opencard/pnpm-lock.yaml after push
        (self.root / 'opencard/pnpm-lock.yaml').write_bytes(b'lock-mutated-by-sandbox')
        pr2 = {'src/file': b'pr2', 'opencard/pnpm-lock.yaml': b'lock-v1'}
        preview.stage(self.root, self.base, pr2, 'rev2')
        self.assertEqual((self.root / 'src/file').read_bytes(), b'pr2')
        self.assertEqual((self.root / 'opencard/pnpm-lock.yaml').read_bytes(), b'lock-v1')
        # Manual source edits must still be blocked
        (self.root / 'src/file').write_bytes(b'manual-edit')
        with self.assertRaisesRegex(ValueError, 'Sandbox changed outside CI'):
            preview.stage(self.root, self.base, pr2, 'rev3')


if __name__ == '__main__':
    unittest.main()
