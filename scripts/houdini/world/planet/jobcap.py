"""One Windows Job object for a whole process tree, fail closed (map v003's bake, bake_v003.py).

    job = Job(limit_bytes, "Local\\tat-bake-<nonce>")   # JOB_MEMORY limit, KILL_ON_JOB_CLOSE, no breakaway; read back
    p = job.spawn(argv, stdout=f, env=env, cwd=d)       # created suspended, assigned, membership proved, then resumed
    job.active(), job.pids(), job.used(), job.peak()
    job.terminate(code); job.wait_zero(seconds)         # every process in the job dead, proved by the job's own count
    job.close()                                         # the last handle: KILL_ON_JOB_CLOSE kills whatever is left

    member_of(name)        is this process inside the named job (opened, asked, closed at once)
    host_memory()          available physical and commit bytes, the lower of GlobalMemoryStatusEx and GetPerformanceInfo
    own_commit()           this process's private commit (bytes)
    alive(pid)             whether a process is still running

Every call that fails raises JobError; nothing falls back to running uncapped. The job's memory limit counts every
process in it together (the supervisor and all its descendants). A process created by a member is a member: no
breakaway flag is set, so a child cannot leave. KILL_ON_JOB_CLOSE means that if the process holding the job dies,
however it dies, the kernel kills the whole tree when its handle closes; a member must therefore never keep a handle
to the job open (member_of closes its handle before it returns).
"""
import ctypes
import os
import subprocess
import time

if os.name == "nt":
    from ctypes import wintypes as W


class JobError(RuntimeError):
    pass


LIMIT_JOB_MEMORY = 0x0200
LIMIT_DIE_ON_UNHANDLED_EXCEPTION = 0x0400
LIMIT_BREAKAWAY_OK = 0x0800
LIMIT_SILENT_BREAKAWAY_OK = 0x1000
LIMIT_KILL_ON_JOB_CLOSE = 0x2000
FLAGS = LIMIT_JOB_MEMORY | LIMIT_DIE_ON_UNHANDLED_EXCEPTION | LIMIT_KILL_ON_JOB_CLOSE
INFO_BASIC_ACCOUNTING, INFO_PID_LIST, INFO_EXTENDED, INFO_MEMORY_USAGE = 1, 3, 9, 28
JOB_OBJECT_QUERY = 0x0004
JOB_OBJECT_ALL_ACCESS = 0x1F001F
CREATE_SUSPENDED = 0x00000004
CREATE_NEW_PROCESS_GROUP = 0x00000200
PROCESS_TERMINATE, PROCESS_SET_QUOTA, PROCESS_SUSPEND_RESUME = 0x0001, 0x0100, 0x0800
PROCESS_QUERY_LIMITED_INFORMATION, SYNCHRONIZE = 0x1000, 0x00100000
WAIT_TIMEOUT = 0x102
MAX_PIDS = 1024

