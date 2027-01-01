import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import preview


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


if __name__ == '__main__':
    unittest.main()
