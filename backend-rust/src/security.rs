//! Proxy-aware client identity and URL scheme.
//!
//! Parity reference: `backend/src/middleware.py` (`FlyClientIPMiddleware`) and
//! uvicorn's `ProxyHeadersMiddleware` (trusted hosts 127.0.0.1, ::1, 10.0.2.2).
//!
//! Trust model:
//! * `Fly-Client-IP` is written by the Fly edge on every public request and is
//!   trusted unconditionally, exactly like the Python middleware. A malformed
//!   value is ignored and the request falls through to the peer.
//! * `X-Forwarded-For` / `X-Real-IP` are trusted only when the immediate TCP
//!   peer is a known proxy. They are resolved with uvicorn's rule: walk the
//!   list from the right, skip known proxies, and use the first untrusted hop.
//!   An untrusted client can therefore not spoof its rate-limit bucket.
//! * Everything else falls back to the TCP peer (or `"local"` when there is no
//!   peer, e.g. in-process tests).

use std::net::{IpAddr, Ipv4Addr, Ipv6Addr, SocketAddr};

use axum::extract::ConnectInfo;
use axum::http::request::Parts;

/// Proxies allowed to supply forwarded headers. Mirrors
/// `ProxyHeadersMiddleware(trusted_hosts=[...])` in `backend/src/main.py`.
const TRUSTED_PROXIES: &[IpAddr] = &[
    IpAddr::V4(Ipv4Addr::LOCALHOST),
    IpAddr::V6(Ipv6Addr::LOCALHOST),
    IpAddr::V4(Ipv4Addr::new(10, 0, 2, 2)),
];

fn peer_ip(parts: &Parts) -> Option<IpAddr> {
    parts
        .extensions
        .get::<ConnectInfo<SocketAddr>>()
        .map(|info| info.0.ip())
}

fn trusted_peer(parts: &Parts) -> bool {
    peer_ip(parts).is_some_and(|ip| TRUSTED_PROXIES.contains(&ip))
}

fn header_ip(parts: &Parts, name: &str) -> Option<IpAddr> {
    parts
        .headers
        .get(name)
        .and_then(|value| value.to_str().ok())
        .unwrap_or_default()
        .trim()
        .parse::<IpAddr>()
        .ok()
}

/// uvicorn's `get_trusted_client_host`: return the rightmost hop that is not a
/// known proxy, or `None` when every hop is trusted.
fn forwarded_client(x_forwarded_for: &str) -> Option<String> {
    for hop in x_forwarded_for.split(',').map(str::trim).rev() {
        if hop.is_empty() {
            continue;
        }
        match hop.parse::<IpAddr>() {
            Ok(ip) if TRUSTED_PROXIES.contains(&ip) => continue,
            _ => return Some(hop.to_string()),
        }
    }
    None
}

/// Effective client IP used as the rate-limit key.
///
/// `Fly-Client-IP` wins when present and valid (the edge overwrites it), then
/// forwarded headers from a trusted peer, then the TCP peer. Invalid
/// `Fly-Client-IP` values never produce a 500 and never override the peer.
pub fn client_ip(parts: &Parts) -> String {
    if let Some(ip) = header_ip(parts, "fly-client-ip") {
        return ip.to_string();
    }

    if trusted_peer(parts) {
        if let Some(x_forwarded_for) = parts
            .headers
            .get("x-forwarded-for")
            .and_then(|value| value.to_str().ok())
        {
            if let Some(client) = forwarded_client(x_forwarded_for) {
                return client;
            }
        }
        if let Some(real_ip) = header_ip(parts, "x-real-ip") {
            return real_ip.to_string();
        }
    }

    peer_ip(parts)
        .map(|ip| ip.to_string())
        .unwrap_or_else(|| "local".to_string())
}

