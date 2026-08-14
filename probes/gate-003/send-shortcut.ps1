param([Parameter(Mandatory = $true)][int]$BrowserProcessId)

Add-Type @"
using System;
using System.Runtime.InteropServices;

public static class AutoFillPageNativeShortcut
{
    [DllImport("user32.dll")]
    private static extern void keybd_event(byte virtualKey, byte scanCode, uint flags, UIntPtr extraInfo);

    [DllImport("user32.dll")]
    private static extern bool SetForegroundWindow(IntPtr window);

    [DllImport("user32.dll")]
    private static extern bool ShowWindow(IntPtr window, int command);

    [DllImport("user32.dll")]
    private static extern IntPtr GetForegroundWindow();

    [DllImport("user32.dll")]
    private static extern uint GetWindowThreadProcessId(IntPtr window, IntPtr processId);

    [DllImport("kernel32.dll")]
    private static extern uint GetCurrentThreadId();

    [DllImport("user32.dll")]
    private static extern bool AttachThreadInput(uint first, uint second, bool attach);

    [DllImport("user32.dll")]
    private static extern bool BringWindowToTop(IntPtr window);

    [DllImport("user32.dll")]
    private static extern IntPtr SetFocus(IntPtr window);

    private const uint KeyUp = 0x0002;

    public static void FocusAndSend(IntPtr window)
    {
        IntPtr foreground = GetForegroundWindow();
        uint foregroundThread = GetWindowThreadProcessId(foreground, IntPtr.Zero);
        uint currentThread = GetCurrentThreadId();
        bool attached = foregroundThread != 0 && foregroundThread != currentThread &&
            AttachThreadInput(currentThread, foregroundThread, true);
        ShowWindow(window, 9);
        SetForegroundWindow(window);
        BringWindowToTop(window);
        SetFocus(window);
        System.Threading.Thread.Sleep(150);
        keybd_event(0x11, 0, 0, UIntPtr.Zero);
        keybd_event(0x10, 0, 0, UIntPtr.Zero);
        keybd_event(0x59, 0, 0, UIntPtr.Zero);
        keybd_event(0x59, 0, KeyUp, UIntPtr.Zero);
        keybd_event(0x10, 0, KeyUp, UIntPtr.Zero);
        keybd_event(0x11, 0, KeyUp, UIntPtr.Zero);
        if (attached) AttachThreadInput(currentThread, foregroundThread, false);
    }
}
"@

$process = Get-Process -Id $BrowserProcessId
if ($process.MainWindowHandle -eq [IntPtr]::Zero) {
    throw "Browser process has no main window"
}
$shell = New-Object -ComObject WScript.Shell
if (-not $shell.AppActivate($BrowserProcessId)) {
    throw "Could not activate the browser window"
}
[AutoFillPageNativeShortcut]::FocusAndSend($process.MainWindowHandle)
