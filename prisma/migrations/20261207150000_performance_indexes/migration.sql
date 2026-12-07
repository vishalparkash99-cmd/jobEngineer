-- Indexes for common dashboard/tracker queries.
CREATE INDEX IF NOT EXISTS "AppSettings_userId_theme_idx" ON "AppSettings"("userId", "theme");
CREATE INDEX IF NOT EXISTS "AutomationRun_userId_startedAt_idx" ON "AutomationRun"("userId", "startedAt" DESC);
CREATE INDEX IF NOT EXISTS "Application_userId_updatedAt_status_idx" ON "Application"("userId", "updatedAt" DESC, "status");
CREATE INDEX IF NOT EXISTS "JobMatch_userId_relevant_updatedAt_idx" ON "JobMatch"("userId", "isRelevant", "updatedAt" DESC);
CREATE INDEX IF NOT EXISTS "Job_status_discoveredAt_id_idx" ON "Job"("status", "discoveredAt" DESC, "id");
CREATE INDEX IF NOT EXISTS "ActivityLog_userId_type_createdAt_idx" ON "ActivityLog"("userId", "type", "createdAt" DESC);
