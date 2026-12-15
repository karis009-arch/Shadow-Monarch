//! Music link resolver (YouTube single/playlist/mix + Spotify track/playlist/album)
//! and GitHub Release update checker for Antigravity Custom Theme (Tawa Edition).
//!
//! Uses OS-native `curl` (with silent `CREATE_NO_WINDOW` on Windows) and optional `node` fallback,
//! keeping the Rust binary tiny (~700 KB) and zero-C-compiler cross-platform across Windows/macOS/Linux.

use crate::Result;
use serde_json::{json, Value};
use std::collections::{HashMap, HashSet};
use std::process::{Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const GITHUB_LATEST_API: &str = "https://api.github.com/repos/kitkungza/antigravity-scifi-periodic-pack/releases/latest";
const MAX_PLAYLIST_TRACKS: usize = 100;
const MAX_SEARCH_CACHE_ENTRIES: usize = 400;

pub type SearchCache = Arc<Mutex<HashMap<String, Vec<(String, String)>>>>;
pub type UpdateCache = Arc<Mutex<Option<(Instant, Value)>>>;

#[derive(Clone, Default)]
pub struct MusicState {
    pub search_cache: SearchCache,
    pub update_cache: UpdateCache,
}

impl MusicState {
    pub fn new() -> Self {
        Self {
            search_cache: Arc::new(Mutex::new(HashMap::new())),
            update_cache: Arc::new(Mutex::new(None)),
        }
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ResolvedTrack {
    pub source: String,
    pub url: String,
    pub name: String,
    pub title: String,
    pub artist: String,
    pub video_id: String,
    pub search_query: String,
    pub duration_sec: Option<u64>,
}

impl ResolvedTrack {
    pub fn to_json(&self) -> Value {
        let mut obj = json!({
            "source": self.source,
            "url": self.url,
            "name": self.name,
            "title": self.title,
            "artist": self.artist,
            "videoId": self.video_id,
            "searchQuery": self.search_query,
        });
        if let Some(d) = self.duration_sec {
            obj["durationSec"] = json!(d);
        }
        obj
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParsedMusicLink {
    YouTubeVideo { video_id: String },
    YouTubePlaylist { list_id: String, seed_video_id: Option<String> },
    SpotifyEntity { kind: String, id: String },
    SpotifyShortLink { url: String },
}

fn configure_hidden(cmd: &mut Command) {
    cmd.stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
}

fn fetch_with_curl(url: &str, accept_json: bool) -> std::result::Result<(String, String), String> {
    let curl_bin = if cfg!(windows) { "curl.exe" } else { "curl" };
    let mut cmd = Command::new(curl_bin);
    configure_hidden(&mut cmd);
    cmd.args([
        "-sSL",
        "--compressed",
        "--max-time",
        "15",
        "--connect-timeout",
        "8",
        "-A",
        BROWSER_UA,
        "-H",
        "Accept-Language: en-US,en;q=0.9",
        "-w",
        "\n__AGY_FINAL_URL__:%{url_effective}",
    ]);
    if accept_json {
        if url.contains("api.github.com") {
            cmd.args(["-H", "Accept: application/vnd.github+json"]);
        } else {
            cmd.args(["-H", "Accept: application/json"]);
        }
    }
    cmd.arg(url);

    let out = cmd.output().map_err(|e| format!("curl spawn failed: {e}"))?;
    if !out.status.success() {
        let code = out.status.code().unwrap_or(-1);
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("curl exit {code}: {}", stderr.trim()));
    }
    let raw = String::from_utf8_lossy(&out.stdout).into_owned();
    if let Some((body, tail)) = raw.rsplit_once("\n__AGY_FINAL_URL__:") {
        Ok((body.to_string(), tail.trim().to_string()))
    } else {
        Ok((raw, url.to_string()))
    }
}

fn fetch_with_node(url: &str, accept_json: bool) -> std::result::Result<(String, String), String> {
    let script = r#"
const url = process.argv[1];
const acceptJson = process.argv[2] === "1";
const headers = {
  "User-Agent": process.argv[3],
  "Accept-Language": "en-US,en;q=0.9"
};
if (acceptJson) headers["Accept"] = url.includes("api.github.com") ? "application/vnd.github+json" : "application/json";
const controller = new AbortController();
const timer = setTimeout(() => controller.abort(), 15000);
fetch(url, { headers, redirect: "follow", signal: controller.signal })
  .then(async (res) => {
    clearTimeout(timer);
    if (!res.ok) {
      process.stderr.write("HTTP " + res.status);
      process.exit(2);
    }
    const text = await res.text();
    process.stdout.write(text + "\n__AGY_FINAL_URL__:" + (res.url || url));
  })
  .catch((err) => {
    clearTimeout(timer);
    process.stderr.write(String(err));
    process.exit(1);
  });
"#;
    let mut cmd = Command::new("node");
    configure_hidden(&mut cmd);
    cmd.args([
        "-e",
        script,
        url,
        if accept_json { "1" } else { "0" },
        BROWSER_UA,
    ]);
    let out = cmd.output().map_err(|e| format!("node spawn failed: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("node fetch failed: {}", stderr.trim()));
    }
    let raw = String::from_utf8_lossy(&out.stdout).into_owned();
    if let Some((body, tail)) = raw.rsplit_once("\n__AGY_FINAL_URL__:") {
        Ok((body.to_string(), tail.trim().to_string()))
    } else {
        Ok((raw, url.to_string()))
    }
}

/// Fetches a remote HTTPS URL as text and returns `(body, final_url)`.
/// Tries OS-native `curl` first; falls back to `node` if `curl` hits a TLS/proxy error or is absent.
pub fn fetch_https_text(url: &str, accept_json: bool) -> Result<(String, String)> {
    match fetch_with_curl(url, accept_json) {
        Ok(ok) => Ok(ok),
        Err(curl_err) => fetch_with_node(url, accept_json)
            .map_err(|node_err| format!("{curl_err}; fallback: {node_err}").into()),
    }
}

pub fn url_encode_query(s: &str) -> String {
    const HEX: &[u8; 16] = b"0123456789ABCDEF";
    let mut out = String::with_capacity(s.len() * 2);
    for &b in s.as_bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else if b == b' ' {
            out.push('+');
        } else {
            out.push('%');
            out.push(HEX[(b >> 4) as usize] as char);
            out.push(HEX[(b & 0x0f) as usize] as char);
        }
    }
    out
}

fn get_query_param(url: &str, key: &str) -> Option<String> {
    let (_, q) = url.split_once('?')?;
    let q = q.split('#').next().unwrap_or(q);
    for pair in q.split('&') {
        let (k, v) = pair.split_once('=').unwrap_or((pair, ""));
        if k == key && !v.is_empty() {
            return Some(v.to_string());
        }
    }
    None
}

fn is_valid_yt_video_id(s: &str) -> bool {
    s.len() == 11
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn is_valid_yt_list_id(s: &str) -> bool {
    s.len() >= 10
        && s.len() <= 128
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn is_valid_spotify_id(s: &str) -> bool {
    s.len() >= 16
        && s.len() <= 40
        && s.bytes().all(|b| b.is_ascii_alphanumeric())
}

fn strip_scheme_and_host(raw: &str) -> Option<(String, String)> {
    let trimmed = raw.trim();
    let without_scheme = trimmed
        .strip_prefix("https://")
        .or_else(|| trimmed.strip_prefix("http://"))
        .unwrap_or(trimmed);
    let slash_idx = without_scheme.find('/').unwrap_or(without_scheme.len());
    let host = without_scheme[..slash_idx].to_ascii_lowercase();
    let rest = without_scheme[slash_idx..].to_string();
    if host.is_empty() {
        return None;
    }
    Some((host, rest))
}

pub fn parse_music_link(raw_url: &str) -> Option<ParsedMusicLink> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return None;
    }

    // Handle spotify:track:<id> / spotify:playlist:<id> / spotify:album:<id> URIs
    if let Some(rest) = trimmed.strip_prefix("spotify:") {
        let mut parts = rest.split(':');
        let kind = parts.next()?.to_ascii_lowercase();
        let id = parts.next()?;
        if matches!(kind.as_str(), "track" | "playlist" | "album") && is_valid_spotify_id(id) {
            return Some(ParsedMusicLink::SpotifyEntity {
                kind,
                id: id.to_string(),
            });
        }
    }

    let (host, rest) = strip_scheme_and_host(trimmed)?;
    let path_only = rest.split(&['?', '#'][..]).next().unwrap_or("");
    let segments: Vec<&str> = path_only.split('/').filter(|s| !s.is_empty()).collect();

    // Spotify short links
    if host == "spotify.link" || host == "spoti.fi" {
        let full = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
            trimmed.to_string()
        } else {
            format!("https://{trimmed}")
        };
        return Some(ParsedMusicLink::SpotifyShortLink { url: full });
    }

    // Spotify standard links (including /intl-th/track/... and /embed/playlist/...)
    if host == "open.spotify.com" || host == "play.spotify.com" {
        for i in 0..segments.len().saturating_sub(1) {
            let seg = segments[i].to_ascii_lowercase();
            if matches!(seg.as_str(), "track" | "playlist" | "album") {
                let id = segments[i + 1];
                if is_valid_spotify_id(id) {
                    return Some(ParsedMusicLink::SpotifyEntity {
                        kind: seg,
                        id: id.to_string(),
                    });
                }
            }
        }
        return None;
    }

    // YouTube short link: youtu.be/<id>?list=...
    if host == "youtu.be" || host == "www.youtu.be" {
        let vid = segments.first().copied().filter(|s| is_valid_yt_video_id(s));
        let list = get_query_param(trimmed, "list").filter(|s| is_valid_yt_list_id(s));
        if let Some(list_id) = list {
            return Some(ParsedMusicLink::YouTubePlaylist {
                list_id,
                seed_video_id: vid.map(str::to_string),
            });
        }
        if let Some(video_id) = vid {
            return Some(ParsedMusicLink::YouTubeVideo {
                video_id: video_id.to_string(),
            });
        }
        return None;
    }

    // YouTube / YouTube Music full links
    let is_yt_host = matches!(
        host.as_str(),
        "youtube.com"
            | "www.youtube.com"
            | "m.youtube.com"
            | "music.youtube.com"
            | "www.youtube-nocookie.com"
            | "youtube-nocookie.com"
    );
    if is_yt_host {
        let q_vid = get_query_param(trimmed, "v").filter(|s| is_valid_yt_video_id(s));
        let q_list = get_query_param(trimmed, "list").filter(|s| is_valid_yt_list_id(s));
        let path_vid = match segments.as_slice() {
            ["shorts", id, ..] | ["embed", id, ..] | ["live", id, ..] | ["v", id, ..]
                if is_valid_yt_video_id(id) =>
            {
                Some((*id).to_string())
            }
            _ => None,
        };
        let video_id = q_vid.or(path_vid);

        if let Some(list_id) = q_list {
            return Some(ParsedMusicLink::YouTubePlaylist {
                list_id,
                seed_video_id: video_id,
            });
        }
        if let Some(vid) = video_id {
            return Some(ParsedMusicLink::YouTubeVideo { video_id: vid });
        }
    }

    None
}

/// Extracts a balanced JSON object starting at `start_idx` (pointing to `{`).
fn extract_balanced_json(text: &str, start_idx: usize) -> Option<&str> {
    let bytes = text.as_bytes();
    if bytes.get(start_idx) != Some(&b'{') {
        return None;
    }
    let mut depth: i32 = 0;
    let mut in_string = false;
    let mut escape = false;
    for (offset, &b) in bytes[start_idx..].iter().enumerate() {
        if in_string {
            if escape {
                escape = false;
            } else if b == b'\\' {
                escape = true;
            } else if b == b'"' {
                in_string = false;
            }
            continue;
        }
        match b {
            b'"' => in_string = true,
            b'{' => depth += 1,
            b'}' => {
                depth -= 1;
                if depth == 0 {
                    return Some(&text[start_idx..=start_idx + offset]);
                }
            }
            _ => {}
        }
    }
    None
}

fn extract_yt_initial_data(html: &str) -> Option<Value> {
    let markers = [
        "var ytInitialData = ",
        "window[\"ytInitialData\"] = ",
        "ytInitialData = ",
    ];
    for marker in markers {
        if let Some(pos) = html.find(marker) {
            let after = pos + marker.len();
            if let Some(brace_rel) = html[after..].find('{') {
                let start = after + brace_rel;
                if let Some(json_str) = extract_balanced_json(html, start) {
                    if let Ok(val) = serde_json::from_str::<Value>(json_str) {
                        return Some(val);
                    }
                }
            }
        }
    }
    None
}

fn extract_text_field(val: &Value) -> String {
    if let Some(s) = val.as_str() {
        return s.trim().to_string();
    }
    if let Some(s) = val.get("simpleText").and_then(Value::as_str) {
        return s.trim().to_string();
    }
    if let Some(s) = val.get("content").and_then(Value::as_str) {
        return s.trim().to_string();
    }
    if let Some(runs) = val.get("runs").and_then(Value::as_array) {
        let joined: String = runs
            .iter()
            .filter_map(|r| r.get("text").and_then(Value::as_str))
            .collect();
        return joined.trim().to_string();
    }
    String::new()
}

fn clean_ws(s: &str) -> String {
    s.replace('\u{00a0}', " ")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

fn extract_lockup_artist(meta: &Value) -> String {
    if let Some(rows) = meta
        .pointer("/metadata/contentMetadataViewModel/metadataRows")
        .and_then(Value::as_array)
    {
        if let Some(first_row) = rows.first() {
            if let Some(parts) = first_row.get("metadataParts").and_then(Value::as_array) {
                if let Some(part) = parts.first() {
                    let txt = extract_text_field(part.get("text").unwrap_or(&Value::Null));
                    if !txt.is_empty() {
                        return clean_ws(&txt);
                    }
                }
            }
        }
    }
    String::new()
}

fn walk_yt_playlist_tracks(node: &Value, seen: &mut HashSet<String>, out: &mut Vec<ResolvedTrack>) {
    if out.len() >= MAX_PLAYLIST_TRACKS {
        return;
    }
    match node {
        Value::Object(map) => {
            // 1. Modern YouTube playlist renderer (`lockupViewModel`)
            if let Some(lvm) = map.get("lockupViewModel") {
                if let Some(vid) = lvm.get("contentId").and_then(Value::as_str) {
                    if is_valid_yt_video_id(vid) && !seen.contains(vid) {
                        let meta = lvm
                            .pointer("/metadata/lockupMetadataViewModel")
                            .unwrap_or(&Value::Null);
                        let title = clean_ws(&extract_text_field(
                            meta.get("title").unwrap_or(&Value::Null),
                        ));
                        if !title.is_empty() {
                            let artist = extract_lockup_artist(meta);
                            let name = if artist.is_empty() || title.to_lowercase().contains(&artist.to_lowercase()) {
                                title.clone()
                            } else {
                                format!("{title} — {artist}")
                            };
                            seen.insert(vid.to_string());
                            out.push(ResolvedTrack {
                                source: "yt".into(),
                                url: format!("yt:{vid}"),
                                name,
                                title,
                                artist,
                                video_id: vid.to_string(),
                                search_query: String::new(),
                                duration_sec: None,
                            });
                            return;
                        }
                    }
                }
            }

            // 2. Classic playlist renderer (`playlistVideoRenderer`) & watch panel (`playlistPanelVideoRenderer`)
            for key in ["playlistVideoRenderer", "playlistPanelVideoRenderer"] {
                if let Some(pvr) = map.get(key) {
                    if let Some(vid) = pvr.get("videoId").and_then(Value::as_str) {
                        if is_valid_yt_video_id(vid) && !seen.contains(vid) {
                            let title = clean_ws(&extract_text_field(
                                pvr.get("title").unwrap_or(&Value::Null),
                            ));
                            if !title.is_empty() {
                                let artist = clean_ws(&extract_text_field(
                                    pvr.get("shortBylineText")
                                        .or_else(|| pvr.get("longBylineText"))
                                        .unwrap_or(&Value::Null),
                                ));
                                let duration_sec = pvr
                                    .get("lengthSeconds")
                                    .and_then(Value::as_str)
                                    .and_then(|s| s.parse::<u64>().ok());
                                let name = if artist.is_empty()
                                    || title.to_lowercase().contains(&artist.to_lowercase())
                                {
                                    title.clone()
                                } else {
                                    format!("{title} — {artist}")
                                };
                                seen.insert(vid.to_string());
                                out.push(ResolvedTrack {
                                    source: "yt".into(),
                                    url: format!("yt:{vid}"),
                                    name,
                                    title,
                                    artist,
                                    video_id: vid.to_string(),
                                    search_query: String::new(),
                                    duration_sec,
                                });
                                return;
                            }
                        }
                    }
                }
            }

            for v in map.values() {
                walk_yt_playlist_tracks(v, seen, out);
                if out.len() >= MAX_PLAYLIST_TRACKS {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                walk_yt_playlist_tracks(item, seen, out);
                if out.len() >= MAX_PLAYLIST_TRACKS {
                    break;
                }
            }
        }
        _ => {}
    }
}

pub fn parse_yt_playlist_html(html: &str) -> (String, Vec<ResolvedTrack>) {
    let Some(data) = extract_yt_initial_data(html) else {
        return (String::new(), Vec::new());
    };
    let playlist_name = data
        .pointer("/metadata/playlistMetadataRenderer/title")
        .and_then(Value::as_str)
        .or_else(|| {
            data.pointer("/header/pageHeaderRenderer/pageTitle")
                .and_then(Value::as_str)
        })
        .or_else(|| {
            data.pointer("/header/playlistHeaderRenderer/title/simpleText")
                .and_then(Value::as_str)
        })
        .map(clean_ws)
        .unwrap_or_default();

    let mut seen = HashSet::new();
    let mut tracks = Vec::new();
    walk_yt_playlist_tracks(&data, &mut seen, &mut tracks);
    (playlist_name, tracks)
}

fn walk_yt_search_results(node: &Value, seen: &mut HashSet<String>, out: &mut Vec<(String, String)>) {
    if out.len() >= 10 {
        return;
    }
    match node {
        Value::Object(map) => {
            if let Some(vr) = map.get("videoRenderer") {
                if let Some(vid) = vr.get("videoId").and_then(Value::as_str) {
                    if is_valid_yt_video_id(vid) && !seen.contains(vid) {
                        let title = clean_ws(&extract_text_field(
                            vr.get("title").unwrap_or(&Value::Null),
                        ));
                        // Prefer regular videos with a duration (skip live-only streams if lengthText absent)
                        let has_duration = vr.get("lengthText").is_some();
                        if !title.is_empty() && has_duration {
                            seen.insert(vid.to_string());
                            out.push((vid.to_string(), title));
                        }
                    }
                }
                return;
            }
            for v in map.values() {
                walk_yt_search_results(v, seen, out);
                if out.len() >= 10 {
                    break;
                }
            }
        }
        Value::Array(arr) => {
            for item in arr {
                walk_yt_search_results(item, seen, out);
                if out.len() >= 10 {
                    break;
                }
            }
        }
        _ => {}
    }
}

pub fn parse_yt_search_html(html: &str) -> Vec<(String, String)> {
    let Some(data) = extract_yt_initial_data(html) else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    let mut out = Vec::new();
    walk_yt_search_results(&data, &mut seen, &mut out);
    out
}

pub fn parse_spotify_embed_html(html: &str) -> Option<(String, Vec<ResolvedTrack>)> {
    let marker = r#"<script id="__NEXT_DATA__" type="application/json">"#;
    let start = html.find(marker)? + marker.len();
    let end = html[start..].find("</script>")? + start;
    let data: Value = serde_json::from_str(&html[start..end]).ok()?;
    let entity = data.pointer("/props/pageProps/state/data/entity")?;
    let entity_type = entity.get("type").and_then(Value::as_str).unwrap_or("");
    let entity_name = clean_ws(
        entity
            .get("name")
            .or_else(|| entity.get("title"))
            .and_then(Value::as_str)
            .unwrap_or(""),
    );

    let mut tracks = Vec::new();
    if let Some(track_list) = entity.get("trackList").and_then(Value::as_array) {
        for item in track_list.iter().take(MAX_PLAYLIST_TRACKS) {
            let title = clean_ws(item.get("title").and_then(Value::as_str).unwrap_or(""));
            if title.is_empty() {
                continue;
            }
            let artist = clean_ws(item.get("subtitle").and_then(Value::as_str).unwrap_or(""));
            let sp_id = item
                .get("uri")
                .and_then(Value::as_str)
                .and_then(|u| u.rsplit(':').next())
                .or_else(|| item.get("uid").and_then(Value::as_str))
                .unwrap_or("")
                .to_string();
            let duration_sec = item
                .get("duration")
                .and_then(Value::as_u64)
                .map(|ms| ms / 1000);
            let name = if artist.is_empty() {
                title.clone()
            } else {
                format!("{title} — {artist}")
            };
            let search_query = if artist.is_empty() {
                format!("{title} official audio")
            } else {
                format!("{title} {artist} official audio")
            };
            let url_key = if sp_id.is_empty() {
                format!("sp:{}", url_encode_query(&name))
            } else {
                format!("sp:{sp_id}")
            };
            tracks.push(ResolvedTrack {
                source: "spotify".into(),
                url: url_key,
                name,
                title,
                artist,
                video_id: String::new(),
                search_query,
                duration_sec,
            });
        }
    } else if entity_type == "track" && !entity_name.is_empty() {
        let artists: Vec<String> = entity
            .get("artists")
            .and_then(Value::as_array)
            .map(|arr| {
                arr.iter()
                    .filter_map(|a| a.get("name").and_then(Value::as_str))
                    .map(clean_ws)
                    .filter(|s| !s.is_empty())
                    .collect()
            })
            .unwrap_or_default();
        let artist = artists.join(", ");
        let sp_id = entity
            .get("id")
            .and_then(Value::as_str)
            .or_else(|| {
                entity
                    .get("uri")
                    .and_then(Value::as_str)
                    .and_then(|u| u.rsplit(':').next())
            })
            .unwrap_or("track")
            .to_string();
        let duration_sec = entity
            .get("duration")
            .and_then(Value::as_u64)
            .map(|ms| ms / 1000);
        let name = if artist.is_empty() {
            entity_name.clone()
        } else {
            format!("{entity_name} — {artist}")
        };
        let search_query = if artist.is_empty() {
            format!("{entity_name} official audio")
        } else {
            format!("{entity_name} {artist} official audio")
        };
        tracks.push(ResolvedTrack {
            source: "spotify".into(),
            url: format!("sp:{sp_id}"),
            name,
            title: entity_name.clone(),
            artist,
            video_id: String::new(),
            search_query,
            duration_sec,
        });
    }

    Some((entity_name, tracks))
}

pub fn match_youtube_track(
    query: &str,
    exclude_ids: &[String],
    state: &MusicState,
) -> Result<Option<(String, String, bool)>> {
    let norm_query = clean_ws(query);
    if norm_query.is_empty() {
        return Ok(None);
    }
    let cache_key = norm_query.to_ascii_lowercase();

    let candidates = {
        let guard = state.search_cache.lock().unwrap();
        guard.get(&cache_key).cloned()
    };

    let candidates = match candidates {
        Some(list) => list,
        None => {
            let search_url = format!(
                "https://www.youtube.com/results?search_query={}",
                url_encode_query(&norm_query)
            );
            let (html, _) = fetch_https_text(&search_url, false)?;
            let parsed = parse_yt_search_html(&html);
            let mut guard = state.search_cache.lock().unwrap();
            if guard.len() >= MAX_SEARCH_CACHE_ENTRIES {
                guard.clear();
            }
            guard.insert(cache_key, parsed.clone());
            parsed
        }
    };

    let excluded: HashSet<&str> = exclude_ids.iter().map(String::as_str).collect();
    let mut matching: Vec<&(String, String)> = candidates
        .iter()
        .filter(|(vid, _)| !excluded.contains(vid.as_str()))
        .collect();

    if matching.is_empty() {
        return Ok(None);
    }
    let (vid, title) = matching.remove(0).clone();
    let has_more = !matching.is_empty();
    Ok(Some((vid, title, has_more)))
}

fn resolve_youtube_single(video_id: &str) -> Result<Value> {
    let oembed_url = format!(
        "https://www.youtube.com/oembed?url=https%3A%2F%2Fwww.youtube.com%2Fwatch%3Fv%3D{video_id}&format=json"
    );
    let (title, artist) = match fetch_https_text(&oembed_url, true) {
        Ok((body, _)) => {
            if let Ok(v) = serde_json::from_str::<Value>(&body) {
                let mut t = clean_ws(v.get("title").and_then(Value::as_str).unwrap_or(""));
                if t.is_empty() {
                    if let Some(html_str) = v.get("html").and_then(Value::as_str) {
                        if let Some(idx) = html_str.find("title=\"") {
                            let rest = &html_str[idx + 7..];
                            if let Some(end) = rest.find('"') {
                                t = clean_ws(
                                    &rest[..end]
                                        .replace("&amp;", "&")
                                        .replace("&quot;", "\"")
                                        .replace("&#39;", "'"),
                                );
                            }
                        }
                    }
                }
                let a = clean_ws(v.get("author_name").and_then(Value::as_str).unwrap_or(""));
                (t, a)
            } else {
                (String::new(), String::new())
            }
        }
        Err(_) => (String::new(), String::new()),
    };
    let final_title = if title.is_empty() {
        format!("YouTube ({video_id})")
    } else {
        title
    };
    let name = if artist.is_empty()
        || final_title.to_lowercase().contains(&artist.to_lowercase())
    {
        final_title.clone()
    } else {
        format!("{final_title} — {artist}")
    };
    let track = ResolvedTrack {
        source: "yt".into(),
        url: format!("yt:{video_id}"),
        name: name.clone(),
        title: final_title,
        artist,
        video_id: video_id.to_string(),
        search_query: String::new(),
        duration_sec: None,
    };
    Ok(json!({
        "ok": true,
        "provider": "youtube",
        "kind": "video",
        "playlistName": name,
        "tracks": [track.to_json()],
    }))
}

fn resolve_youtube_playlist(list_id: &str, seed_video_id: Option<&str>) -> Result<Value> {
    let is_mix = list_id.starts_with("RD");
    let primary_url = if is_mix {
        if let Some(vid) = seed_video_id {
            format!("https://www.youtube.com/watch?v={vid}&list={list_id}")
        } else {
            format!("https://www.youtube.com/playlist?list={list_id}")
        }
    } else {
        format!("https://www.youtube.com/playlist?list={list_id}")
    };

    let (html, _) = fetch_https_text(&primary_url, false)?;
    let (mut playlist_name, mut tracks) = parse_yt_playlist_html(&html);

    // Fallback to watch?v=...&list=... if playlist page had no parsed tracks
    if tracks.is_empty() && !is_mix {
        if let Some(vid) = seed_video_id {
            let fallback_url = format!("https://www.youtube.com/watch?v={vid}&list={list_id}");
            if let Ok((fb_html, _)) = fetch_https_text(&fallback_url, false) {
                let (fb_name, fb_tracks) = parse_yt_playlist_html(&fb_html);
                if playlist_name.is_empty() {
                    playlist_name = fb_name;
                }
                tracks = fb_tracks;
            }
        }
    }

    // If still empty but we have a seed video ID, fall back to playing that single video
    if tracks.is_empty() {
        if let Some(vid) = seed_video_id {
            return resolve_youtube_single(vid);
        }
        return Err("ไม่พบรายการเพลงในเพลย์ลิสต์ YouTube นี้ (อาจเป็นเพลย์ลิสต์ส่วนตัว)".into());
    }

    // If a seed video was specified in watch?v=X&list=Y, move it to front so playback starts there
    if let Some(seed) = seed_video_id {
        if let Some(pos) = tracks.iter().position(|t| t.video_id == seed) {
            if pos > 0 {
                let item = tracks.remove(pos);
                tracks.insert(0, item);
            }
        }
    }

    if playlist_name.is_empty() {
        playlist_name = format!("YouTube Playlist ({} เพลง)", tracks.len());
    }

    Ok(json!({
        "ok": true,
        "provider": "youtube",
        "kind": "playlist",
        "playlistName": playlist_name,
        "tracks": tracks.iter().map(ResolvedTrack::to_json).collect::<Vec<_>>(),
    }))
}

fn resolve_spotify_entity(kind: &str, id: &str, state: &MusicState) -> Result<Value> {
    let embed_url = format!("https://open.spotify.com/embed/{kind}/{id}");
    let (html, _) = fetch_https_text(&embed_url, false)?;
    let Some((playlist_name, mut tracks)) = parse_spotify_embed_html(&html) else {
        return Err("ไม่สามารถอ่านรายการเพลงจากลิงก์ Spotify นี้ได้ (อาจเป็นเพลย์ลิสต์ส่วนตัว)".into());
    };
    if tracks.is_empty() {
        return Err("ไม่พบเพลงในลิงก์ Spotify นี้".into());
    }

    // Match the first track immediately so playback starts right away without waiting for all 50 tracks.
    if let Some(first) = tracks.first_mut() {
        if let Ok(Some((vid, _, _))) = match_youtube_track(&first.search_query, &[], state) {
            first.video_id = vid;
        }
    }

    Ok(json!({
        "ok": true,
        "provider": "spotify",
        "kind": kind,
        "playlistName": if playlist_name.is_empty() { format!("Spotify ({} เพลง)", tracks.len()) } else { playlist_name },
        "tracks": tracks.iter().map(ResolvedTrack::to_json).collect::<Vec<_>>(),
    }))
}

pub fn resolve_music_url(raw_url: &str, state: &MusicState) -> Result<Value> {
    let parsed = parse_music_link(raw_url).ok_or_else(|| {
        "รองรับเฉพาะลิงก์ YouTube (วิดีโอ/เพลย์ลิสต์/YouTube Music) และ Spotify (เพลง/อัลบั้ม/เพลย์ลิสต์)"
    })?;

    match parsed {
        ParsedMusicLink::YouTubeVideo { video_id } => resolve_youtube_single(&video_id),
        ParsedMusicLink::YouTubePlaylist {
            list_id,
            seed_video_id,
        } => resolve_youtube_playlist(&list_id, seed_video_id.as_deref()),
        ParsedMusicLink::SpotifyEntity { kind, id } => resolve_spotify_entity(&kind, &id, state),
        ParsedMusicLink::SpotifyShortLink { url } => {
            let (_, final_url) = fetch_https_text(&url, false)?;
            match parse_music_link(&final_url) {
                Some(ParsedMusicLink::SpotifyEntity { kind, id }) => {
                    resolve_spotify_entity(&kind, &id, state)
                }
                _ => Err("ไม่สามารถแปลงลิงก์ย่อ Spotify ได้ กรุณาใช้ลิงก์จาก open.spotify.com".into()),
            }
        }
    }
}

fn parse_semver_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches(['v', 'V']);
    let mut parts = clean.split('.').map(|p| {
        p.chars()
            .take_while(|c| c.is_ascii_digit())
            .collect::<String>()
            .parse::<u32>()
            .unwrap_or(0)
    });
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    parse_semver_tuple(latest) > parse_semver_tuple(current)
}

pub fn check_latest_release(state: &MusicState) -> Value {
    let current = env!("CARGO_PKG_VERSION");
    {
        let guard = state.update_cache.lock().unwrap();
        if let Some((at, cached)) = guard.as_ref() {
            if at.elapsed() < Duration::from_secs(600) {
                return cached.clone();
            }
        }
    }

    let result = match fetch_https_text(GITHUB_LATEST_API, true) {
        Ok((body, _)) => match serde_json::from_str::<Value>(&body) {
            Ok(rel) => {
                let tag = rel
                    .get("tag_name")
                    .and_then(Value::as_str)
                    .unwrap_or("")
                    .trim();
                let latest = tag.trim_start_matches(['v', 'V']);
                let html_url = rel
                    .get("html_url")
                    .and_then(Value::as_str)
                    .unwrap_or("https://github.com/kitkungza/antigravity-scifi-periodic-pack/releases/latest");
                let name = rel.get("name").and_then(Value::as_str).unwrap_or(tag);
                let update_available = !latest.is_empty() && is_newer_version(current, latest);
                json!({
                    "ok": true,
                    "currentVersion": current,
                    "latestVersion": if latest.is_empty() { current } else { latest },
                    "latestTag": tag,
                    "releaseName": name,
                    "releaseUrl": html_url,
                    "updateAvailable": update_available,
                })
            }
            Err(e) => json!({
                "ok": false,
                "currentVersion": current,
                "error": format!("Invalid GitHub response: {e}"),
            }),
        },
        Err(e) => json!({
            "ok": false,
            "currentVersion": current,
            "error": format!("ไม่สามารถเชื่อมต่อ GitHub Releases ได้: {e}"),
        }),
    };

    if result.get("ok") == Some(&Value::Bool(true)) {
        let mut guard = state.update_cache.lock().unwrap();
        *guard = Some((Instant::now(), result.clone()));
    }
    result
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_all_youtube_and_spotify_url_formats() {
        assert_eq!(
            parse_music_link("https://www.youtube.com/watch?v=jfKfPfyJRdk"),
            Some(ParsedMusicLink::YouTubeVideo {
                video_id: "jfKfPfyJRdk".into()
            })
        );
        assert_eq!(
            parse_music_link("https://youtu.be/jfKfPfyJRdk?si=abc123"),
            Some(ParsedMusicLink::YouTubeVideo {
                video_id: "jfKfPfyJRdk".into()
            })
        );
        assert_eq!(
            parse_music_link("https://music.youtube.com/watch?v=jfKfPfyJRdk&list=PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i"),
            Some(ParsedMusicLink::YouTubePlaylist {
                list_id: "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i".into(),
                seed_video_id: Some("jfKfPfyJRdk".into())
            })
        );
        assert_eq!(
            parse_music_link("https://www.youtube.com/playlist?list=PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i"),
            Some(ParsedMusicLink::YouTubePlaylist {
                list_id: "PL4fGSI1pDJn6puJdseH2Rt9sMvt9E2M4i".into(),
                seed_video_id: None
            })
        );
        assert_eq!(
            parse_music_link("https://open.spotify.com/intl-th/playlist/37i9dQZF1DXcBWIGoYBM5M?si=12345"),
            Some(ParsedMusicLink::SpotifyEntity {
                kind: "playlist".into(),
                id: "37i9dQZF1DXcBWIGoYBM5M".into()
            })
        );
        assert_eq!(
            parse_music_link("https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT"),
            Some(ParsedMusicLink::SpotifyEntity {
                kind: "track".into(),
                id: "4cOdK2wGLETKBW3PvgPWqT".into()
            })
        );
        assert_eq!(
            parse_music_link("https://open.spotify.com/album/4aawyAB9vmqN3uQ7FjRGTy"),
            Some(ParsedMusicLink::SpotifyEntity {
                kind: "album".into(),
                id: "4aawyAB9vmqN3uQ7FjRGTy".into()
            })
        );
        assert_eq!(parse_music_link("https://example.com/not-music"), None);
    }

    #[test]
    fn parses_yt_lockup_and_classic_playlist_html() {
        let html = r#"<html><script>var ytInitialData = {"metadata":{"playlistMetadataRenderer":{"title":"Cyberpunk Mix"}},"contents":{"items":[{"lockupViewModel":{"contentId":"Ddm7VUgw5Vw","metadata":{"lockupMetadataViewModel":{"title":{"content":"Neon Horizon"},"metadata":{"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"Synthwave Lab"}}]}]}}}}}},{"playlistVideoRenderer":{"videoId":"jfKfPfyJRdk","title":{"runs":[{"text":"Lofi Beats"}]},"shortBylineText":{"runs":[{"text":"Lofi Girl"}]},"lengthSeconds":"215"}}]}};
</script></html>"#;
        let (title, tracks) = parse_yt_playlist_html(html);
        assert_eq!(title, "Cyberpunk Mix");
        assert_eq!(tracks.len(), 2);
        assert_eq!(tracks[0].video_id, "Ddm7VUgw5Vw");
        assert_eq!(tracks[0].name, "Neon Horizon — Synthwave Lab");
        assert_eq!(tracks[1].video_id, "jfKfPfyJRdk");
        assert_eq!(tracks[1].duration_sec, Some(215));
    }

    #[test]
    fn parses_spotify_embed_playlist_and_track_html() {
        let playlist_html = r#"<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"type":"playlist","name":"Night Coding","trackList":[{"uri":"spotify:track:0KZi2EIPlUGzm75Mcp9MGo","title":"Midnight City","subtitle":"M83","duration":243000}]}}}}}}</script>"#;
        let (name, tracks) = parse_spotify_embed_html(playlist_html).unwrap();
        assert_eq!(name, "Night Coding");
        assert_eq!(tracks.len(), 1);
        assert_eq!(tracks[0].url, "sp:0KZi2EIPlUGzm75Mcp9MGo");
        assert_eq!(tracks[0].name, "Midnight City — M83");
        assert_eq!(tracks[0].search_query, "Midnight City M83 official audio");

        let track_html = r#"<script id="__NEXT_DATA__" type="application/json">{"props":{"pageProps":{"state":{"data":{"entity":{"type":"track","id":"4cOdK2wGLETKBW3PvgPWqT","name":"Never Gonna Give You Up","artists":[{"name":"Rick Astley"}],"duration":213000}}}}}}</script>"#;
        let (t_name, t_tracks) = parse_spotify_embed_html(track_html).unwrap();
        assert_eq!(t_name, "Never Gonna Give You Up");
        assert_eq!(t_tracks.len(), 1);
        assert_eq!(t_tracks[0].url, "sp:4cOdK2wGLETKBW3PvgPWqT");
        assert_eq!(t_tracks[0].artist, "Rick Astley");
    }

    #[test]
    fn compares_semver_versions_correctly() {
        assert!(is_newer_version("1.2.1", "v1.3.0"));
        assert!(is_newer_version("1.2.1", "2.0.0"));
        assert!(!is_newer_version("1.3.0", "v1.3.0"));
        assert!(!is_newer_version("1.3.0", "v1.2.9"));
    }
}
