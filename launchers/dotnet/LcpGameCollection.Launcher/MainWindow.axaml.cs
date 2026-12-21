using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Text.Json;
using System.Threading.Tasks;
using Avalonia;
using Avalonia.Controls;
using Avalonia.Interactivity;
using Avalonia.Media;
using Avalonia.Styling;
using Avalonia.Threading;

namespace LcpGameCollection.Launcher;

public partial class MainWindow : Window
{
    private readonly string? _repositoryRoot;
    private Process? _runningProcess;
    private IReadOnlyList<PackageScript> _scripts = [];
    private bool _stopRequested;

    public MainWindow()
    {
        InitializeComponent();

        _repositoryRoot = FindRepositoryRoot();
        RootPathText.Text = _repositoryRoot ?? "Project root not found. Run this launcher from the repository.";

        PackagePicker.SelectionChanged += (_, _) => LoadSelectedPackage();
        ScriptsList.SelectionChanged += (_, _) => UpdateSelectedScript();
        SearchBox.TextChanged += (_, _) => FilterScripts();
        ThemePicker.SelectionChanged += (_, _) => ApplyTheme();
        RefreshButton.Click += (_, _) => LoadSelectedPackage();
        RunButton.Click += async (_, _) => await RunSelectedScriptAsync();
        StopButton.Click += async (_, _) => await StopRunningProcessAsync();
        CheckUpdatesButton.Click += async (_, _) => await CheckForUpdatesAsync();

        ApplyTheme();
        LoadSelectedPackage();
    }

    private static string? FindRepositoryRoot()
    {
        var candidates = new[] { Environment.CurrentDirectory, AppContext.BaseDirectory };
        foreach (var candidate in candidates)
        {
            for (var directory = new DirectoryInfo(candidate); directory is not null; directory = directory.Parent)
            {
                if (File.Exists(Path.Combine(directory.FullName, "package.json"))
                    && File.Exists(Path.Combine(directory.FullName, "mobile", "package.json")))
                {
                    return directory.FullName;
                }
            }
        }

        return null;
    }

    private void LoadSelectedPackage()
    {
        if (_repositoryRoot is null)
        {
            SetStatus("Project root not found. Start the launcher from the repository or its subfolder.");
            RunButton.IsEnabled = false;
            return;
        }

        var packageDirectory = PackagePicker.SelectedIndex == 1
            ? Path.Combine(_repositoryRoot, "mobile")
            : _repositoryRoot;
        var packagePath = Path.Combine(packageDirectory, "package.json");

        try
        {
            using var document = JsonDocument.Parse(File.ReadAllText(packagePath));
            if (!document.RootElement.TryGetProperty("scripts", out var scripts)
                || scripts.ValueKind != JsonValueKind.Object)
            {
                throw new InvalidDataException($"No scripts object was found in {packagePath}.");
            }

            var entries = scripts.EnumerateObject().ToArray();
            if (entries.Any(script => script.Value.ValueKind != JsonValueKind.String))
            {
                throw new InvalidDataException($"Every script in {packagePath} must have a string command.");
            }

            _scripts = entries
                .Select(script => new PackageScript(script.Name, script.Value.GetString()!, packageDirectory))
                .OrderBy(script => script.Name, StringComparer.OrdinalIgnoreCase)
                .ToArray();
            FilterScripts();
            SetStatus($"Loaded {_scripts.Count} scripts from {packagePath}.");
        }
        catch (IOException ex)
        {
            ShowPackageError(ex.Message);
        }
        catch (UnauthorizedAccessException ex)
        {
            ShowPackageError(ex.Message);
        }
        catch (JsonException ex)
        {
            ShowPackageError($"Invalid JSON in {packagePath}: {ex.Message}");
        }
        catch (InvalidDataException ex)
        {
            ShowPackageError(ex.Message);
        }
    }

    private void FilterScripts()
    {
        var filter = SearchBox.Text?.Trim() ?? string.Empty;
        var visibleScripts = _scripts
            .Where(script => script.Name.Contains(filter, StringComparison.OrdinalIgnoreCase))
            .ToArray();
        ScriptsList.ItemsSource = visibleScripts;
        ScriptsList.SelectedItem = null;
        UpdateSelectedScript();
    }

    private void UpdateSelectedScript()
    {
        if (ScriptsList.SelectedItem is not PackageScript script)
        {
            SelectedScriptText.Text = "Choose a script to get started.";
            CommandText.Text = string.Empty;
            RunButton.IsEnabled = false;
            return;
        }

        SelectedScriptText.Text = $"{(PackagePicker.SelectedIndex == 1 ? "Mobile" : "Project")} - {script.Name}";
        CommandText.Text = $"{script.Command}\nWorking directory: {script.PackageDirectory}";
        RunButton.IsEnabled = _runningProcess is null;
    }

