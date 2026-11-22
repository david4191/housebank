-- Allow a company to associate multiple active roster realtors with a
-- property while keeping listed_by_user_id as the primary listing contact.

CREATE TABLE property_realtors (
    property_id     BIGINT UNSIGNED NOT NULL,
    agent_user_id   BIGINT UNSIGNED NOT NULL,
    created_at      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (property_id, agent_user_id),
    CONSTRAINT fk_property_realtors_property FOREIGN KEY (property_id) REFERENCES properties(id) ON DELETE CASCADE,
    CONSTRAINT fk_property_realtors_agent FOREIGN KEY (agent_user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_property_realtors_agent (agent_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT INTO property_realtors (property_id, agent_user_id)
SELECT p.id, p.listed_by_user_id
FROM properties p
JOIN agent_profiles ap
  ON ap.user_id = p.listed_by_user_id
 AND ap.company_id = p.company_id
WHERE p.deleted_at IS NULL;
