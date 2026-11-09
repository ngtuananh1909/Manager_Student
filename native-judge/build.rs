use std::env;
use std::fs;
use std::path::PathBuf;
use std::process::Command;

fn main() {
    let target = env::var("TARGET").unwrap_or_default();
    if target.contains("windows-gnu") {
        let manifest_dir = PathBuf::from(env::var("CARGO_MANIFEST_DIR").unwrap());
        let node_lib_dir = manifest_dir.join("node_lib");
        let _ = fs::create_dir_all(&node_lib_dir);
        let libnode_dll = node_lib_dir.join("libnode.dll");

        if !libnode_dll.exists() {
            // Locate node.exe
            let mut found_node: Option<PathBuf> = None;
            if let Ok(out) = Command::new("where.exe").arg("node.exe").output() {
                if out.status.success() {
                    let text = String::from_utf8_lossy(&out.stdout);
                    for line in text.lines() {
                        let p = PathBuf::from(line.trim());
                        if p.exists() {
                            found_node = Some(p);
                            break;
                        }
                    }
                }
            }
            if found_node.is_none() {
                let default_node = PathBuf::from(r"C:\Program Files\nodejs\node.exe");
                if default_node.exists() {
                    found_node = Some(default_node);
                }
            }

            if let Some(node_exe) = found_node {
                let _ = fs::copy(&node_exe, &libnode_dll);
            }
        }

        if libnode_dll.exists() {
            env::set_var("LIBNODE_PATH", &node_lib_dir);
            println!("cargo:rustc-link-search=native={}", node_lib_dir.display());
            println!("cargo:rustc-link-lib=node");
        }
    }

    napi_build::setup();
}