    private async Task RunSelectedScriptAsync()
    {
        if (ScriptsList.SelectedItem is not PackageScript script || _runningProcess is not null)
        {
            return;
        }

        if (!IsSafeScriptName(script.Name))
        {
            SetStatus($"Cannot run script name '{script.Name}': only letters, numbers, ':', '_' and '-' are supported.");
            return;
        }

        OutputBox.Clear();
        _stopRequested = false;
        SetStatus($"Running npm run {script.Name}...");
        var startInfo = CreateNpmStartInfo(script.PackageDirectory, script.Name);
        var process = new Process { StartInfo = startInfo, EnableRaisingEvents = true };

        try
        {
            if (!process.Start())
            {
                throw new InvalidOperationException("The npm process did not start.");
            }

            _runningProcess = process;
            RunButton.IsEnabled = false;
            StopButton.IsEnabled = true;
            var outputTask = PumpOutputAsync(process.StandardOutput);
            var errorTask = PumpOutputAsync(process.StandardError);
            await process.WaitForExitAsync();
            await Task.WhenAll(outputTask, errorTask);

            SetStatus(_stopRequested
                ? "Command stopped."
                : process.ExitCode == 0
                    ? $"Completed successfully (exit code {process.ExitCode})."
                    : $"Command failed (exit code {process.ExitCode}).");
        }
        catch (IOException ex)
        {
            SetStatus($"Could not read command output: {ex.Message}");
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            SetStatus($"Could not start npm: {ex.Message}");
        }
        catch (InvalidOperationException ex)
        {
            SetStatus(ex.Message);
        }
        finally
        {
            if (ReferenceEquals(_runningProcess, process))
            {
                _runningProcess = null;
                _stopRequested = false;
                StopButton.IsEnabled = false;
                UpdateSelectedScript();
            }

            process.Dispose();
        }
    }

