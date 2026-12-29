-- One row per action. The actor's name is copied in so the log still reads
-- correctly after the person or the company is deleted.
CREATE TABLE activity_logs (
    id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    company_id UUID REFERENCES companies(id) ON DELETE SET NULL,
    actor_id   UUID REFERENCES employees(id) ON DELETE SET NULL,
    actor_name TEXT NOT NULL,
    action     TEXT NOT NULL,
    entity     TEXT NOT NULL,
    entity_id  UUID,
    summary    TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_activity_company ON activity_logs(company_id, created_at DESC);
CREATE INDEX idx_activity_created ON activity_logs(created_at DESC);
