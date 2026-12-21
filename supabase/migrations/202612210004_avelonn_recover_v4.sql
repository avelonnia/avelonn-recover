-- Avelonn Recover v4 Migration
-- Security preferences (OTP new device), Onboarding checklist flag,
-- Contact context & familiarity (relation_tone, preferred_name, relationship_context, tags),
-- Pense-bête RDV (meeting_notes), and Assistant IA (ai_chat_threads, ai_chat_messages).

-- 1. Workspace flags for new-device OTP and onboarding checklist state
ALTER TABLE public.workspaces
  ADD COLUMN IF NOT EXISTS require_otp_new_device boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_checklist_dismissed boolean NOT NULL DEFAULT false;

-- 2. Contact context & familiarity across all categories
ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS relation_tone text NOT NULL DEFAULT 'WARM_VOUS'
    CHECK (relation_tone IN ('WARM_VOUS', 'FORMAL_VOUS', 'TU')),
  ADD COLUMN IF NOT EXISTS preferred_name text,
  ADD COLUMN IF NOT EXISTS relationship_context text,
  ADD COLUMN IF NOT EXISTS tags text[] NOT NULL DEFAULT '{}';

-- 3. Pense-bête RDV (meeting_notes)
CREATE TABLE IF NOT EXISTS public.meeting_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  contact_id uuid REFERENCES public.contacts(id) ON DELETE SET NULL,
  receivable_id uuid REFERENCES public.receivables(id) ON DELETE SET NULL,
  quick_document_id uuid REFERENCES public.quick_documents(id) ON DELETE SET NULL,
  meeting_type text NOT NULL DEFAULT 'CALL' CHECK (meeting_type IN ('CALL', 'VIDEO', 'IN_PERSON', 'EVENT')),
  meeting_date date NOT NULL DEFAULT CURRENT_DATE,
  raw_notes text NOT NULL,
  ai_summary_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_objections_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  ai_next_action text,
  ai_suggested_due_date date,
  ai_relationship_cues text,
  ai_followup_subject text,
  ai_followup_body text,
  sent_to_approval boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_meeting_notes_ws_date
  ON public.meeting_notes(workspace_id, meeting_date DESC);

DROP TRIGGER IF EXISTS trg_meeting_notes_updated ON public.meeting_notes;
CREATE TRIGGER trg_meeting_notes_updated
  BEFORE UPDATE ON public.meeting_notes
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.meeting_notes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS meeting_notes_select ON public.meeting_notes;
DROP POLICY IF EXISTS meeting_notes_insert ON public.meeting_notes;
DROP POLICY IF EXISTS meeting_notes_update ON public.meeting_notes;
DROP POLICY IF EXISTS meeting_notes_delete ON public.meeting_notes;

CREATE POLICY meeting_notes_select ON public.meeting_notes
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY meeting_notes_insert ON public.meeting_notes
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY meeting_notes_update ON public.meeting_notes
  FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY meeting_notes_delete ON public.meeting_notes
  FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));

-- 4. Assistant IA Chatbot (ai_chat_threads & ai_chat_messages)
CREATE TABLE IF NOT EXISTS public.ai_chat_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'Nouvelle conversation',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_threads_ws_updated
  ON public.ai_chat_threads(workspace_id, updated_at DESC);

DROP TRIGGER IF EXISTS trg_ai_chat_threads_updated ON public.ai_chat_threads;
CREATE TRIGGER trg_ai_chat_threads_updated
  BEFORE UPDATE ON public.ai_chat_threads
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

ALTER TABLE public.ai_chat_threads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_chat_threads_select ON public.ai_chat_threads;
DROP POLICY IF EXISTS ai_chat_threads_insert ON public.ai_chat_threads;
DROP POLICY IF EXISTS ai_chat_threads_update ON public.ai_chat_threads;
DROP POLICY IF EXISTS ai_chat_threads_delete ON public.ai_chat_threads;

CREATE POLICY ai_chat_threads_select ON public.ai_chat_threads
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY ai_chat_threads_insert ON public.ai_chat_threads
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY ai_chat_threads_update ON public.ai_chat_threads
  FOR UPDATE TO authenticated USING (public.is_workspace_owner(workspace_id)) WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY ai_chat_threads_delete ON public.ai_chat_threads
  FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));

CREATE TABLE IF NOT EXISTS public.ai_chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  thread_id uuid NOT NULL REFERENCES public.ai_chat_threads(id) ON DELETE CASCADE,
  workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_messages_thread_created
  ON public.ai_chat_messages(thread_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_ai_messages_ws_created
  ON public.ai_chat_messages(workspace_id, created_at DESC);

ALTER TABLE public.ai_chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS ai_chat_messages_select ON public.ai_chat_messages;
DROP POLICY IF EXISTS ai_chat_messages_insert ON public.ai_chat_messages;
DROP POLICY IF EXISTS ai_chat_messages_delete ON public.ai_chat_messages;

CREATE POLICY ai_chat_messages_select ON public.ai_chat_messages
  FOR SELECT TO authenticated USING (public.is_workspace_owner(workspace_id));
CREATE POLICY ai_chat_messages_insert ON public.ai_chat_messages
  FOR INSERT TO authenticated WITH CHECK (public.is_workspace_owner(workspace_id));
CREATE POLICY ai_chat_messages_delete ON public.ai_chat_messages
  FOR DELETE TO authenticated USING (public.is_workspace_owner(workspace_id));