/// Effective URL scheme, mirroring the `scope["scheme"]` rewrites in
/// `FlyClientIPMiddleware` and `ProxyHeadersMiddleware`.
pub fn scheme(parts: &Parts) -> String {
    let forwarded_proto = || {
        parts
            .headers
            .get("x-forwarded-proto")
            .and_then(|value| value.to_str().ok())
            .map(|value| value.trim().to_ascii_lowercase())
            .filter(|value| value == "http" || value == "https")
    };

    let fly_trusted = header_ip(parts, "fly-client-ip").is_some();
    if fly_trusted || trusted_peer(parts) {
        if let Some(proto) = forwarded_proto() {
            return proto;
        }
    }

    // Uvicorn's default for a plain HTTP connection is "http"; the Rust process
    // is terminated at the edge, so it never terminates TLS itself.
    "http".to_string()
}

#[cfg(test)]
mod tests {
    use super::*;
    use axum::http::header::HeaderName;

    fn make_parts(headers: &[(&str, &str)], peer: Option<IpAddr>) -> Parts {
        let mut request = axum::http::Request::builder()
            .method("GET")
            .uri("/health")
            .body(())
            .expect("request");
        for (name, value) in headers {
            let name: HeaderName = name.parse().expect("header name");
            request
                .headers_mut()
                .insert(name, value.parse().expect("header"));
        }
        if let Some(peer) = peer {
            request
                .extensions_mut()
                .insert(ConnectInfo(SocketAddr::new(peer, 12345)));
        }
        let (parts, _) = request.into_parts();
        parts
    }

    #[test]
    fn fly_client_ip_overrides_forwarded_chain() {
        let parts = make_parts(
            &[
                ("fly-client-ip", "203.0.113.7"),
                ("x-forwarded-for", "198.51.100.1, 10.0.2.2"),
            ],
            Some(IpAddr::V4(Ipv4Addr::new(127, 0, 0, 1))),
        );
        assert_eq!(client_ip(&parts), "203.0.113.7");
    }

    #[test]
    fn malformed_fly_client_ip_falls_through_to_peer() {
        let parts = make_parts(
            &[("fly-client-ip", "not-an-ip")],
            Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
        );
        assert_eq!(client_ip(&parts), "127.0.0.1");
    }

    #[test]
    fn forwarded_headers_ignored_from_untrusted_peer() {
        let parts = make_parts(
            &[("x-forwarded-for", "203.0.113.9")],
            Some(IpAddr::V4(Ipv4Addr::new(203, 0, 113, 10))),
        );
        assert_eq!(client_ip(&parts), "203.0.113.10");
    }

    #[test]
    fn forwarded_headers_use_rightmost_untrusted_hop() {
        let parts = make_parts(
            &[("x-forwarded-for", "203.0.113.9, 10.0.2.2")],
            Some(IpAddr::V4(Ipv4Addr::new(10, 0, 2, 2))),
        );
        assert_eq!(client_ip(&parts), "203.0.113.9");
    }

    #[test]
    fn spoofed_leftmost_forwarded_hop_from_trusted_proxy_is_ignored() {
        // A trusted proxy appends the real client at the right; a client-supplied
        // value on the left must not win.
        let parts = make_parts(
            &[("x-forwarded-for", "203.0.113.99, 203.0.113.9")],
            Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
        );
        assert_eq!(client_ip(&parts), "203.0.113.9");
    }

    #[test]
    fn all_trusted_forwarded_hops_keep_the_peer() {
        let parts = make_parts(
            &[("x-forwarded-for", "10.0.2.2, 127.0.0.1")],
            Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
        );
        assert_eq!(client_ip(&parts), "127.0.0.1");
    }

    #[test]
    fn scheme_follows_forwarded_proto_when_trusted() {
        let parts = make_parts(
            &[
                ("fly-client-ip", "203.0.113.7"),
                ("x-forwarded-proto", "https"),
            ],
            Some(IpAddr::V4(Ipv4Addr::LOCALHOST)),
        );
        assert_eq!(scheme(&parts), "https");

        let plain = make_parts(
            &[("x-forwarded-proto", "http")],
            Some(IpAddr::V4(Ipv4Addr::new(203, 0, 113, 10))),
        );
        assert_eq!(scheme(&plain), "http");
    }
}
