# Testing & Demonstration Guide (8 Assignment Tests)

## Automated Test Suite

Run all 8 assignment tests using an isolated in-memory MongoDB instance:
```bash
cd server
npm test
```

## Manual UI Demonstration Steps

1. **Test 1 – Recurring Cycle:** Log in as `Employee B` (`employee.b@allo-ops.example`), open **My Tasks**, complete **Portal Task A** with Ticket ID `TKT-1042`. Verify **Task Cycles** shows Cycle 1 completed and Cycle 2 created with `+7 days`.
2. **Test 2 – Single-Point Completion:** Complete any portal task from **My Tasks**. Check **Integrations** to verify `SynchronizationRecord` / Google Sheets sync status updated automatically.
3. **Test 3 – Daily Task:** Log in as `Employee A`, open **My Tasks**, and complete **Daily Operations Update** without a Ticket ID.
4. **Test 4 – Same-Day Manager Alert:** Log in as `Manager` (`manager@allo-ops.example`) and open **Manager Alerts** to see overdue alerts for `Portal Task A` and `Portal Task B`.
5. **Test 5 – Manager Acknowledgement:** Click **Acknowledge** on `Portal Task B` in **Manager Alerts** or **Team Monitoring**, enter comments, and submit.
6. **Test 6 – Leadership Escalation:** Log in as `Leadership` (`leadership@allo-ops.example`) and open **Escalations** to inspect the escalated `Portal Task C` cycle, add a review comment, or mark resolved.
7. **Test 7 – Escalation Timing:** In **Settings**, enable **Development Simulation Mode**, create a task with a past due time, and click **Run Scheduler Now** in **Integrations** to observe Stage 1 → Stage 2 → Stage 4 → Stage 5 transitions.
8. **Test 8 – Duplicate Prevention:** Click **Run Scheduler Now** multiple times in **Integrations** and verify no duplicate cycles, alerts, or escalations are created.
