use serde_json::Value;
use std::env;
use std::fs;
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::{self, Command, Output};

struct PackageScript {
    name: String,
    command: String,
}

fn main() {
    if let Err(error) = run() {
        eprintln!("Launcher error: {error}");
        process::exit(1);
    }
}

fn run() -> Result<(), String> {
    let root = find_repository_root().ok_or_else(|| {
        "could not find the repository root; start the launcher from the project directory".to_string()
    })?;
    let root_scripts = load_scripts(&root.join("package.json"))?;
    let mobile_directory = root.join("mobile");
    let mobile_scripts = load_scripts(&mobile_directory.join("package.json"))?;

    loop {
        println!("\nLCP Game Collection Launcher");
        println!("Project root: {}", root.display());
        println!("1. Project scripts");
        println!("2. Mobile scripts");
        println!("3. Check project updates");
        println!("4. Quit");

        let selection = prompt("Choose an option: ")?;
        match selection.as_str() {
            "1" => choose_and_run(&root, &root_scripts)?,
            "2" => choose_and_run(&mobile_directory, &mobile_scripts)?,
            "3" => check_for_updates(&root),
            "4" | "q" | "quit" => break,
            _ => println!("Choose 1, 2, 3, or 4."),
        }
    }

    Ok(())
}

fn find_repository_root() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(current_directory) = env::current_dir() {
        candidates.push(current_directory);
    }
    if let Ok(executable) = env::current_exe() {
        if let Some(directory) = executable.parent() {
            candidates.push(directory.to_path_buf());
        }
    }

    for candidate in candidates {
        for directory in candidate.ancestors() {
            if directory.join("package.json").is_file()
                && directory.join("mobile").join("package.json").is_file()
            {
                return Some(directory.to_path_buf());
            }
        }
    }

    None
}

fn load_scripts(package_path: &Path) -> Result<Vec<PackageScript>, String> {
    let source = fs::read_to_string(package_path)
        .map_err(|error| format!("could not read {}: {error}", package_path.display()))?;
    let manifest: Value = serde_json::from_str(&source)
        .map_err(|error| format!("invalid JSON in {}: {error}", package_path.display()))?;
    let scripts = manifest
        .get("scripts")
        .and_then(Value::as_object)
        .ok_or_else(|| format!("no scripts object found in {}", package_path.display()))?;

    let mut result = Vec::with_capacity(scripts.len());
    for (name, command) in scripts {
        let command = command
            .as_str()
            .ok_or_else(|| format!("script {name:?} in {} must be a string", package_path.display()))?;
        result.push(PackageScript {
            name: name.clone(),
            command: command.to_string(),
        });
    }
    result.sort_by(|left, right| left.name.cmp(&right.name));
    Ok(result)
}

fn choose_and_run(directory: &Path, scripts: &[PackageScript]) -> Result<(), String> {
    let visible_scripts = scripts
        .iter()
        .enumerate()
        .map(|(index, script)| (index + 1, script))
        .collect::<Vec<_>>();

    for (number, script) in &visible_scripts {
        println!("{number:>3}. {}  ({})", script.name, script.command);
    }
    println!("  b. Back");

    let selection = prompt("Choose a script: ")?;
    if selection.eq_ignore_ascii_case("b") {
        return Ok(());
    }

    let Ok(number) = selection.parse::<usize>() else {
        println!("Enter a listed number or b to return.");
        return Ok(());
    };
    let Some((_, script)) = visible_scripts.iter().find(|(index, _)| *index == number) else {
        println!("That script number is not in the list.");
        return Ok(());
    };

    if !is_safe_script_name(&script.name) {
        return Err(format!(
            "refusing to pass unsupported script name {:?} through the Windows command shell",
            script.name
        ));
    }

    println!("\nRunning npm run {} in {}", script.name, directory.display());
    let status = if cfg!(windows) {
        Command::new("cmd.exe")
            .args(["/D", "/C"])
            .arg(format!("npm run {}", script.name))
            .current_dir(directory)
            .status()
    } else {
        Command::new("npm")
            .args(["run", &script.name])
            .current_dir(directory)
            .status()
    }
    .map_err(|error| format!("could not start npm: {error}"))?;

    println!("Command finished with {status}.");
    Ok(())
}

fn is_safe_script_name(name: &str) -> bool {
    !name.is_empty()
        && name
            .chars()
            .all(|character| {
                character.is_ascii_alphanumeric()
                    || matches!(character, ':' | '_' | '-' | '.' | '@')
            })
}

