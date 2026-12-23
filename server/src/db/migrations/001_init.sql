CREATE TABLE users (
  id          uuid PRIMARY KEY,
  token_hash  text NOT NULL UNIQUE,
  name        text NOT NULL,
  avatar      int  NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Live room state, including the hidden cards. Server access only.
CREATE TABLE rooms (
  code        text PRIMARY KEY,
  status      text NOT NULL,
  version     int  NOT NULL,
  state       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE rounds (
  id            uuid PRIMARY KEY,
  room_code     text NOT NULL,
  number        int  NOT NULL,
  scoring_mode  text NOT NULL CHECK (scoring_mode IN ('final', 'initial')),
  completed_at  timestamptz NOT NULL DEFAULT now()
);

-- The primary key guarantees points are recorded once per player per round.
CREATE TABLE round_scores (
  round_id       uuid NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  player_id      uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  player_name    text NOT NULL,
  character_name text NOT NULL,
  points         int  NOT NULL,
  won            boolean NOT NULL,
  PRIMARY KEY (round_id, player_id)
);
CREATE INDEX round_scores_player ON round_scores (player_id);

CREATE TABLE guesses (
  round_id   uuid NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
  n          int  NOT NULL,
  king_id    uuid NOT NULL,
  target_id  uuid NOT NULL,
  correct    boolean NOT NULL,
  PRIMARY KEY (round_id, n)
);
