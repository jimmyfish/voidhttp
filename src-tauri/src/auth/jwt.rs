//! JWT Bearer: a token signed on every send from a secret (HS*) or a PEM private key (RS*, PS*, ES*, EdDSA).

use ring::{hmac, rand::SystemRandom, signature};
use serde::Deserialize;
use serde_json::{Map, Value};

use crate::util::b64url;

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JwtArgs {
    pub alg: String,
    #[serde(default)]
    pub secret: String,
    #[serde(default)]
    pub secret_base64: bool,
    /// a PEM file (path, `~` allowed) for the key-based algorithms
    #[serde(default)]
    pub key_file: String,
    /// extra header fields, JSON object text; may be empty
    #[serde(default)]
    pub header: String,
    /// the claims, JSON object text; may be empty
    #[serde(default)]
    pub payload: String,
    /// add `iat`, and `exp` = now + `expires_in` (seconds), unless the payload sets them
    #[serde(default)]
    pub claims: bool,
    #[serde(default)]
    pub expires_in: u64,
}

fn object(text: &str, what: &str) -> Result<Map<String, Value>, String> {
    let t = text.trim();
    if t.is_empty() {
        return Ok(Map::new());
    }
    match serde_json::from_str::<Value>(t) {
        Ok(Value::Object(m)) => Ok(m),
        Ok(_) => Err(format!("The JWT {what} must be a JSON object")),
        Err(e) => Err(format!("The JWT {what} is not valid JSON: {e}")),
    }
}

/// The signed token.
pub fn sign(a: &JwtArgs, now: u64) -> Result<String, String> {
    let alg = a.alg.trim().to_ascii_uppercase();
    let alg = if alg == "EDDSA" {
        "EdDSA".to_string()
    } else {
        alg
    };
    let mut header = Map::new();
    header.insert("alg".into(), Value::String(alg.clone()));
    header.insert("typ".into(), Value::String("JWT".into()));
    for (k, v) in object(&a.header, "header")? {
        if k != "alg" {
            header.insert(k, v);
        }
    }
    let mut claims = object(&a.payload, "payload")?;
    if a.claims {
        claims.entry("iat").or_insert(Value::from(now));
        if a.expires_in > 0 {
            claims
                .entry("exp")
                .or_insert(Value::from(now + a.expires_in));
        }
    }
    let input = format!(
        "{}.{}",
        b64url(Value::Object(header).to_string().as_bytes()),
        b64url(Value::Object(claims).to_string().as_bytes())
    );
    let sig = sign_input(a, &alg, input.as_bytes())?;
    Ok(format!("{input}.{}", b64url(&sig)))
}

fn sign_input(a: &JwtArgs, alg: &str, input: &[u8]) -> Result<Vec<u8>, String> {
    if let Some(h) = match alg {
        "HS256" => Some(hmac::HMAC_SHA256),
        "HS384" => Some(hmac::HMAC_SHA384),
        "HS512" => Some(hmac::HMAC_SHA512),
        _ => None,
    } {
        if a.secret.is_empty() {
            return Err("Enter the JWT secret".into());
        }
        let secret = if a.secret_base64 {
            base64::Engine::decode(&base64::engine::general_purpose::STANDARD, a.secret.trim())
                .or_else(|_| {
                    base64::Engine::decode(
                        &base64::engine::general_purpose::URL_SAFE_NO_PAD,
                        a.secret.trim(),
                    )
                })
                .map_err(|_| "The JWT secret is not valid base64".to_string())?
        } else {
            a.secret.as_bytes().to_vec()
        };
        return Ok(hmac::sign(&hmac::Key::new(h, &secret), input)
            .as_ref()
            .to_vec());
    }
    pem_sign(alg, &key_pem(&a.key_file)?, input)
}

/// The signature over `input` with the PEM private key `pem`, for the key-based algorithms. The one
/// place a PEM key is read and signed with: Pub/Sub's service account assertion comes here too.
pub(crate) fn pem_sign(alg: &str, pem: &str, input: &[u8]) -> Result<Vec<u8>, String> {
    let (der, label) = pem_der(pem)?;
    let rng = SystemRandom::new();
    let rsa = |pad: &'static dyn signature::RsaEncoding| -> Result<Vec<u8>, String> {
        let pair = if label == "RSA PRIVATE KEY" {
            signature::RsaKeyPair::from_der(&der)
        } else {
            signature::RsaKeyPair::from_pkcs8(&der)
        }
        .map_err(|e| format!("The key file is not an RSA private key ring can use: {e}"))?;
        let mut sig = vec![0; pair.public().modulus_len()];
        pair.sign(pad, &rng, input, &mut sig)
            .map_err(|_| "Signing with the key failed".to_string())?;
        Ok(sig)
    };
    let ec = |alg: &'static signature::EcdsaSigningAlgorithm| -> Result<Vec<u8>, String> {
        if label == "EC PRIVATE KEY" {
            return Err("This EC key is in SEC1 form. Convert it to PKCS#8: openssl pkcs8 -topk8 -nocrypt -in key.pem -out key-pkcs8.pem".into());
        }
        let pair = signature::EcdsaKeyPair::from_pkcs8(alg, &der, &rng)
            .map_err(|e| format!("The key file is not a matching EC private key: {e}"))?;
        pair.sign(&rng, input)
            .map(|s| s.as_ref().to_vec())
            .map_err(|_| "Signing with the key failed".to_string())
    };
    match alg {
        "RS256" => rsa(&signature::RSA_PKCS1_SHA256),
        "RS384" => rsa(&signature::RSA_PKCS1_SHA384),
        "RS512" => rsa(&signature::RSA_PKCS1_SHA512),
        "PS256" => rsa(&signature::RSA_PSS_SHA256),
        "PS384" => rsa(&signature::RSA_PSS_SHA384),
        "PS512" => rsa(&signature::RSA_PSS_SHA512),
        "ES256" => ec(&signature::ECDSA_P256_SHA256_FIXED_SIGNING),
        "ES384" => ec(&signature::ECDSA_P384_SHA384_FIXED_SIGNING),
        "EdDSA" => {
            let pair = signature::Ed25519KeyPair::from_pkcs8_maybe_unchecked(&der)
                .map_err(|e| format!("The key file is not an Ed25519 private key: {e}"))?;
            Ok(pair.sign(input).as_ref().to_vec())
        }
        other => Err(format!("JWT algorithm {other} is not supported")),
    }
}