fn check_for_updates(root: &Path) {
    println!("Fetching the current branch's Git remote...");
    let upstream = match git_output(root, &["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"]) {
        Ok(output) if output.status.success() => {
            String::from_utf8_lossy(&output.stdout).trim().to_string()
        }
        Ok(output) => {
            print_git_error("No upstream branch is configured.", &output);
            return;
        }
        Err(error) => {
            println!("{error}");
            return;
        }
    };

    match git_output(root, &["fetch", "--quiet"]) {
        Ok(output) if output.status.success() => {}
        Ok(output) => {
            print_git_error("Could not fetch project updates.", &output);
            return;
        }
        Err(error) => {
            println!("{error}");
            return;
        }
    }

    let range = format!("HEAD..{upstream}");
    match git_output(root, &["rev-list", "--count", &range]) {
        Ok(output) if output.status.success() => {
            let count = String::from_utf8_lossy(&output.stdout).trim().to_string();
            match count.parse::<u64>() {
                Ok(incoming) => {
                    let ahead_range = format!("{upstream}..HEAD");
                    match git_output(root, &["rev-list", "--count", &ahead_range]) {
                        Ok(ahead_output) if ahead_output.status.success() => {
                            let ahead_count =
                                String::from_utf8_lossy(&ahead_output.stdout).trim().to_string();
                            match ahead_count.parse::<u64>() {
                                Ok(ahead) => {
                                    let result = match (incoming, ahead) {
                                        (0, 0) => {
                                            "The current branch matches its Git remote.".to_string()
                                        }
                                        (incoming, 0) => {
                                            format!("{incoming} incoming commit(s) are available.")
                                        }
                                        (0, _) => "There are no incoming commits; the local branch is ahead of its remote.".to_string(),
                                        (incoming, ahead) => format!(
                                            "The branch has diverged: {incoming} incoming and {ahead} local-only commit(s)."
                                        ),
                                    };
                                    println!(
                                        "{result} The launcher did not change your working tree."
                                    );
                                }
                                Err(error) => {
                                    println!("Could not parse Git's local commit count: {error}")
                                }
                            }
                        }
                        Ok(output) => {
                            print_git_error("Could not compare local commits with the remote.", &output)
                        }
                        Err(error) => println!("{error}"),
                    }
                }
                Err(error) => println!("Could not parse Git's incoming commit count: {error}"),
            }
        }
        Ok(output) => print_git_error("Could not compare the local branch with its remote.", &output),
        Err(error) => println!("{error}"),
    }
}

fn git_output(root: &Path, arguments: &[&str]) -> Result<Output, String> {
    Command::new("git")
        .args(arguments)
        .current_dir(root)
        .env("GIT_TERMINAL_PROMPT", "0")
        .output()
        .map_err(|error| format!("could not run Git: {error}"))
}

fn print_git_error(message: &str, output: &Output) {
    let stderr = String::from_utf8_lossy(&output.stderr);
    if stderr.trim().is_empty() {
        println!("{message}");
    } else {
        println!("{message} {}", stderr.trim());
    }
}

fn prompt(message: &str) -> Result<String, String> {
    print!("{message}");
    io::stdout()
        .flush()
        .map_err(|error| format!("could not flush the prompt: {error}"))?;

    let mut input = String::new();
    let bytes_read = io::stdin()
        .read_line(&mut input)
        .map_err(|error| format!("could not read input: {error}"))?;
    if bytes_read == 0 {
        return Err("input ended; exiting launcher".to_string());
    }
    Ok(input.trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loads_project_and_mobile_script_manifests() {
        let repository = Path::new(env!("CARGO_MANIFEST_DIR")).join("../..");
        let project_scripts = load_scripts(&repository.join("package.json")).unwrap();
        let mobile_scripts = load_scripts(&repository.join("mobile/package.json")).unwrap();

        assert!(project_scripts.iter().any(|script| script.name == "start"));
        assert!(
            project_scripts
                .iter()
                .any(|script| script.name == "mobile:web")
        );
        assert!(mobile_scripts.iter().any(|script| script.name == "android"));
        assert!(mobile_scripts.iter().any(|script| script.name == "web"));
    }

    #[test]
    fn rejects_script_names_unsafe_for_the_windows_shell() {
        assert!(is_safe_script_name("mobile:android:apk"));
        assert!(!is_safe_script_name("start & whoami"));
    }
}
