//! NTLMv2 over HTTP (MS-NLMP): negotiate (type 1), the server's challenge (type 2), our answer (type 3).
//! All three must travel on one kept-alive connection, so the engine sends NTLM over HTTP/1.1 only.

use md5::{Digest as _, Md5};

const SIGNATURE: &[u8; 8] = b"NTLMSSP\0";
// UNICODE | OEM | REQUEST_TARGET | NTLM | ALWAYS_SIGN | EXTENDED_SESSIONSECURITY | 128 | 56
const FLAGS: u32 = 0x0000_0001
    | 0x0000_0002
    | 0x0000_0004
    | 0x0000_0200
    | 0x0000_8000
    | 0x0008_0000
    | 0x2000_0000
    | 0x8000_0000;
/// MsvAvTimestamp in the target info: when present, the LM response is left as zeros.
const AV_TIMESTAMP: u16 = 7;

/// The type 1 message, base64, for `Authorization: NTLM …`.
pub fn negotiate() -> String {
    let mut m = Vec::with_capacity(32);
    m.extend_from_slice(SIGNATURE);
    m.extend_from_slice(&1u32.to_le_bytes());
    m.extend_from_slice(&FLAGS.to_le_bytes());
    // empty domain and workstation (length, max length, offset)
    for _ in 0..2 {
        m.extend_from_slice(&0u16.to_le_bytes());
        m.extend_from_slice(&0u16.to_le_bytes());
        m.extend_from_slice(&32u32.to_le_bytes());
    }
    b64(&m)
}

/// The base64 type 2 message among a response's `WWW-Authenticate` values.
pub fn pick<'a>(values: impl Iterator<Item = &'a str>) -> Option<&'a str> {
    values
        .filter_map(|v| v.trim().strip_prefix("NTLM ").map(str::trim))
        .find(|s| !s.is_empty())
}

struct Challenge {
    flags: u32,
    server: [u8; 8],
    target_info: Vec<u8>,
}

fn parse(b64msg: &str) -> Result<Challenge, String> {
    let bad = || "The server's NTLM challenge could not be read".to_string();
    let m = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, b64msg)
        .map_err(|_| bad())?;
    if m.len() < 32 || &m[..8] != SIGNATURE || u32::from_le_bytes(m[8..12].try_into().unwrap()) != 2
    {
        return Err(bad());
    }
    let flags = u32::from_le_bytes(m[20..24].try_into().unwrap());
    let server: [u8; 8] = m[24..32].try_into().unwrap();
    let target_info = if m.len() >= 48 {
        let len = u16::from_le_bytes(m[40..42].try_into().unwrap()) as usize;
        let off = u32::from_le_bytes(m[44..48].try_into().unwrap()) as usize;
        m.get(off..off + len).ok_or_else(bad)?.to_vec()
    } else {
        Vec::new()
    };
    Ok(Challenge {
        flags,
        server,
        target_info,
    })
}

fn av_timestamp(info: &[u8]) -> Option<[u8; 8]> {
    let mut i = 0;
    while i + 4 <= info.len() {
        let id = u16::from_le_bytes([info[i], info[i + 1]]);
        let len = u16::from_le_bytes([info[i + 2], info[i + 3]]) as usize;
        if id == 0 {
            break;
        }
        if id == AV_TIMESTAMP && len == 8 {
            return info.get(i + 4..i + 12)?.try_into().ok();
        }
        i += 4 + len;
    }
    None
}

/// Windows FILETIME: 100ns ticks since 1601-01-01.
fn filetime_now() -> [u8; 8] {
    let unix = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default();
    let ticks =
        (unix.as_secs() + 11_644_473_600) * 10_000_000 + u64::from(unix.subsec_nanos() / 100);
    ticks.to_le_bytes()
}

/// The type 3 message, base64, answering the server's type 2 (`challenge`, base64).
pub fn authenticate(
    challenge: &str,
    username: &str,
    password: &str,
    domain: &str,
    workstation: &str,
) -> Result<String, String> {
    let ch = parse(challenge)?;
    let client: [u8; 8] = super::random(8).try_into().unwrap();
    let server_time = av_timestamp(&ch.target_info);
    let time = server_time.unwrap_or_else(filetime_now);
    let key = ntowf_v2(password, username, domain);
    let (nt, lm) = responses(&key, &ch.server, &client, &time, &ch.target_info);
    // with a server timestamp, MS-NLMP says the LM response goes as zeros
    let lm = if server_time.is_some() {
        vec![0u8; 24]
    } else {
        lm
    };
    Ok(b64(&type3(
        &lm,
        &nt,
        domain,
        username,
        workstation,
        ch.flags & FLAGS,
    )))
}

