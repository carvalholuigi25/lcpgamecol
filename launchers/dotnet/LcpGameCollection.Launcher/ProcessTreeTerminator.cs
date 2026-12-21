using System;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;

namespace LcpGameCollection.Launcher;

internal static class ProcessTreeTerminator
{
    public static async Task StopAsync(Process process)
    {
        if (process.HasExited)
        {
            return;
        }

        if (OperatingSystem.IsWindows())
        {
            await StopWindowsProcessTreeAsync(process);
        }
        else
        {
            process.Kill(entireProcessTree: true);
        }

        await process.WaitForExitAsync();
    }

    private static async Task StopWindowsProcessTreeAsync(Process process)
    {
        var startInfo = new ProcessStartInfo
        {
            FileName = Path.Combine(Environment.SystemDirectory, "taskkill.exe"),
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        startInfo.ArgumentList.Add("/PID");
        startInfo.ArgumentList.Add(process.Id.ToString());
        startInfo.ArgumentList.Add("/T");
        startInfo.ArgumentList.Add("/F");

        using var taskkill = Process.Start(startInfo)
            ?? throw new InvalidOperationException("The Windows process-tree terminator did not start.");
        var outputTask = taskkill.StandardOutput.ReadToEndAsync();
        var errorTask = taskkill.StandardError.ReadToEndAsync();
        await taskkill.WaitForExitAsync();
        var output = await outputTask;
        var error = await errorTask;

        if (taskkill.ExitCode != 0 && !process.HasExited)
        {
            var detail = string.Join(" ", new[] { output.Trim(), error.Trim() }.Where(value => value.Length > 0));
            throw new InvalidOperationException(
                string.IsNullOrEmpty(detail)
                    ? $"taskkill failed with exit code {taskkill.ExitCode}."
                    : detail);
        }
    }
}
