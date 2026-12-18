-- Queue RPCs and the workload backfill require both columns on fresh installs.
ALTER TABLE public.tasks
    ADD COLUMN IF NOT EXISTS queue_position double precision DEFAULT 0;

ALTER TABLE public.task_assignees
    ADD COLUMN IF NOT EXISTS queue_position double precision;
