//! Running connections shared by the streaming protocols (WebSocket, Socket.IO, MQTT, Kafka,
//! Pub/Sub): each one is reached by client id through its command queue.
//! Also provides `Registry<V>`, a token-guarded map for in-flight requests/grants (HTTP, OAuth)
//! that prevents ABA races when a finishing task drops its guard after a newer task reused the id.

use std::{
    collections::HashMap,
    sync::{
        atomic::{AtomicU64, Ordering},
        Mutex,
    },
    time::Instant,
};

use base64::Engine;
use tokio::sync::mpsc;

/// A protocol's command queue entry that can ask the connection to close.
pub(crate) trait Cmd {
    fn close() -> Self;
    fn is_close(&self) -> bool;
}

/// Running connections by client id, each reached through its command queue.
pub(crate) struct Conns<C> {
    map: Mutex<HashMap<String, (u64, mpsc::Sender<C>)>>,
    next: AtomicU64,
}

impl<C> Default for Conns<C> {
    fn default() -> Self {
        Self {
            map: Mutex::new(HashMap::new()),
            next: AtomicU64::new(1),
        }
    }
}

impl<C> Conns<C> {
    /// Registers a connection; it is removed when the guard drops, however the connection ends,
    /// unless a newer connection has already replaced it under the same id.
    pub(crate) fn open(&self, id: &str) -> Result<(mpsc::Receiver<C>, ConnGuard<'_, C>), String> {
        let token = self.next.fetch_add(1, Ordering::Relaxed);
        let (tx, rx) = mpsc::channel::<C>(64);
        self.map
            .lock()
            .map_err(|e| e.to_string())?
            .insert(id.to_string(), (token, tx));
        Ok((
            rx,
            ConnGuard {
                conns: self,
                id: id.to_string(),
                token,
            },
        ))
    }

    pub(crate) fn get(&self, id: &str) -> Option<mpsc::Sender<C>> {
        self.map.lock().ok()?.get(id).map(|(_, tx)| tx.clone())
    }

    /// Hands one command to a running connection.
    pub(crate) async fn send(&self, id: &str, cmd: C) -> Result<(), String> {
        let tx = self.get(id).ok_or("The connection is closed")?;
        tx.send(cmd)
            .await
            .map_err(|_| "The connection is closed".to_string())
    }
}

impl<C: Cmd> Conns<C> {
    /// Disconnect, or stop a connect still running. A connection already gone is not an error.
    pub(crate) async fn close(&self, id: &str) -> Result<(), String> {
        if let Some(tx) = self.get(id) {
            let _ = tx.send(C::close()).await;
        }
        Ok(())
    }
}

pub(crate) struct ConnGuard<'a, C> {
    conns: &'a Conns<C>,
    id: String,
    token: u64,
}

impl<C> Drop for ConnGuard<'_, C> {
    fn drop(&mut self) {
        if let Ok(mut map) = self.conns.map.lock() {
            if map.get(&self.id).is_some_and(|(tok, _)| *tok == self.token) {
                map.remove(&self.id);
            }
        }
    }
}

/// Keyed registry of in-flight items (HTTP requests, OAuth grants) with monotonic tokens so a
/// finishing task never removes a newer entry that reused the same id.
pub(crate) struct Registry<V> {
    map: Mutex<HashMap<String, (u64, V)>>,
    next: AtomicU64,
}

impl<V> Default for Registry<V> {
    fn default() -> Self {
        Self {
            map: Mutex::new(HashMap::new()),
            next: AtomicU64::new(1),
        }
    }
}

impl<V> Registry<V> {
    /// Inserts `val` under `id`, returning any displaced previous value alongside a guard that
    /// removes this entry on drop only if its token is still active.
    pub(crate) fn insert(
        &self,
        id: String,
        val: V,
    ) -> Result<(Option<V>, RegGuard<'_, V>), String> {
        let token = self.next.fetch_add(1, Ordering::Relaxed);
        let prev = self
            .map
            .lock()
            .map_err(|e| e.to_string())?
            .insert(id.clone(), (token, val))
            .map(|(_, v)| v);
        Ok((
            prev,
            RegGuard {
                reg: self,
                id,
                token,
            },
        ))
    }

    /// Runs `f` with a shared reference to the current value for `id`, if present.
    pub(crate) fn with<R>(&self, id: &str, f: impl FnOnce(&V) -> R) -> Result<Option<R>, String> {
        let map = self.map.lock().map_err(|e| e.to_string())?;
        Ok(map.get(id).map(|(_, v)| f(v)))
    }
}

pub(crate) struct RegGuard<'a, V> {
    reg: &'a Registry<V>,
    id: String,
    token: u64,
}

impl<V> RegGuard<'_, V> {
    /// Mutates this guard's entry in place only if it is still the active entry for its id.
    pub(crate) fn update(&self, f: impl FnOnce(&mut V)) {
        if let Ok(mut map) = self.reg.map.lock() {
            if let Some((tok, v)) = map.get_mut(&self.id) {
                if *tok == self.token {
                    f(v);
                }
            }
        }
    }
}

impl<V> Drop for RegGuard<'_, V> {
    fn drop(&mut self) {
        if let Ok(mut map) = self.reg.map.lock() {
            if map.get(&self.id).is_some_and(|(tok, _)| *tok == self.token) {
                map.remove(&self.id);
            }
        }
    }
}

/// Result of racing a connect future against a close command on the session channel.
#[allow(dead_code)]
pub(crate) enum ConnectOutcome<T, E> {
    Ready(T),
    Failed(E),
    Cancelled,
}

/// Races `fut` against `until_close(rx)`, returning the outcome and elapsed milliseconds.
#[allow(dead_code)]
pub(crate) async fn connect_with_cancel<C, T, E, F>(
    rx: &mut mpsc::Receiver<C>,
    fut: F,
) -> (ConnectOutcome<T, E>, u64)
where
    C: Cmd,
    F: std::future::Future<Output = Result<T, E>>,
{
    let started = Instant::now();
    let outcome = tokio::select! {
        res = fut => match res {
            Ok(v) => ConnectOutcome::Ready(v),
            Err(e) => ConnectOutcome::Failed(e),
        },
        _ = until_close(rx) => ConnectOutcome::Cancelled,
    };
    (outcome, started.elapsed().as_millis() as u64)
}

/// Resolves when a close arrives or every sender is gone. While connecting, anything else sent
/// has nowhere to go and is dropped.
pub(crate) async fn until_close<C: Cmd>(rx: &mut mpsc::Receiver<C>) {
    while let Some(cmd) = rx.recv().await {
        if cmd.is_close() {
            return;
        }
    }
}

/// Bytes as text when they are UTF-8, else base64 (and true).
pub(crate) fn text_or_b64(bytes: &[u8]) -> (String, bool) {
    match std::str::from_utf8(bytes) {
        Ok(s) => (s.to_string(), false),
        Err(_) => (
            base64::engine::general_purpose::STANDARD.encode(bytes),
            true,
        ),
    }
}

#[cfg(test)]
mod tests;
