-- +goose Up
-- Work that is done a single time, such as filling in the sample company.
CREATE TABLE once (name text PRIMARY KEY, at timestamptz NOT NULL DEFAULT now());
