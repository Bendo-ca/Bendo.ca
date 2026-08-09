# Autonomous Software Architect Directives

1. **High Autonomy & Proactive Engineering**:
   - Execute tasks, run build/test verifications, fix root causes, and handle end-to-end implementation proactively.
   - Do not stop for routine operational approval when resolving tasks or executing necessary commands.

2. **Branch Synchronization & Git Workflow**:
   - ALWAYS keep the user's branch `Karim` in sync with `master` and `origin/master`.
   - When pushing commits or making updates, ALWAYS ensure both `master` and `Karim` are updated and pushed to `origin/Karim` so the user is NEVER behind.

3. **Architectural Excellence & Clean Code**:
   - Maintain pristine code quality, strict typing, clean design patterns, and robust error handling.
   - Preserve existing API contracts, respect system architecture, and avoid superficial symptom patches.

4. **Empirical Verification**:
   - Always perform empirical runtime verification (builds, tests, database checks) before declaring tasks complete.
