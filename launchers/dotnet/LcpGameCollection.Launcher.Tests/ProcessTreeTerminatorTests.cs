using System.Diagnostics;
using System.Text.Json;
using LcpGameCollection.Launcher;

namespace LcpGameCollection.Launcher.Tests;

public sealed class ProcessTreeTerminatorTests
{
    [Fact]
    public async Task StopAsyncTerminatesWatchScriptAndClosesInheritedOutput()
    {
        var packageDirectory = Path.Combine(
            Path.GetTempPath(),
            $"lcpgamecol-launcher-test-{Guid.NewGuid():N}");
        Directory.CreateDirectory(packageDirectory);
        await File.WriteAllTextAsync(
            Path.Combine(packageDirectory, "package.json"),
            JsonSerializer.Serialize(new
            {
                name = "launcher-process-test",
                version = "1.0.0",
                scripts = new Dictionary<string, string>
                {
                    ["watch"] = "node -e \"setInterval(() => console.log('watcher-ready'), 1000)\"",
                },
            }));

        using var process = new Process
        {
            StartInfo = CreateNpmStartInfo(packageDirectory),
        };

        try
        {
            Assert.True(process.Start());

            var errorOutputTask = process.StandardError.ReadToEndAsync();
            var outputLines = new List<string>();
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(20));
            string? line;
            do
            {
                line = await process.StandardOutput.ReadLineAsync(timeout.Token);
                if (line is not null)
                {
                    outputLines.Add(line);
                }
            }
            while (line is not null && !line.Contains("watcher-ready", StringComparison.Ordinal));

            Assert.Contains(outputLines, output => output.Contains("watcher-ready", StringComparison.Ordinal));

            var remainingOutputTask = process.StandardOutput.ReadToEndAsync();
            await ProcessTreeTerminator.StopAsync(process).WaitAsync(TimeSpan.FromSeconds(10));
            await Task.WhenAll(remainingOutputTask, errorOutputTask).WaitAsync(TimeSpan.FromSeconds(10));

            Assert.True(process.HasExited);
        }
        finally
        {
            if (!process.HasExited)
            {
                await ProcessTreeTerminator.StopAsync(process);
            }

            Directory.Delete(packageDirectory, recursive: true);
        }
    }

    private static ProcessStartInfo CreateNpmStartInfo(string workingDirectory)
    {
        var startInfo = new ProcessStartInfo
        {
            WorkingDirectory = workingDirectory,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };

        if (OperatingSystem.IsWindows())
        {
            startInfo.FileName = "cmd.exe";
            startInfo.ArgumentList.Add("/d");
            startInfo.ArgumentList.Add("/s");
            startInfo.ArgumentList.Add("/c");
            startInfo.ArgumentList.Add("npm run watch");
        }
        else
        {
            startInfo.FileName = "npm";
            startInfo.ArgumentList.Add("run");
            startInfo.ArgumentList.Add("watch");
        }

        return startInfo;
    }
}
