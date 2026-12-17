use super::{MockExample, MockRoute};

// ---------- matching ----------

/// Path segments without the query and one trailing slash; "/" has none.
fn segments(path: &str) -> Vec<&str> {
    let path = path.split(['?', '#']).next().unwrap_or("");
    let path = path.strip_prefix('/').unwrap_or(path);
    let path = path.strip_suffix('/').unwrap_or(path);
    if path.is_empty() {
        Vec::new()
    } else {
        path.split('/').collect()
    }
}

/// How many static segments matched, or None when the path doesn't fit the route.
fn path_score(route: &[&str], request: &[&str]) -> Option<usize> {
    if route.len() != request.len() {
        return None;
    }
    let mut score = 0;
    for (r, q) in route.iter().zip(request) {
        if r.len() > 1 && r.starts_with(':') {
            if q.is_empty() {
                return None;
            }
        } else if r == q {
            score += 1;
        } else {
            return None;
        }
    }
    Some(score)
}

/// The route a request goes to: most static segments wins, then the earlier route.
/// Disabled routes are returned too, so the caller can tell "off" from "miss".
pub(crate) fn match_route<'a>(
    routes: &'a [MockRoute],
    method: &str,
    path: &str,
    operation: Option<&str>,
) -> Option<&'a MockRoute> {
    let request = segments(path);
    let mut best: Option<(&MockRoute, usize)> = None;
    for route in routes {
        if !route.method.eq_ignore_ascii_case(method) {
            continue;
        }
        let own = segments(&route.path);
        let Some(score) = path_score(&own, &request) else {
            continue;
        };
        if let Some(op) = route.operation.as_deref() {
            let fits = match operation {
                Some(sent) => sent == op,
                // no operationName: only when nothing else shares this method and path
                None => {
                    routes
                        .iter()
                        .filter(|r| {
                            r.method.eq_ignore_ascii_case(&route.method) && segments(&r.path) == own
                        })
                        .count()
                        == 1
                }
            };
            if !fits {
                continue;
            }
        }
        if best.is_none_or(|(_, s)| score > s) {
            best = Some((route, score));
        }
    }
    best.map(|(r, _)| r)
}

/// The example a route answers with: the one the header names (case-insensitive), else its pick,
/// else the first. The bool is true when the header chose it.
pub(crate) fn choose_example<'a>(
    route: &'a MockRoute,
    header: Option<&str>,
) -> Option<(&'a MockExample, bool)> {
    if let Some(name) = header.map(str::trim).filter(|n| !n.is_empty()) {
        if let Some(ex) = route
            .examples
            .iter()
            .find(|e| e.name.trim().eq_ignore_ascii_case(name))
        {
            return Some((ex, true));
        }
    }
    route
        .examples
        .get(route.pick)
        .or_else(|| route.examples.first())
        .map(|e| (e, false))
}

/// GraphQL operationName from a JSON body, or from the query string of a GET.
pub(super) fn operation_name(body: &[u8], query: Option<&str>) -> Option<String> {
    if let Ok(serde_json::Value::Object(map)) = serde_json::from_slice::<serde_json::Value>(body) {
        if let Some(serde_json::Value::String(op)) = map.get("operationName") {
            if !op.is_empty() {
                return Some(op.clone());
            }
        }
    }
    query?
        .split('&')
        .filter_map(|kv| kv.split_once('='))
        .find(|(k, _)| *k == "operationName")
        .map(|(_, v)| v.to_string())
        .filter(|v| !v.is_empty())
}