    private static ProcessStartInfo CreateNpmStartInfo(string workingDirectory, string scriptName)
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
            startInfo.ArgumentList.Add("/c");
            startInfo.ArgumentList.Add($"npm run {scriptName}");
        }
        else
        {
            startInfo.FileName = "npm";
            startInfo.ArgumentList.Add("run");
            startInfo.ArgumentList.Add(scriptName);
        }

        return startInfo;
    }

    private async Task PumpOutputAsync(StreamReader reader)
    {
        while (await reader.ReadLineAsync() is { } line)
        {
            Dispatcher.UIThread.Post(() =>
            {
                OutputBox.Text += line + Environment.NewLine;
                OutputBox.CaretIndex = OutputBox.Text?.Length ?? 0;
            });
        }
    }

    private async Task StopRunningProcessAsync()
    {
        if (_runningProcess is not { HasExited: false } process || _stopRequested)
        {
            return;
        }

        _stopRequested = true;
        StopButton.IsEnabled = false;
        SetStatus("Stopping command and child processes...");
        try
        {
            await ProcessTreeTerminator.StopAsync(process);
        }
        catch (InvalidOperationException ex)
        {
            _stopRequested = false;
            StopButton.IsEnabled = true;
            SetStatus($"Could not stop command: {ex.Message}");
        }
        catch (IOException ex)
        {
            _stopRequested = false;
            StopButton.IsEnabled = true;
            SetStatus($"Could not stop command: {ex.Message}");
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            _stopRequested = false;
            StopButton.IsEnabled = true;
            SetStatus($"Could not stop command: {ex.Message}");
        }
    }

    private async Task CheckForUpdatesAsync()
    {
        if (_repositoryRoot is null)
        {
            SetStatus("Project root not found.");
            return;
        }

        CheckUpdatesButton.IsEnabled = false;
        SetStatus("Checking Git remote for project updates...");
        try
        {
            var upstream = await RunGitAsync(_repositoryRoot, "rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}");
            if (upstream.ExitCode != 0)
            {
                SetStatus($"No upstream branch is configured. {upstream.StandardError.Trim()}");
                return;
            }

            var fetch = await RunGitAsync(_repositoryRoot, "fetch", "--quiet");
            if (fetch.ExitCode != 0)
            {
                SetStatus($"Could not fetch project updates: {fetch.StandardError.Trim()}");
                return;
            }

            var count = await RunGitAsync(_repositoryRoot, "rev-list", "--count", $"HEAD..{upstream.StandardOutput.Trim()}");
            if (count.ExitCode != 0 || !int.TryParse(count.StandardOutput.Trim(), out var incoming))
            {
                SetStatus($"Could not compare the local branch with {upstream.StandardOutput.Trim()}: {count.StandardError.Trim()}");
                return;
            }

            var aheadCount = await RunGitAsync(_repositoryRoot, "rev-list", "--count", $"{upstream.StandardOutput.Trim()}..HEAD");
            if (aheadCount.ExitCode != 0 || !int.TryParse(aheadCount.StandardOutput.Trim(), out var ahead))
            {
                SetStatus($"Could not compare the local branch with {upstream.StandardOutput.Trim()}: {aheadCount.StandardError.Trim()}");
                return;
            }

            var result = (incoming, ahead) switch
            {
                (0, 0) => "The current branch matches its Git remote.",
                (> 0, 0) => $"{incoming} incoming commit(s) are available.",
                (0, > 0) => "There are no incoming commits; the local branch is ahead of its remote.",
                _ => $"The branch has diverged: {incoming} incoming and {ahead} local-only commit(s).",
            };
            SetStatus($"{result} The launcher did not change your working tree.");
        }
        catch (System.ComponentModel.Win32Exception ex)
        {
            SetStatus($"Could not run Git: {ex.Message}");
        }
        catch (InvalidOperationException ex)
        {
            SetStatus(ex.Message);
        }
        finally
        {
            CheckUpdatesButton.IsEnabled = true;
        }
    }

    private static async Task<CommandResult> RunGitAsync(string workingDirectory, params string[] arguments)
    {
        var startInfo = new ProcessStartInfo
        {
            FileName = "git",
            WorkingDirectory = workingDirectory,
            UseShellExecute = false,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            CreateNoWindow = true,
        };
        startInfo.Environment["GIT_TERMINAL_PROMPT"] = "0";
        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }

        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException("The Git process did not start.");
        var outputTask = process.StandardOutput.ReadToEndAsync();
        var errorTask = process.StandardError.ReadToEndAsync();
        await process.WaitForExitAsync();
        return new CommandResult(process.ExitCode, await outputTask, await errorTask);
    }

    private void ApplyTheme()
    {
        var theme = (ThemePicker.SelectedItem as ComboBoxItem)?.Content?.ToString() ?? "Auto";
        var isDark = theme switch
        {
            "Dark" => true,
            "Auto" => DateTime.Now.Hour < 7 || DateTime.Now.Hour >= 19,
            _ => false,
        };

        if (Application.Current is { } application)
        {
            application.RequestedThemeVariant = isDark ? ThemeVariant.Dark : ThemeVariant.Light;
        }

        var glass = theme == "Liquid Glass";
        GlassBackdrop.IsVisible = glass;
        HeaderGlass.IsVisible = ScriptsGlass.IsVisible = DetailsGlass.IsVisible = CommandGlass.IsVisible =
            FooterGlass.IsVisible = glass;

        if (glass)
        {
            Background = ThemeRoot.Background = null;
            Header.Background = Footer.Background = null;
            ScriptsPanel.Background = DetailsPanel.Background = null;
            CommandCard.Background = OutputBox.Background = null;
            return;
        }

        Background = Brush("#F3F5F8");
        ThemeRoot.Background = Brush(theme switch
        {
            "Dark" => "#171A21",
            "Auto" when isDark => "#171A21",
            _ => "#F3F5F8",
        });
        Header.Background = Footer.Background = Brush(isDark ? "#222630" : "#FFFFFF");
        ScriptsPanel.Background = DetailsPanel.Background = Brush(isDark ? "#222630" : "#FFFFFF");
        CommandCard.Background = OutputBox.Background = Brush(isDark ? "#171A21" : "#F3F5F8");
    }

    private static IBrush Brush(string color) => new SolidColorBrush(Color.Parse(color));

    private static bool IsSafeScriptName(string name) =>
        name.Length > 0 && name.All(character =>
            char.IsAsciiLetterOrDigit(character) || character is ':' or '_' or '-' or '.' or '@');

    private void ShowPackageError(string message)
    {
        _scripts = [];
        ScriptsList.ItemsSource = null;
        UpdateSelectedScript();
        SetStatus($"Could not load package scripts: {message}");
    }

    private void SetStatus(string message) => StatusText.Text = message;

    private sealed record CommandResult(int ExitCode, string StandardOutput, string StandardError);
}

public sealed record PackageScript(string Name, string Command, string PackageDirectory);