if os.name == "nt":
    class _Basic(ctypes.Structure):
        _fields_ = [("PerProcessUserTimeLimit", ctypes.c_int64), ("PerJobUserTimeLimit", ctypes.c_int64),
                    ("LimitFlags", W.DWORD), ("MinimumWorkingSetSize", ctypes.c_size_t),
                    ("MaximumWorkingSetSize", ctypes.c_size_t), ("ActiveProcessLimit", W.DWORD),
                    ("Affinity", ctypes.c_size_t), ("PriorityClass", W.DWORD), ("SchedulingClass", W.DWORD)]

    class _Io(ctypes.Structure):
        _fields_ = [(n, ctypes.c_uint64) for n in ("ReadOperationCount", "WriteOperationCount", "OtherOperationCount",
                                                    "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]

    class _Extended(ctypes.Structure):
        _fields_ = [("Basic", _Basic), ("Io", _Io), ("ProcessMemoryLimit", ctypes.c_size_t),
                    ("JobMemoryLimit", ctypes.c_size_t), ("PeakProcessMemoryUsed", ctypes.c_size_t),
                    ("PeakJobMemoryUsed", ctypes.c_size_t)]

    class _Accounting(ctypes.Structure):
        _fields_ = [("TotalUserTime", ctypes.c_int64), ("TotalKernelTime", ctypes.c_int64),
                    ("ThisPeriodTotalUserTime", ctypes.c_int64), ("ThisPeriodTotalKernelTime", ctypes.c_int64),
                    ("TotalPageFaultCount", W.DWORD), ("TotalProcesses", W.DWORD), ("ActiveProcesses", W.DWORD),
                    ("TotalTerminatedProcesses", W.DWORD)]

    class _PidList(ctypes.Structure):
        _fields_ = [("NumberOfAssignedProcesses", W.DWORD), ("NumberOfProcessIdsInList", W.DWORD),
                    ("ProcessIdList", ctypes.c_size_t * MAX_PIDS)]

    class _MemoryUsage(ctypes.Structure):
        _fields_ = [("JobMemory", ctypes.c_uint64), ("PeakJobMemoryUsed", ctypes.c_uint64)]

    class _MemStatus(ctypes.Structure):
        _fields_ = [("dwLength", W.DWORD), ("dwMemoryLoad", W.DWORD)] + [
            (n, ctypes.c_uint64) for n in ("ullTotalPhys", "ullAvailPhys", "ullTotalPageFile", "ullAvailPageFile",
                                           "ullTotalVirtual", "ullAvailVirtual", "ullAvailExtendedVirtual")]

    class _PerfInfo(ctypes.Structure):
        _fields_ = [("cb", W.DWORD)] + [(n, ctypes.c_size_t) for n in (
            "CommitTotal", "CommitLimit", "CommitPeak", "PhysicalTotal", "PhysicalAvailable", "SystemCache",
            "KernelTotal", "KernelPaged", "KernelNonpaged", "PageSize")] + [
            (n, W.DWORD) for n in ("HandleCount", "ProcessCount", "ThreadCount")]

    class _ProcMem(ctypes.Structure):
        _fields_ = [("cb", W.DWORD), ("PageFaultCount", W.DWORD)] + [(n, ctypes.c_size_t) for n in (
            "PeakWorkingSetSize", "WorkingSetSize", "QuotaPeakPagedPoolUsage", "QuotaPagedPoolUsage",
            "QuotaPeakNonPagedPoolUsage", "QuotaNonPagedPoolUsage", "PagefileUsage", "PeakPagefileUsage")]

    _k = ctypes.WinDLL("kernel32", use_last_error=True)
    _nt = ctypes.WinDLL("ntdll")
    for _name, _args, _res in (
            ("CreateJobObjectW", [ctypes.c_void_p, W.LPCWSTR], W.HANDLE),
            ("OpenJobObjectW", [W.DWORD, W.BOOL, W.LPCWSTR], W.HANDLE),
            ("SetInformationJobObject", [W.HANDLE, ctypes.c_int, ctypes.c_void_p, W.DWORD], W.BOOL),
            ("QueryInformationJobObject", [W.HANDLE, ctypes.c_int, ctypes.c_void_p, W.DWORD, ctypes.c_void_p], W.BOOL),
            ("AssignProcessToJobObject", [W.HANDLE, W.HANDLE], W.BOOL),
            ("IsProcessInJob", [W.HANDLE, W.HANDLE, ctypes.POINTER(W.BOOL)], W.BOOL),
            ("TerminateJobObject", [W.HANDLE, W.UINT], W.BOOL),
            ("CloseHandle", [W.HANDLE], W.BOOL),
            ("GetCurrentProcess", [], W.HANDLE),
            ("OpenProcess", [W.DWORD, W.BOOL, W.DWORD], W.HANDLE),
            ("TerminateProcess", [W.HANDLE, W.UINT], W.BOOL),
            ("WaitForSingleObject", [W.HANDLE, W.DWORD], W.DWORD),
            ("GlobalMemoryStatusEx", [ctypes.POINTER(_MemStatus)], W.BOOL),
            ("K32GetPerformanceInfo", [ctypes.POINTER(_PerfInfo), W.DWORD], W.BOOL),
            ("K32GetProcessMemoryInfo", [W.HANDLE, ctypes.POINTER(_ProcMem), W.DWORD], W.BOOL)):
        _f = getattr(_k, _name)
        _f.argtypes, _f.restype = _args, _res
    _nt.NtResumeProcess.argtypes, _nt.NtResumeProcess.restype = [W.HANDLE], ctypes.c_long


def _need_windows():
    if os.name != "nt":
        raise JobError("the bake's process-tree cap is a Windows Job object: refusing to run uncapped elsewhere")


def _check(ok, what):
    if not ok:
        raise JobError(f"{what} failed: {ctypes.WinError(ctypes.get_last_error())}")
    return ok


class Job:
    def __init__(self, limit_bytes, name):
        _need_windows()
        if int(limit_bytes) <= 0:
            raise JobError(f"job memory limit {limit_bytes} is not positive")
        self.limit, self.name = int(limit_bytes), name
        ctypes.set_last_error(0)
        self.h = _check(_k.CreateJobObjectW(None, name), "CreateJobObjectW")
        if ctypes.get_last_error() == 183:                    # ERROR_ALREADY_EXISTS: a job of that name was there
            _k.CloseHandle(self.h)
            raise JobError(f"a job named {name} already exists")
        try:
            info = _Extended()
            info.Basic.LimitFlags = FLAGS
            info.JobMemoryLimit = self.limit
            _check(_k.SetInformationJobObject(self.h, INFO_EXTENDED, ctypes.byref(info), ctypes.sizeof(info)),
                   "SetInformationJobObject")
            back = self._extended()
            flags = back.Basic.LimitFlags
            if (flags & FLAGS) != FLAGS or flags & (LIMIT_BREAKAWAY_OK | LIMIT_SILENT_BREAKAWAY_OK) \
                    or back.JobMemoryLimit != self.limit:
                raise JobError(f"the job reads back flags {flags:#x}, limit {back.JobMemoryLimit}: not what was set")
        except BaseException:
            _k.CloseHandle(self.h)
            self.h = None
            raise

    def _extended(self):
        info = _Extended()
        _check(_k.QueryInformationJobObject(self.h, INFO_EXTENDED, ctypes.byref(info), ctypes.sizeof(info), None),
               "QueryInformationJobObject(extended)")
        return info

    def contains(self, hproc):
        r = W.BOOL()
        _check(_k.IsProcessInJob(hproc, self.h, ctypes.byref(r)), "IsProcessInJob")
        return bool(r.value)

    def spawn(self, argv, stdout=None, env=None, cwd=None, before_resume=None):
        """A process created suspended, put in the job, its membership proved, and only then resumed. On any failure
        it is killed before it ran a single instruction of its own, and JobError is raised."""
        p = subprocess.Popen(argv, stdin=subprocess.DEVNULL, stdout=stdout,
                             stderr=subprocess.STDOUT if stdout is not None else None, env=env, cwd=cwd,
                             creationflags=CREATE_SUSPENDED | CREATE_NEW_PROCESS_GROUP)
        h = _k.OpenProcess(PROCESS_TERMINATE | PROCESS_SET_QUOTA | PROCESS_SUSPEND_RESUME |
                           PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, False, p.pid)
        try:
            _check(h, "OpenProcess")
            _check(_k.AssignProcessToJobObject(self.h, h), "AssignProcessToJobObject")
            if not self.contains(h):
                raise JobError("the child is not in the job after assignment")
            if before_resume is not None:
                before_resume()
            st = _nt.NtResumeProcess(h)
            if st != 0:
                raise JobError(f"NtResumeProcess failed: status {st & 0xFFFFFFFF:#x}")
        except BaseException:
            try:
                p.kill()
                p.wait(10)
            except Exception:  # noqa: BLE001
                pass
            raise
        finally:
            if h:
                _k.CloseHandle(h)
        return p

    def accounting(self):
        a = _Accounting()
        _check(_k.QueryInformationJobObject(self.h, INFO_BASIC_ACCOUNTING, ctypes.byref(a), ctypes.sizeof(a), None),
               "QueryInformationJobObject(accounting)")
        return a

    def active(self):
        return int(self.accounting().ActiveProcesses)

    def pids(self):
        lst = _PidList()
        _check(_k.QueryInformationJobObject(self.h, INFO_PID_LIST, ctypes.byref(lst), ctypes.sizeof(lst), None),
               "QueryInformationJobObject(pids)")
        return [int(lst.ProcessIdList[i]) for i in range(lst.NumberOfProcessIdsInList)]

    def peak(self):
        return int(self._extended().PeakJobMemoryUsed)

    def used(self):
        """The job's committed memory now; when Windows cannot say, 0 (the caller's headroom test, which asks for the
        limit less what the job already holds, then asks for the most)."""
        m = _MemoryUsage()
        if _k.QueryInformationJobObject(self.h, INFO_MEMORY_USAGE, ctypes.byref(m), ctypes.sizeof(m), None):
            return int(m.JobMemory)
        return 0

    def terminate(self, code=1):
        _check(_k.TerminateJobObject(self.h, int(code)), "TerminateJobObject")

    def wait_zero(self, seconds):
        """True once the job has no active process (counted by the job itself), within `seconds`."""
        end = time.monotonic() + seconds
        while True:
            if self.active() == 0 and not self.pids():
                return True
            if time.monotonic() > end:
                return False
            time.sleep(0.05)

    def close(self):
        if self.h:
            _k.CloseHandle(self.h)
            self.h = None


def member_of(name):
    """Whether this process is inside the job named `name`. The handle is closed before returning, so a member never
    keeps the job alive past its creator."""
    if os.name != "nt" or not name:
        return False
    h = _k.OpenJobObjectW(JOB_OBJECT_QUERY, False, name)
    if not h:
        return False
    try:
        r = W.BOOL()
        if not _k.IsProcessInJob(_k.GetCurrentProcess(), h, ctypes.byref(r)):
            return False
        return bool(r.value)
    finally:
        _k.CloseHandle(h)


def verify_enclosing(name, limit, supervisor_pid):
    """Read the enclosing Job policy and verify both warden and its supervisor."""
    if not supervisor_pid:
        raise JobError("a live enclosing supervisor is required")
    return _verify_membership(name, limit, supervisor_pid)


def verify_current(name, limit):
    """Check policy and membership when the parent operates outside this nested Job."""
    return _verify_membership(name, limit, None)


def _verify_membership(name, limit, supervisor_pid):
    _need_windows()
    if not name:
        raise JobError("a named enclosing Job is required")
    h = _check(_k.OpenJobObjectW(JOB_OBJECT_QUERY, False, name), "OpenJobObjectW(enclosing)")
    parent = None
    try:
        info = _Extended()
        _check(_k.QueryInformationJobObject(h, INFO_EXTENDED, ctypes.byref(info), ctypes.sizeof(info), None),
               "QueryInformationJobObject(enclosing)")
        flags = info.Basic.LimitFlags
        if (flags & FLAGS) != FLAGS or flags & (LIMIT_BREAKAWAY_OK | LIMIT_SILENT_BREAKAWAY_OK):
            raise JobError("enclosing Job does not enforce the required limits")
        if not 0 < info.JobMemoryLimit <= limit:
            raise JobError("enclosing Job cap exceeds the admitted all-in cap")
        processes = [_k.GetCurrentProcess()]
        if supervisor_pid is not None:
            parent = _check(_k.OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE, False, supervisor_pid),
                            "OpenProcess(enclosing supervisor)")
            if _k.WaitForSingleObject(parent, 0) != WAIT_TIMEOUT:
                raise JobError("enclosing supervisor is not live")
            processes.append(parent)
        for proc in processes:
            member = W.BOOL()
            _check(_k.IsProcessInJob(proc, h, ctypes.byref(member)), "IsProcessInJob(enclosing)")
            if not member.value:
                raise JobError("required process is outside the enclosing Job")
        return int(info.JobMemoryLimit)
    finally:
        if parent:
            _k.CloseHandle(parent)
        _k.CloseHandle(h)


def job_used(name):
    """(committed bytes now, limit) of the named job, asked from inside or outside it; the handle closed at once."""
    _need_windows()
    h = _check(_k.OpenJobObjectW(JOB_OBJECT_QUERY, False, name), "OpenJobObjectW")
    try:
        info = _Extended()
        _check(_k.QueryInformationJobObject(h, INFO_EXTENDED, ctypes.byref(info), ctypes.sizeof(info), None),
               "QueryInformationJobObject(extended)")
        m = _MemoryUsage()
        used = int(m.JobMemory) if _k.QueryInformationJobObject(h, INFO_MEMORY_USAGE, ctypes.byref(m),
                                                                 ctypes.sizeof(m), None) else 0
        return used, int(info.JobMemoryLimit)
    finally:
        _k.CloseHandle(h)


def host_memory():
    """Available physical and commit bytes on the machine: the lower of GlobalMemoryStatusEx's and
    GetPerformanceInfo's (the first is clipped by any job this process is in, the second is the system's)."""
    _need_windows()
    ms = _MemStatus()
    ms.dwLength = ctypes.sizeof(ms)
    _check(_k.GlobalMemoryStatusEx(ctypes.byref(ms)), "GlobalMemoryStatusEx")
    pi = _PerfInfo()
    pi.cb = ctypes.sizeof(pi)
    _check(_k.K32GetPerformanceInfo(ctypes.byref(pi), pi.cb), "GetPerformanceInfo")
    page = int(pi.PageSize)
    return dict(physical=min(int(ms.ullAvailPhys), int(pi.PhysicalAvailable) * page),
                commit=min(int(ms.ullAvailPageFile), max(int(pi.CommitLimit) - int(pi.CommitTotal), 0) * page))


def own_commit():
    """This process's private commit, bytes (what a job's memory limit counts)."""
    _need_windows()
    c = _ProcMem()
    c.cb = ctypes.sizeof(c)
    _check(_k.K32GetProcessMemoryInfo(_k.GetCurrentProcess(), ctypes.byref(c), c.cb), "GetProcessMemoryInfo")
    return int(c.PagefileUsage), int(c.PeakPagefileUsage)


def alive(pid):
    """Whether process `pid` still runs (a process that cannot be opened for another reason counts as alive)."""
    _need_windows()
    h = _k.OpenProcess(SYNCHRONIZE | PROCESS_QUERY_LIMITED_INFORMATION, False, int(pid))
    if not h:
        return ctypes.get_last_error() != 87                 # ERROR_INVALID_PARAMETER: no such process
    try:
        return _k.WaitForSingleObject(h, 0) == WAIT_TIMEOUT
    finally:
        _k.CloseHandle(h)