/// The text of a key file.
fn key_pem(path: &str) -> Result<String, String> {
    if path.trim().is_empty() {
        return Err("Choose the private key file for the JWT".into());
    }
    let full = crate::util::expand(path);
    std::fs::read_to_string(&full)
        .map_err(|e| format!("Cannot read the key file {}: {e}", full.display()))
}

/// The DER and the PEM label ("PRIVATE KEY", "RSA PRIVATE KEY", "EC PRIVATE KEY") of a PEM key.
fn pem_der(pem: &str) -> Result<(Vec<u8>, String), String> {
    let begin = pem
        .find("-----BEGIN ")
        .ok_or("The key file is not PEM (no -----BEGIN line)")?;
    let rest = &pem[begin + 11..];
    let label_end = rest
        .find("-----")
        .ok_or("The key file's PEM header is broken")?;
    let label = rest[..label_end].to_string();
    if label == "ENCRYPTED PRIVATE KEY" {
        return Err("The key file is encrypted. Use an unencrypted PKCS#8 key".into());
    }
    let body_start = label_end + 5;
    let end = rest
        .find("-----END")
        .ok_or("The key file's PEM footer is missing")?;
    let body: String = rest[body_start..end]
        .chars()
        .filter(|c| !c.is_whitespace())
        .collect();
    let der = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, body)
        .map_err(|e| format!("The key file is not valid PEM: {e}"))?;
    Ok((der, label))
}

/// Reads the key file and signs off the main thread: RSA signing takes milliseconds.
#[tauri::command]
pub async fn auth_jwt_sign(jwt: JwtArgs) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        sign(&jwt, now)
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(alg: &str) -> JwtArgs {
        JwtArgs {
            alg: alg.into(),
            secret: String::new(),
            secret_base64: false,
            key_file: String::new(),
            header: String::new(),
            payload: String::new(),
            claims: false,
            expires_in: 0,
        }
    }

    // the jwt.io example token
    #[test]
    fn hs256_matches_jwt_io() {
        let mut a = args("HS256");
        a.secret = "your-256-bit-secret".into();
        let input = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ";
        assert_eq!(
            b64url(&sign_input(&a, "HS256", input.as_bytes()).unwrap()),
            "SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c"
        );
    }

    #[test]
    fn claims_added_unless_set() {
        let mut a = args("HS256");
        a.secret = "s".into();
        a.payload = r#"{"sub":"qa","exp":5}"#.into();
        a.header = r#"{"kid":"k1","alg":"none"}"#.into();
        a.claims = true;
        a.expires_in = 300;
        let t = sign(&a, 1000).unwrap();
        let parts: Vec<&str> = t.split('.').collect();
        let dec = |s: &str| {
            serde_json::from_slice::<Value>(
                &base64::Engine::decode(&base64::engine::general_purpose::URL_SAFE_NO_PAD, s)
                    .unwrap(),
            )
            .unwrap()
        };
        let h = dec(parts[0]);
        assert_eq!(h["alg"], "HS256");
        assert_eq!(h["kid"], "k1");
        let c = dec(parts[1]);
        assert_eq!(c["iat"], 1000);
        assert_eq!(c["exp"], 5);
    }

    #[test]
    fn errors_are_plain() {
        let mut a = args("HS256");
        assert!(sign(&a, 0).unwrap_err().contains("secret"));
        a.secret = "s".into();
        a.payload = "[1]".into();
        assert!(sign(&a, 0).unwrap_err().contains("JSON object"));
        assert!(sign(&args("RS256"), 0).unwrap_err().contains("key file"));
        assert!(
            pem_der("-----BEGIN EC PRIVATE KEY-----\nAAAA\n-----END EC PRIVATE KEY-----")
                .unwrap()
                .1
                == "EC PRIVATE KEY"
        );
    }

    #[test]
    fn ed25519_signs_with_generated_key() {
        let rng = SystemRandom::new();
        let doc = signature::Ed25519KeyPair::generate_pkcs8(&rng).unwrap();
        let pem = format!(
            "-----BEGIN PRIVATE KEY-----\n{}\n-----END PRIVATE KEY-----\n",
            base64::Engine::encode(&base64::engine::general_purpose::STANDARD, doc.as_ref())
        );
        let dir = std::env::temp_dir().join(format!("voidhttp-jwt-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("ed.pem");
        std::fs::write(&path, pem).unwrap();
        let mut a = args("EdDSA");
        a.key_file = path.to_string_lossy().into();
        assert_eq!(sign(&a, 0).unwrap().split('.').count(), 3);
        let _ = std::fs::remove_dir_all(dir);
    }
}