/// NTOWFv2: HMAC-MD5 keyed by MD4(UTF-16LE(password)) over UTF-16LE(UPPER(user) + domain).
fn ntowf_v2(password: &str, username: &str, domain: &str) -> [u8; 16] {
    let nt_hash = md4(&utf16(password));
    hmac_md5(&nt_hash, &utf16(&(username.to_uppercase() + domain)))
}

/// (NT response, LMv2 response).
fn responses(
    key: &[u8; 16],
    server: &[u8; 8],
    client: &[u8; 8],
    time: &[u8; 8],
    target_info: &[u8],
) -> (Vec<u8>, Vec<u8>) {
    let mut blob = vec![1, 1, 0, 0, 0, 0, 0, 0];
    blob.extend_from_slice(time);
    blob.extend_from_slice(client);
    blob.extend_from_slice(&[0; 4]);
    blob.extend_from_slice(target_info);
    blob.extend_from_slice(&[0; 4]);
    let proof = hmac_md5(key, &[&server[..], &blob].concat());
    let nt = [&proof[..], &blob].concat();
    let lm = [
        &hmac_md5(key, &[&server[..], &client[..]].concat())[..],
        &client[..],
    ]
    .concat();
    (nt, lm)
}

fn type3(lm: &[u8], nt: &[u8], domain: &str, user: &str, workstation: &str, flags: u32) -> Vec<u8> {
    let fields = [
        lm.to_vec(),
        nt.to_vec(),
        utf16(domain),
        utf16(user),
        utf16(workstation),
        Vec::new(),
    ];
    let mut head = Vec::with_capacity(64);
    head.extend_from_slice(SIGNATURE);
    head.extend_from_slice(&3u32.to_le_bytes());
    let mut payload = Vec::new();
    let mut off = 64u32;
    for f in &fields {
        head.extend_from_slice(&(f.len() as u16).to_le_bytes());
        head.extend_from_slice(&(f.len() as u16).to_le_bytes());
        head.extend_from_slice(&off.to_le_bytes());
        off += f.len() as u32;
        payload.extend_from_slice(f);
    }
    head.extend_from_slice(&flags.to_le_bytes());
    head.extend_from_slice(&payload);
    head
}

fn b64(b: &[u8]) -> String {
    base64::Engine::encode(&base64::engine::general_purpose::STANDARD, b)
}

fn utf16(s: &str) -> Vec<u8> {
    s.encode_utf16().flat_map(u16::to_le_bytes).collect()
}

fn hmac_md5(key: &[u8], msg: &[u8]) -> [u8; 16] {
    let mut k = [0u8; 64];
    if key.len() > 64 {
        k[..16].copy_from_slice(&Md5::digest(key));
    } else {
        k[..key.len()].copy_from_slice(key);
    }
    let ipad: Vec<u8> = k.iter().map(|b| b ^ 0x36).collect();
    let opad: Vec<u8> = k.iter().map(|b| b ^ 0x5c).collect();
    let inner = Md5::digest([&ipad[..], msg].concat());
    Md5::digest([&opad[..], &inner[..]].concat()).into()
}

