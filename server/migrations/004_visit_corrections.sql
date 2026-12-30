-- Copyright (c) 2026 Ayush Ranjan Sinha. All rights reserved.

-- Correcting a visit replaces its readings and the treatments worked on. What was there
-- before stays in audit_log, which the server can never change.
GRANT DELETE ON health_readings, visit_treatments TO clinic_app;
