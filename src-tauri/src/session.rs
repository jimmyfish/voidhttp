//! Running connections shared by the streaming protocols (WebSocket, Socket.IO, MQTT, Kafka,
//! Pub/Sub): each one is reached by client id through its command queue.

use std::{collections::HashMap, sync::Mutex};

use base64::Engine;
use tokio::sync::mpsc;

/// A protocol's command queue entry that can ask the connection to close.
pub(crate) trait Cmd {
    fn close() -> Self;
    fn is_close(&self) -> bool;
}

/// Running connections by client id, each reached through its command queue.
pub(crate) struct Conns<C> {
    map: Mutex<HashMap<String, mpsc::Sender<C>>>,
}

impl<C> Default for Conns<C> {
    fn default() -> Self {
        Self {
            map: Mutex::new(HashMap::new()),
        }
    }
}

impl<C> Conns<C> {
    /// Registers a connection; it is removed when the guard drops, however the connection ends.
    pub(crate) fn open(&self, id: &str) -> Result<(mpsc::Receiver<C>, ConnGuard<'_, C>), String> {
        let (tx, rx) = mpsc::channel::<C>(64);
        self.map
            .lock()
            .map_err(|e| e.to_string())?
            .insert(id.to_string(), tx);
        Ok((
            rx,
            ConnGuard {
                conns: self,
                id: id.to_string(),
            },
        ))
    }

    pub(crate) fn get(&self, id: &str) -> Option<mpsc::Sender<C>> {
        self.map.lock().ok()?.get(id).cloned()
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
}

impl<C> Drop for ConnGuard<'_, C> {
    fn drop(&mut self) {
        if let Ok(mut map) = self.conns.map.lock() {
            map.remove(&self.id);
        }
    }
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
