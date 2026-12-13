//! Public leaderboards, ported from `backend/src/routes/quiz.py`.
//!
//! Player boards intentionally preserve the Python scope/filter rules and
//! inactive-account visibility. School rankings additionally require active
//! registered players and positive current-month points. Neither response
//! exposes account IDs, contact details, age/gender, or credentials.

use axum::{
    extract::{rejection::QueryRejection, Query, State},
    routing::get,
    Json, Router,
};
use serde::{Deserialize, Serialize};

use crate::{
    error::AppError,
    scoring::round_to,
    state::AppState,
    timeutil::{month_period, week_period},
};

#[derive(Deserialize)]
struct PlayerQuery {
    scope: Option<String>,
    class_level: Option<String>,
    school_code: Option<String>,
    limit: Option<i64>,
}

#[derive(Deserialize)]
struct SchoolQuery {
    limit: Option<i64>,
}

#[derive(sqlx::FromRow)]
struct PlayerRow {
    nickname: String,
    class_level: Option<String>,
    points: i64,
    total_questions: i64,
    total_correct: i64,
}

#[derive(Serialize)]
struct PlayerEntry {
    rank: usize,
    nickname: String,
    class_level: Option<String>,
    lifetime_score: i64,
    total_questions: i64,
    accuracy: f64,
    is_guest: bool,
}

fn validated_query<T>(query: Result<Query<T>, QueryRejection>) -> Result<T, AppError> {
    query.map(|Query(value)| value).map_err(|_| {
        // FastAPI rejects malformed integer query parameters with 422.
        AppError::UnprocessableDetail("Invalid leaderboard query".to_string())
    })
}

async fn players(
    State(state): State<AppState>,
    query: Result<Query<PlayerQuery>, QueryRejection>,
) -> Result<Json<Vec<PlayerEntry>>, AppError> {
    let query = validated_query(query)?;
    let scope = query.scope.as_deref().unwrap_or("global");
    let class_level = query
        .class_level
        .as_deref()
        .filter(|value| !value.is_empty());
    let school_code = query
        .school_code
        .as_deref()
        .filter(|value| !value.is_empty());
    // Keep Python/SQLite limit behavior: zero is empty, negative is unbounded.
    let limit = query.limit.unwrap_or(50);
    let rows: Vec<PlayerRow> = if matches!(scope, "weekly" | "monthly") {
        let period = if scope == "weekly" {
            week_period()
        } else {
            month_period()
        };
        sqlx::query_as(
            "SELECT u.nickname, u.class_level, COALESCE(lp.points,0) AS points, \
                    COALESCE(u.total_questions,0) AS total_questions, \
                    COALESCE(u.total_correct,0) AS total_correct \
             FROM users u JOIN leaderboard_periods lp ON lp.user_id=u.id \
             WHERE u.is_guest=0 AND lp.kind=?1 AND lp.period=?2 \
               AND (?3 IS NULL OR u.class_level=?3) \
             ORDER BY lp.points DESC, u.id ASC LIMIT ?4",
        )
        .bind(scope)
        .bind(period)
        .bind(class_level)
        .bind(limit)
        .fetch_all(&state.pool)
        .await?
    } else {
        // Python applies filters only in their named scope; an unknown scope
        // uses the global lifetime board. Individual boards include inactive
        // registered users; do not silently substitute the school policy.
        sqlx::query_as(
            "SELECT u.nickname, u.class_level, u.lifetime_score AS points, \
                    COALESCE(u.total_questions,0) AS total_questions, \
                    COALESCE(u.total_correct,0) AS total_correct \
             FROM users u WHERE u.is_guest=0 AND u.lifetime_score>0 \
               AND (?1!='class' OR ?2 IS NULL OR u.class_level=?2) \
               AND (?1!='school' OR ?3 IS NULL OR u.school_code=?3) \
             ORDER BY u.lifetime_score DESC, u.id ASC LIMIT ?4",
        )
        .bind(scope)
        .bind(class_level)
        .bind(school_code)
        .bind(limit)
        .fetch_all(&state.pool)
        .await?
    };

    Ok(Json(
        rows.into_iter()
            .enumerate()
            .map(|(index, row)| {
                let denominator = if row.total_questions == 0 {
                    1
                } else {
                    row.total_questions
                };
                PlayerEntry {
                    rank: index + 1,
                    nickname: row.nickname,
                    class_level: row.class_level,
                    lifetime_score: row.points,
                    total_questions: row.total_questions,
                    accuracy: round_to(row.total_correct as f64 / denominator as f64, 4),
                    is_guest: false,
                }
            })
            .collect(),
    ))
}

#[derive(sqlx::FromRow)]
struct SchoolRow {
    school_code: String,
    school_name: String,
    points: i64,
    players: i64,
    top_nickname: String,
    top_points: i64,
}

#[derive(Serialize)]
struct TopPlayer {
    nickname: String,
    points: i64,
}

#[derive(Serialize)]
struct SchoolEntry {
    rank: usize,
    school_code: String,
    school_name: String,
    points: i64,
    players: i64,
    top_player: TopPlayer,
    period: String,
}

async fn schools(
    State(state): State<AppState>,
    _gate: crate::routes::family::LeaderboardGate,
    query: Result<Query<SchoolQuery>, QueryRejection>,
) -> Result<Json<Vec<SchoolEntry>>, AppError> {
    let query = validated_query(query)?;
    let period = month_period();
    // One read statement keeps totals and the named top player from the same
    // database snapshot. The window rank also makes otherwise unspecified
    // ties stable by user ID; equally scoring schools use their code.
    let rows: Vec<SchoolRow> = sqlx::query_as(
        "WITH eligible AS ( \
           SELECT u.id, u.nickname, u.school_code, lp.points, \
                  ROW_NUMBER() OVER (PARTITION BY u.school_code ORDER BY lp.points DESC,u.id ASC) AS player_rank \
           FROM users u JOIN leaderboard_periods lp ON lp.user_id=u.id \
           WHERE lp.kind='monthly' AND lp.period=?1 AND lp.points>0 \
             AND u.is_guest=0 AND u.is_active=1 \
             AND u.school_code IS NOT NULL AND u.school_code!='' \
         ), totals AS ( \
           SELECT school_code, SUM(points) AS points, COUNT(DISTINCT id) AS players \
           FROM eligible GROUP BY school_code \
           ORDER BY SUM(points) DESC,school_code ASC LIMIT ?2 \
         ) \
         SELECT totals.school_code, COALESCE(NULLIF(sc.name,''),totals.school_code) AS school_name, \
                totals.points, totals.players, top.nickname AS top_nickname, top.points AS top_points \
         FROM totals \
         JOIN eligible top ON top.school_code=totals.school_code AND top.player_rank=1 \
         LEFT JOIN school_codes sc ON sc.code=totals.school_code \
         ORDER BY totals.points DESC,totals.school_code ASC",
    )
    .bind(&period)
    .bind(query.limit.unwrap_or(20))
    .fetch_all(&state.pool)
    .await?;

    Ok(Json(
        rows.into_iter()
            .enumerate()
            .map(|(index, row)| SchoolEntry {
                rank: index + 1,
                school_code: row.school_code,
                school_name: row.school_name,
                points: row.points,
                players: row.players,
                top_player: TopPlayer {
                    nickname: row.top_nickname,
                    points: row.top_points,
                },
                period: period.clone(),
            })
            .collect(),
    ))
}

pub fn router() -> Router<AppState> {
    Router::new()
        .route("/leaderboard", get(players))
        .route("/leaderboard/schools", get(schools))
}
