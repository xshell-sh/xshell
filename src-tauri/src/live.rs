// Live state of agents running inside our terminals.
//
// Claude Code keeps `~/.claude/sessions/<pid>.json` for each running process with its current
// session id, cwd and status. We match it to a terminal by process ancestry, so it works under
// any host shell. Agents without such a file simply have no entry here.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Clone, Deserialize)]
pub struct LiveSession {
    pub pid: u32,
    #[serde(rename = "sessionId")]
    pub session_id: String,
    #[serde(default)]
    pub cwd: String,
    pub status: Option<String>,
    pub name: Option<String>,
}

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct LiveAgent {
    pub session_id: String,
    pub status: Option<String>,
    // Set only when the transcript is stored under `cwd`: a plain `cd` in a tool call does
    // not move the session, /cd does.
    pub project_path: Option<String>,
    pub name: Option<String>,
}

pub fn read_live_sessions(dir: &Path) -> Vec<LiveSession> {
    std::fs::read_dir(dir).into_iter().flatten().flatten()
        .filter(|e| e.path().extension().map_or(false, |ext| ext == "json"))
        .filter_map(|e| serde_json::from_str(&std::fs::read_to_string(e.path()).ok()?).ok())
        .collect()
}

pub fn process_parents() -> HashMap<u32, u32> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System};
    let Ok(mut system) = System::new() else { return HashMap::new() };
    system.refresh_processes_specifics(ProcessesToUpdate::All, true, ProcessRefreshKind::nothing());
    system.processes().iter().filter_map(|(pid, p)| Some((pid.as_u32(), p.parent()?.as_u32()))).collect()
}

// The session whose process is `root` or its closest descendant.
pub fn session_under<'a>(root: u32, parents: &HashMap<u32, u32>, sessions: &'a [LiveSession]) -> Option<&'a LiveSession> {
    // Bounded: reused pids can form a cycle.
    let depth = |pid: u32| std::iter::successors(Some(pid), |p| parents.get(p).copied()).take(32).position(|p| p == root);
    sessions.iter().filter_map(|s| Some((depth(s.pid)?, s))).min_by_key(|(d, _)| *d).map(|(_, s)| s)
}

pub fn live_agent(session: &LiveSession, projects_dir: &Path) -> LiveAgent {
    let transcript = projects_dir.join(crate::encode_project_name(&session.cwd)).join(format!("{}.jsonl", session.session_id));
    LiveAgent {
        session_id: session.session_id.clone(),
        status: session.status.clone(),
        project_path: transcript.exists().then(|| session.cwd.clone()),
        name: session.name.clone(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;

    fn session(pid: u32, id: &str, cwd: &str) -> LiveSession {
        LiveSession { pid, session_id: id.into(), cwd: cwd.into(), status: Some("busy".into()), name: None }
    }

    #[test]
    fn reads_session_files_and_skips_broken_ones() {
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("10.json"), r#"{"pid":10,"sessionId":"s","cwd":"/p","status":"waiting","extra":1}"#).unwrap();
        fs::write(dir.path().join("11.json"), "{half").unwrap();
        fs::write(dir.path().join("notes.txt"), "x").unwrap();
        let found = read_live_sessions(dir.path());
        assert_eq!(found.len(), 1);
        assert_eq!((found[0].session_id.as_str(), found[0].status.as_deref()), ("s", Some("waiting")));
    }

    #[test]
    fn finds_the_agent_started_by_the_terminals_shell() {
        // shell 1 -> node 2 -> claude 3; claude 9 belongs to another terminal.
        let parents = HashMap::from([(2, 1), (3, 2), (9, 8)]);
        let sessions = [session(9, "other", ""), session(3, "mine", "")];
        assert_eq!(session_under(1, &parents, &sessions).map(|s| s.session_id.as_str()), Some("mine"));
        assert!(session_under(7, &parents, &sessions).is_none());
    }

    #[test]
    fn prefers_the_outer_agent_over_one_it_spawned() {
        let parents = HashMap::from([(3, 1), (4, 3)]);
        let sessions = [session(4, "nested", ""), session(3, "outer", "")];
        assert_eq!(session_under(1, &parents, &sessions).map(|s| s.session_id.as_str()), Some("outer"));
    }

    #[test]
    fn a_cycle_from_reused_pids_ends() {
        let parents = HashMap::from([(3, 4), (4, 3)]);
        assert!(session_under(1, &parents, &[session(3, "s", "")]).is_none());
    }

    #[test]
    fn project_path_follows_only_a_moved_transcript() {
        let projects = tempfile::tempdir().unwrap();
        fs::create_dir(projects.path().join("-p-sub")).unwrap();
        fs::write(projects.path().join("-p-sub").join("s.jsonl"), "").unwrap();
        assert_eq!(live_agent(&session(1, "s", "/p/sub"), projects.path()).project_path.as_deref(), Some("/p/sub"));
        assert_eq!(live_agent(&session(1, "s", "/p/other"), projects.path()).project_path, None);
    }
}