/// MD4 (RFC 1320): only for the NT hash, which NTLM still builds on.
fn md4(input: &[u8]) -> [u8; 16] {
    let mut msg = input.to_vec();
    let bit_len = (input.len() as u64).wrapping_mul(8);
    msg.push(0x80);
    while msg.len() % 64 != 56 {
        msg.push(0);
    }
    msg.extend_from_slice(&bit_len.to_le_bytes());
    let (mut a, mut b, mut c, mut d) = (
        0x6745_2301u32,
        0xefcd_ab89u32,
        0x98ba_dcfeu32,
        0x1032_5476u32,
    );
    let f = |x: u32, y: u32, z: u32| (x & y) | (!x & z);
    let g = |x: u32, y: u32, z: u32| (x & y) | (x & z) | (y & z);
    let h = |x: u32, y: u32, z: u32| x ^ y ^ z;
    for chunk in msg.chunks(64) {
        let x: Vec<u32> = chunk
            .chunks(4)
            .map(|w| u32::from_le_bytes(w.try_into().unwrap()))
            .collect();
        let (aa, bb, cc, dd) = (a, b, c, d);
        for &i in &[0, 4, 8, 12] {
            a = a.wrapping_add(f(b, c, d)).wrapping_add(x[i]).rotate_left(3);
            d = d
                .wrapping_add(f(a, b, c))
                .wrapping_add(x[i + 1])
                .rotate_left(7);
            c = c
                .wrapping_add(f(d, a, b))
                .wrapping_add(x[i + 2])
                .rotate_left(11);
            b = b
                .wrapping_add(f(c, d, a))
                .wrapping_add(x[i + 3])
                .rotate_left(19);
        }
        for &i in &[0, 1, 2, 3] {
            a = a
                .wrapping_add(g(b, c, d))
                .wrapping_add(x[i])
                .wrapping_add(0x5a82_7999)
                .rotate_left(3);
            d = d
                .wrapping_add(g(a, b, c))
                .wrapping_add(x[i + 4])
                .wrapping_add(0x5a82_7999)
                .rotate_left(5);
            c = c
                .wrapping_add(g(d, a, b))
                .wrapping_add(x[i + 8])
                .wrapping_add(0x5a82_7999)
                .rotate_left(9);
            b = b
                .wrapping_add(g(c, d, a))
                .wrapping_add(x[i + 12])
                .wrapping_add(0x5a82_7999)
                .rotate_left(13);
        }
        for &i in &[0, 2, 1, 3] {
            a = a
                .wrapping_add(h(b, c, d))
                .wrapping_add(x[i])
                .wrapping_add(0x6ed9_eba1)
                .rotate_left(3);
            d = d
                .wrapping_add(h(a, b, c))
                .wrapping_add(x[i + 8])
                .wrapping_add(0x6ed9_eba1)
                .rotate_left(9);
            c = c
                .wrapping_add(h(d, a, b))
                .wrapping_add(x[i + 4])
                .wrapping_add(0x6ed9_eba1)
                .rotate_left(11);
            b = b
                .wrapping_add(h(c, d, a))
                .wrapping_add(x[i + 12])
                .wrapping_add(0x6ed9_eba1)
                .rotate_left(15);
        }
        a = a.wrapping_add(aa);
        b = b.wrapping_add(bb);
        c = c.wrapping_add(cc);
        d = d.wrapping_add(dd);
    }
    let mut out = [0u8; 16];
    for (i, v) in [a, b, c, d].iter().enumerate() {
        out[i * 4..i * 4 + 4].copy_from_slice(&v.to_le_bytes());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::auth::hex;

    #[test]
    fn md4_rfc1320() {
        assert_eq!(hex(&md4(b"")), "31d6cfe0d16ae931b73c59d7e0c089c0");
        assert_eq!(hex(&md4(b"abc")), "a448017aaf21d8525fc10ae87aa6729d");
        assert_eq!(
            hex(&md4(
                b"12345678901234567890123456789012345678901234567890123456789012345678901234567890"
            )),
            "e33b4ddc9c38f2199c3e7b164fcc0536"
        );
    }

    #[test]
    fn hmac_md5_rfc2202() {
        assert_eq!(
            hex(&hmac_md5(b"Jefe", b"what do ya want for nothing?")),
            "750c783e6ab0b503eaa86e310a5db738"
        );
    }

    // MS-NLMP 4.2.4: NTLMv2 with User / Domain / Password
    #[test]
    fn ms_nlmp_ntlmv2() {
        let key = ntowf_v2("Password", "User", "Domain");
        assert_eq!(hex(&key), "0c868a403bfd7a93a3001ef22ef02e3f");
        let server = [0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef];
        let client = [0xaa; 8];
        let mut info = Vec::new();
        for (id, s) in [(2u16, "Domain"), (1u16, "Server")] {
            let v = utf16(s);
            info.extend_from_slice(&id.to_le_bytes());
            info.extend_from_slice(&(v.len() as u16).to_le_bytes());
            info.extend_from_slice(&v);
        }
        info.extend_from_slice(&[0; 4]);
        let (nt, lm) = responses(&key, &server, &client, &[0; 8], &info);
        assert_eq!(hex(&nt[..16]), "68cd0ab851e51c96aabc927bebef6a1c");
        assert_eq!(hex(&lm), "86c35097ac9cec102554764a57cccc19aaaaaaaaaaaaaaaa");
    }

    #[test]
    fn negotiate_and_type3_shape() {
        let raw = base64::Engine::decode(&base64::engine::general_purpose::STANDARD, negotiate())
            .unwrap();
        assert_eq!(raw.len(), 32);
        assert_eq!(&raw[..8], SIGNATURE);
        let t3 = type3(&[0; 24], &[1; 40], "D", "u", "", FLAGS);
        assert_eq!(u32::from_le_bytes(t3[8..12].try_into().unwrap()), 3);
        assert_eq!(t3.len(), 64 + 24 + 40 + 2 + 2);
        assert_eq!(
            pick(["Negotiate", "NTLM TlRMTVNTUAACAAAA"].iter().copied()),
            Some("TlRMTVNTUAACAAAA")
        );
    }
}
