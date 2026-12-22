//! Topic name / filter validation and wildcard matching.

use super::MAX_STR;

/// Why a topic name can't be published to, or None when it can.
pub fn topic_name_problem(t: &str) -> Option<&'static str> {
    if t.is_empty() {
        Some("The topic is empty")
    } else if t.contains(['+', '#']) {
        Some("A topic you publish to can't hold the wildcards + or #")
    } else if t.contains('\0') {
        Some("The topic holds a null character")
    } else if t.len() > u16::MAX as usize {
        Some("The topic is longer than 65 535 bytes")
    } else {
        None
    }
}

/// Why a topic filter can't be subscribed to, or None when it can.
pub fn topic_filter_problem(f: &str) -> Option<String> {
    if f.is_empty() {
        return Some("The topic filter is empty".into());
    }
    if f.len() > MAX_STR {
        return Some("The topic filter is longer than 65 535 bytes".into());
    }
    if f.contains('\0') {
        return Some("The topic filter holds a null character".into());
    }
    let shared = f.strip_prefix("$share/");
    let body = match shared {
        Some(rest) => {
            let Some((group, filter)) = rest.split_once('/') else {
                return Some("A shared subscription reads $share/<group>/<filter>".into());
            };
            if group.is_empty() || group.contains(['+', '#']) {
                return Some("The share group name can't be empty or hold + or #".into());
            }
            if filter.is_empty() {
                return Some("A shared subscription reads $share/<group>/<filter>".into());
            }
            filter
        }
        None => f,
    };
    let levels: Vec<&str> = body.split('/').collect();
    for (i, l) in levels.iter().enumerate() {
        if l.contains('#') && (*l != "#" || i != levels.len() - 1) {
            return Some("# must be a whole level and the last one, e.g. sensors/#".into());
        }
        if l.contains('+') && *l != "+" {
            return Some("+ must be a whole level, e.g. sensors/+/temp".into());
        }
    }
    None
}

#[cfg(test)]
/// Whether a topic name matches a filter (the part after $share/<group>/ for a shared one).
/// Wildcards at the first level don't match topics that start with $ (MQTT 4.7.2).
pub fn matches(filter: &str, topic: &str) -> bool {
    let filter = match filter.strip_prefix("$share/") {
        Some(rest) => rest.split_once('/').map(|(_, f)| f).unwrap_or(""),
        None => filter,
    };
    if topic.starts_with('$') && (filter.starts_with('+') || filter.starts_with('#')) {
        return false;
    }
    let mut f = filter.split('/');
    let mut t = topic.split('/');
    loop {
        match (f.next(), t.next()) {
            (Some("#"), _) => return true,
            (Some("+"), Some(_)) => {}
            (Some(a), Some(b)) if a == b => {}
            (None, None) => return true,
            _ => return false,
        }
    }
}
