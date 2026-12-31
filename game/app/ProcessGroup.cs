using System.Diagnostics;
using System.Runtime.InteropServices;

namespace AgentResidence;

/// <summary>All agents end together with this program, also after a crash. Nobody works on without you.</summary>
sealed partial class ProcessGroup : IDisposable
{
    readonly nint job = CreateJobObjectW(0, null);

    public ProcessGroup()
    {
        var limits = new Limits { Flags = 0x2000 }; // JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE
        SetInformationJobObject(job, 9, ref limits, Marshal.SizeOf<Limits>());
    }

    public void Add(Process process) => AssignProcessToJobObject(job, process.Handle);

    /// <summary>Did this program start that process, or one of its children?</summary>
    public bool Has(Process process) => IsProcessInJob(process.Handle, job, out var yes) && yes;

    public void Dispose() => CloseHandle(job);

    [StructLayout(LayoutKind.Sequential)]
    struct Limits // JOBOBJECT_EXTENDED_LIMIT_INFORMATION
    {
        long processTime, jobTime;
        public uint Flags;
        nuint smallest, largest;
        uint processes;
        nuint affinity;
        uint priority, scheduling;
        ulong reads, writes, others, readBytes, writeBytes, otherBytes;
        nuint processMemory, jobMemory, peakProcess, peakJob;
    }

    [LibraryImport("kernel32", StringMarshalling = StringMarshalling.Utf16)] private static partial nint CreateJobObjectW(nint security, string? name);
    [LibraryImport("kernel32")] [return: MarshalAs(UnmanagedType.Bool)] private static partial bool SetInformationJobObject(nint job, int kind, ref Limits limits, int size);
    [LibraryImport("kernel32")] [return: MarshalAs(UnmanagedType.Bool)] private static partial bool AssignProcessToJobObject(nint job, nint process);
    [LibraryImport("kernel32")] [return: MarshalAs(UnmanagedType.Bool)] private static partial bool IsProcessInJob(nint process, nint job, [MarshalAs(UnmanagedType.Bool)] out bool yes);
    [LibraryImport("kernel32")] [return: MarshalAs(UnmanagedType.Bool)] private static partial bool CloseHandle(nint handle);
}
