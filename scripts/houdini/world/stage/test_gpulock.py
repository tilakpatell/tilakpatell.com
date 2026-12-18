import os
import tempfile
import unittest

import gpulock


class Lock(unittest.TestCase):
    def setUp(self):
        self.dir = tempfile.mkdtemp()
        self.path = os.path.join(self.dir, 'gpu.lock')
        self.log = os.path.join(self.dir, 'queue.log')

    def test_take_and_release(self):
        self.assertTrue(gpulock.try_take('tat-scene', 'test', 5, self.path))
        self.assertIn(f'pid {os.getpid()}', gpulock.read_holder(self.path))
        self.assertTrue(gpulock.release(self.path))
        self.assertFalse(os.path.exists(self.path))

    def test_held_by_a_live_process_is_not_taken(self):
        self.assertTrue(gpulock.try_take('other', 'x', 5, self.path, pid=111))
        self.assertFalse(gpulock.try_take('tat-scene', 'y', 5, self.path, alive=lambda p: True))
        self.assertIn('lane other', gpulock.read_holder(self.path))

    def test_stale_lock_is_taken(self):
        self.assertTrue(gpulock.try_take('other', 'x', 5, self.path, pid=111))
        self.assertTrue(gpulock.try_take('tat-scene', 'y', 5, self.path, alive=lambda p: False))
        self.assertIn('lane tat-scene', gpulock.read_holder(self.path))

    def test_release_leaves_another_holder_alone(self):
        self.assertTrue(gpulock.try_take('other', 'x', 5, self.path, pid=111))
        self.assertFalse(gpulock.release(self.path))
        self.assertTrue(os.path.exists(self.path))

    def test_lets_go_when_the_job_fails(self):
        with self.assertRaises(RuntimeError):
            with gpulock.held('tat-scene', 'boom', 1, self.path, poll=0.01, queue_log=self.log):
                self.assertTrue(os.path.exists(self.path))
                raise RuntimeError('render failed')
        self.assertFalse(os.path.exists(self.path))
        with open(self.log, encoding='utf-8') as f:
            lines = f.read().splitlines()
        self.assertEqual([l.split(' | ')[3] for l in lines], ['start', 'end'])

    def test_takes_the_first_free_of_three_places(self):
        places = [self.path + n for n in ('', '-2', '-3')]
        self.assertTrue(gpulock.try_take('other', 'x', 5, places[0], pid=111))
        got = gpulock.take_any('tat-scene', 'y', 5, places, take=lambda *a: gpulock.try_take(*a, alive=lambda p: p == 111))
        self.assertEqual(got, places[1])
        self.assertTrue(gpulock.try_take('other', 'z', 5, places[2], pid=111))
        self.assertIsNone(gpulock.take_any('tat-scene', 'w', 5, places, take=lambda *a: gpulock.try_take(*a, alive=lambda p: p in (111, os.getpid()))))

    def test_no_job_past_45_minutes(self):
        with self.assertRaises(ValueError):
            gpulock.try_take('tat-scene', 'long', 46, self.path)

    def test_holder_pid_reads_other_lanes_lines(self):
        self.assertEqual(gpulock.holder_pid('lane ships-engines pid 72228 at 2026-12-17T05:40:51Z: before set, engine-shots 4K'), 72228)
        self.assertIsNone(gpulock.holder_pid(''))

    def test_this_process_is_alive_and_a_silly_pid_is_not(self):
        self.assertTrue(gpulock.pid_alive(os.getpid()))
        self.assertFalse(gpulock.pid_alive(4_000_000))


if __name__ == '__main__':
    unittest.main()
