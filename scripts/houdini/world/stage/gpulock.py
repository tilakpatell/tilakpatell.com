"""The one graphics-card lock every lane on the desktop shares.

A folder, C:\\houdini-space\\gpu.lock: creating a folder fails if it is there,
so only one process can take it. Inside, holder.txt says who has it:

    lane <name> pid <pid> at <UTC time>: <what>, about <n> min

A job of more than two minutes or more than 8 GB of the card takes it; no
job holds it past 45 minutes. A lock whose process is gone is stale and may
be taken. `held(...)` takes it, waits while it is held, and lets it go when
the job ends, also when it fails.

Tested by test_gpulock.py.
"""
import contextlib
import datetime
import os
import re
import shutil
import time

DEFAULT_PATH = r'C:\houdini-space\gpu.lock'
MAX_MINUTES = 45
_PID = re.compile(r'\bpid (\d+)\b')


def holder_line(lane, pid, what, minutes, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    return f"lane {lane} pid {pid} at {now.strftime('%Y-%m-%dT%H:%M:%SZ')}: {what}, about {minutes} min"


def holder_pid(text):
    m = _PID.search(text or '')
    return int(m.group(1)) if m else None


def pid_alive(pid):
    if pid is None:
        return False
    if os.name == 'nt':
        import ctypes
        k = ctypes.windll.kernel32
        h = k.OpenProcess(0x1000, False, int(pid))      # PROCESS_QUERY_LIMITED_INFORMATION
        if not h:
            return False
        code = ctypes.c_ulong()
        ok = k.GetExitCodeProcess(h, ctypes.byref(code))
        k.CloseHandle(h)
        return bool(ok) and code.value == 259           # STILL_ACTIVE
    try:
        os.kill(int(pid), 0)
    except OSError:
        return False
    return True


def read_holder(path=DEFAULT_PATH):
    try:
        with open(os.path.join(path, 'holder.txt'), encoding='utf-8') as f:
            return f.read().strip()
    except OSError:
        return ''


def try_take(lane, what, minutes, path=DEFAULT_PATH, pid=None, alive=pid_alive):
    """Take the lock if it is free or stale. True when taken."""
    if minutes > MAX_MINUTES:
        raise ValueError(f'no job holds the card past {MAX_MINUTES} minutes: split it')
    pid = os.getpid() if pid is None else pid
    os.makedirs(os.path.dirname(path) or '.', exist_ok=True)
    try:
        os.mkdir(path)
    except FileExistsError:
        text = read_holder(path)
        if text and alive(holder_pid(text)):
            return False
        if not text:
            # just made by someone who has not yet written holder.txt: give them a moment
            try:
                age = time.time() - os.path.getmtime(path)
            except OSError:
                age = 0
            if age < 30:
                return False
        shutil.rmtree(path, ignore_errors=True)         # stale: its process is gone
        try:
            os.mkdir(path)
        except FileExistsError:
            return False
    with open(os.path.join(path, 'holder.txt'), 'w', encoding='utf-8') as f:
        f.write(holder_line(lane, pid, what, minutes) + '\n')
    return True


def release(path=DEFAULT_PATH, pid=None):
    """Let go, only if this process holds it."""
    pid = os.getpid() if pid is None else pid
    if holder_pid(read_holder(path)) == pid:
        shutil.rmtree(path, ignore_errors=True)
        return True
    return False


PLACES = [r'C:\houdini-space\gpu.lock', r'C:\houdini-space\gpu-2.lock', r'C:\houdini-space\gpu-3.lock']
QUEUE_LOG = r'C:\houdini-space\queue.log'


def take_any(lane, what, minutes, places, take=try_take):
    """The first free place of several, or None. C:\\houdini-space\\QUEUE.md:
    three places on the card, any free one will do."""
    for p in places:
        if take(lane, what, minutes, p):
            return p
    return None


def queue_line(lane, job, edge, minutes, now=None, path=QUEUE_LOG):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    line = f"{now.strftime('%Y-%m-%dT%H:%M:%SZ')} | {lane} | {job} | {edge} | {minutes}\n"
    try:
        with open(path, 'a', encoding='utf-8') as f:
            f.write(line)
    except OSError:
        pass
    return line


@contextlib.contextmanager
def held(lane, what, minutes, path=None, poll=60.0, log=print, timeout=None, places=None, queue_log=QUEUE_LOG):
    """Hold one place on the card for a job: `path` for one named place, else
    the first free of `places` (the queue's three)."""
    places = [path] if path else (places or PLACES)
    t0 = time.time()
    said = False
    while True:
        got = take_any(lane, what, minutes, places)
        if got:
            break
        if not said:
            log('every place on the card is held: ' + '; '.join(read_holder(p) for p in places) + '; waiting')
            said = True
        if timeout is not None and time.time() - t0 > timeout:
            raise TimeoutError(f'no place on the card free after {timeout:.0f}s')
        time.sleep(poll)
    if queue_log:
        queue_line(lane, what, 'start', minutes, path=queue_log)
    try:
        yield got
    finally:
        release(got)
        if queue_log:
            queue_line(lane, what, 'end', round((time.time() - t0) / 60, 1), path=queue_log)
