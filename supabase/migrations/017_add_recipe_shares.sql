-- Recipe sharing between users (see README "Recipe Sharing").
-- Copy-not-sync: the share carries a frozen jsonb snapshot of the recipes
-- (payload v1). Accept runs client-side as the recipient inserting into
-- their own tables - RLS-pure, no server code.

CREATE TABLE recipe_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_user_id uuid REFERENCES auth.users NOT NULL DEFAULT auth.uid(),
  -- Denormalized at send time: recipients can't resolve from_user_id to an
  -- email (auth.users isn't client-readable), so the sender stamps their own.
  from_email text NOT NULL,
  -- Stored lowercased; matched against the recipient's JWT email.
  to_email text NOT NULL,
  payload jsonb NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at timestamptz DEFAULT now(),
  responded_at timestamptz
);

CREATE INDEX recipe_shares_to_email_idx ON recipe_shares(to_email, status);
CREATE INDEX recipe_shares_from_user_idx ON recipe_shares(from_user_id);

ALTER TABLE recipe_shares ENABLE ROW LEVEL SECURITY;

-- Sender: full control of own outgoing shares (cancel = delete while pending).
CREATE POLICY "Senders manage own shares" ON recipe_shares
  FOR ALL USING (auth.uid() = from_user_id);

-- Recipient: can see shares addressed to their email...
CREATE POLICY "Recipients read their shares" ON recipe_shares
  FOR SELECT USING (to_email = lower(auth.jwt() ->> 'email'));

-- ...and update them (accept/decline sets status + responded_at).
CREATE POLICY "Recipients respond to their shares" ON recipe_shares
  FOR UPDATE USING (to_email = lower(auth.jwt() ->> 'email'));

-- Attribution on accepted copies: who it came from and when.
ALTER TABLE recipes
  ADD COLUMN shared_from text,
  ADD COLUMN shared_at timestamptz;
